import type { Config } from './config.js';
import { isSeen, type SeenIndex } from './dedup.js';
import { parseExperienceMin } from './experience.js';
import { salaryForException, salaryForMinimum } from './salary.js';
import type { Offer } from './types.js';

export type ExclusionReason =
  | 'contrat'
  | 'deja_dans_sheet'
  | 'experience'
  | 'salaire_inconnu'
  | 'salaire_min'
  | 'trajet'
  | 'trajet_inconnu'
  | 'sur_site_conditions'
  | 'teletravail_salaire';

export type Verdict =
  | { status: 'eligible' }
  | { status: 'a_verifier'; reason: 'trajet_limite' }
  | { status: 'exclu'; reason: ExclusionReason };

const OTHER_CONTRACTS =
  /\bcdd\b|freelance|ind[ée]pendant|int[ée]rim|alternance|apprentissage|\bstage\b|internship|temporary|fixed[- ]term|contract to hire/;

/** CDI explicite (ou « permanent »), sans mention d'un autre type de contrat. */
export function isCdi(contract: string): boolean {
  const c = contract.toLowerCase();
  if (OTHER_CONTRACTS.test(c)) return false;
  return /\bcdi\b|permanent|dur[ée]e ind[ée]termin[ée]e/.test(c);
}

/** Expérience exigée : champ de l'offre s'il est renseigné, sinon lue dans la description. */
export function requiredExperience(o: Offer): number | null {
  return o.experienceMin ?? parseExperienceMin(o.description);
}

const eligible: Verdict = { status: 'eligible' };
const toVerify: Verdict = { status: 'a_verifier', reason: 'trajet_limite' };
const exclu = (reason: ExclusionReason): Verdict => ({ status: 'exclu', reason });

/** Règles dures de la spec, dans l'ordre : la première qui échoue l'emporte. */
export function evaluate(o: Offer, cfg: Config, seen: SeenIndex): Verdict {
  if (!isCdi(o.contract)) return exclu('contrat');
  if (isSeen(o, seen)) return exclu('deja_dans_sheet');

  const years = requiredExperience(o);
  if (years !== null && years > cfg.experience.maxRequired) return exclu('experience');

  const minSalary = salaryForMinimum(o);
  if (minSalary === null) return exclu('salaire_inconnu');
  if (minSalary < cfg.salary.min) return exclu('salaire_min');

  if (o.workMode === 'teletravail') {
    const s = salaryForException(o, cfg);
    return s !== null && s >= cfg.remote.minSalary ? eligible : exclu('teletravail_salaire');
  }

  if (o.commuteMin === null) return exclu('trajet_inconnu');
  const estimated = o.commuteSource !== 'maps';

  if (o.workMode === 'sur_site') {
    const s = salaryForException(o, cfg);
    if (s === null || s < cfg.onsite.minSalary) return exclu('sur_site_conditions');
    if (estimated) return o.commuteMin <= cfg.commute.verifyFrom ? toVerify : exclu('sur_site_conditions');
    return o.commuteMin <= cfg.onsite.maxCommute ? eligible : exclu('sur_site_conditions');
  }

  // hybride ou inconnu
  if (estimated) {
    if (o.commuteMin > cfg.commute.verifyTo) return exclu('trajet');
    if (o.commuteMin >= cfg.commute.verifyFrom) return toVerify;
    return eligible;
  }
  return o.commuteMin <= cfg.commute.max ? eligible : exclu('trajet');
}
