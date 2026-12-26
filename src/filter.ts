import type { Config } from './config.js';
import { isSeen, type SeenIndex } from './dedup.js';
import { parseExperienceMin } from './experience.js';
import { salaryForException, salaryForMinimum } from './salary.js';
import { fold, re } from './text.js';
import type { Offer } from './types.js';

export type ExclusionReason =
  | 'contrat'
  | 'contrat_vide'
  | 'deja_vue'
  | 'deja_dans_sheet'
  | 'trop_ancienne'
  | 'date_inconnue'
  | 'experience'
  | 'salaire_inconnu'
  | 'salaire_min'
  | 'trajet'
  | 'trajet_inconnu'
  | 'sur_site_conditions'
  | 'teletravail_salaire'
  | 'junior_salaire';

export type Verdict =
  | { status: 'eligible' }
  | { status: 'a_verifier'; reason: 'trajet_limite' }
  | { status: 'exclu'; reason: ExclusionReason };

/** Contrat accepté : au moins un motif `contract.accept`, aucun motif `contract.reject` (texte replié). */
export function contractAccepted(contract: string, rules: Config['contract']): boolean {
  const c = fold(contract);
  if (rules.reject.some((p) => re(p).test(c))) return false;
  return rules.accept.some((p) => re(p).test(c));
}

/** Expérience exigée : champ de l'offre s'il est renseigné, sinon lue dans la description. */
export function requiredExperience(o: Offer): number | null {
  return o.experienceMin ?? parseExperienceMin(o.description);
}

/** Poste junior : champ `junior` de l'offre s'il est renseigné, sinon « junior » dans l'intitulé. */
export function isJunior(o: Offer): boolean {
  return o.junior ?? /\bjuniors?\b/.test(fold(o.title));
}

const eligible: Verdict = { status: 'eligible' };
const toVerify: Verdict = { status: 'a_verifier', reason: 'trajet_limite' };
const exclu = (reason: ExclusionReason): Verdict => ({ status: 'exclu', reason });

/** Âge de l'offre en jours, ou null si la date de parution est inconnue. */
export function offerAgeDays(postedAt: string | null, today: Date): number | null {
  if (!postedAt) return null;
  const t = new Date(postedAt).getTime();
  return Number.isNaN(t) ? null : (today.getTime() - t) / 86_400_000;
}

/** Règles dures de la spec, dans l'ordre : la première qui échoue l'emporte. */
export function evaluate(o: Offer, cfg: Config, seen: SeenIndex, today = new Date()): Verdict {
  if (!o.contract.trim()) return exclu('contrat_vide');
  if (!contractAccepted(o.contract, cfg.contract)) return exclu('contrat');
  if (isSeen(o, seen)) return exclu('deja_dans_sheet');

  // Date inconnue : exclue dès qu'une limite existe (une republication masque souvent une offre ancienne).
  const age = offerAgeDays(o.postedAt, today);
  if (cfg.freshness.maxAgeDays > 0) {
    if (age === null) return exclu('date_inconnue');
    if (age > cfg.freshness.maxAgeDays) return exclu('trop_ancienne');
  }

  const years = requiredExperience(o);
  if (years !== null && years > cfg.experience.maxRequired) return exclu('experience');

  const minSalary = salaryForMinimum(o);
  if (minSalary === null) return exclu('salaire_inconnu');
  if (minSalary < cfg.salary.min) return exclu('salaire_min');
  if (isJunior(o) && minSalary < cfg.junior.minSalary) return exclu('junior_salaire');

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
