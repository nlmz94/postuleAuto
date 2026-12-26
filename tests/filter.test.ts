import { describe, it, expect } from 'vitest';
import { evaluate } from '../src/filter.js';
import { loadConfig } from '../src/config.js';
import { buildSeenIndex } from '../src/dedup.js';
import { makeOffer } from './helpers.js';
import type { Offer } from '../src/types.js';

const cfg = loadConfig('config', 'tests/fixtures/perso-test.yaml');
const empty = buildSeenIndex([]);
const ev = (o: Partial<Offer>) => evaluate(makeOffer(o), cfg, empty);
const excluded = (reason: string) => ({ status: 'exclu', reason });

describe('evaluate', () => {
  it('offre de base éligible', () => expect(ev({})).toEqual({ status: 'eligible' }));
  it('CDD exclu', () => expect(ev({ contract: 'CDD' })).toEqual(excluded('contrat')));
  it('Freelance exclu (motif définitif contrat)', () => expect(ev({ contract: 'Freelance' })).toEqual(excluded('contrat')));
  it('contrat non indiqué → contrat_vide (motif provisoire)', () =>
    expect(ev({ contract: '  ' })).toEqual(excluded('contrat_vide')));
  it('« cdi » en minuscules accepté', () => expect(ev({ contract: 'cdi' })).toEqual({ status: 'eligible' }));
  it('« contrat à durée indéterminée » accepté', () =>
    expect(ev({ contract: 'Contrat à durée indéterminée' })).toEqual({ status: 'eligible' }));

  describe('expérience exigée (max 6 ans)', () => {
    it('10+ ans dans la description → exclu', () =>
      expect(ev({ description: 'Solide expérience (10+ ans) en développement' })).toEqual(excluded('experience')));
    it('6 ans → accepté', () => expect(ev({ description: "6 ans d'expérience minimum" })).toEqual({ status: 'eligible' }));
    it('le champ experienceMin l’emporte sur la description', () =>
      expect(ev({ experienceMin: 7, description: "3 ans d'expérience" })).toEqual(excluded('experience')));
    it('experienceMin null → la description est lue', () =>
      expect(ev({ experienceMin: null, description: "8 ans d'expérience" })).toEqual(excluded('experience')));
    it('rien d’indiqué → accepté', () => expect(ev({ description: 'Poste en CDI.' })).toEqual({ status: 'eligible' }));
  });

  it('déjà dans le Sheet', () => {
    const seen = buildSeenIndex([
      { cells: [], values: { url: makeOffer().url } },
    ]);
    expect(evaluate(makeOffer(), cfg, seen)).toEqual(excluded('deja_dans_sheet'));
  });

  it('borne haute sous 45 k€', () => expect(ev({ salaryText: '38-44 k€' })).toEqual(excluded('salaire_min')));
  it('borne haute à 48 k€ passe', () => expect(ev({ salaryText: '40-48 k€' })).toEqual({ status: 'eligible' }));
  it('aucun salaire ni estimation', () =>
    expect(ev({ salaryText: null, salaryEstimate: null })).toEqual(excluded('salaire_inconnu')));

  describe('poste junior (salaire ≥ 50 k€)', () => {
    it('intitulé « junior » à 40-48 k€ → exclu', () =>
      expect(ev({ title: 'Développeur PHP Junior', salaryText: '40-48 k€' })).toEqual(excluded('junior_salaire')));
    it('intitulé « junior » à 45-50 k€ → accepté (borne haute)', () =>
      expect(ev({ title: 'Développeur PHP Junior', salaryText: '45-50 k€' })).toEqual({ status: 'eligible' }));
    it('champ junior: true, estimation 48 k€ → exclu', () =>
      expect(ev({ junior: true, salaryText: null, salaryEstimate: 48000 })).toEqual(excluded('junior_salaire')));
    it('champ junior: true, estimation 52 k€ → accepté', () =>
      expect(ev({ junior: true, salaryText: null, salaryEstimate: 52000 })).toEqual({ status: 'eligible' }));
    it('« encadrer des juniors » dans la description ne rend pas le poste junior', () =>
      expect(ev({ description: 'Vous encadrerez des profils juniors.', salaryText: '40-48 k€' })).toEqual({ status: 'eligible' }));
    it('junior: false l’emporte sur l’intitulé', () =>
      expect(ev({ junior: false, title: 'Lead dev (mentor junior)', salaryText: '40-48 k€' })).toEqual({ status: 'eligible' }));
  });

  describe('100 % télétravail', () => {
    const remote = { workMode: 'teletravail' as const, commuteMin: null, commuteSource: null };
    it('milieu 60 k€ refusé', () => expect(ev({ ...remote, salaryText: '55-65 k€' })).toEqual(excluded('teletravail_salaire')));
    it('milieu 65 k€ accepté, trajet ignoré', () => expect(ev({ ...remote, salaryText: '60-70 k€' })).toEqual({ status: 'eligible' }));
    it('estimation 68 k€ refusée (marge 5 k€)', () =>
      expect(ev({ ...remote, salaryText: null, salaryEstimate: 68000 })).toEqual(excluded('teletravail_salaire')));
    it('estimation 70 k€ acceptée', () =>
      expect(ev({ ...remote, salaryText: null, salaryEstimate: 70000 })).toEqual({ status: 'eligible' }));
  });

  describe('100 % sur site', () => {
    const onsite = { workMode: 'sur_site' as const };
    it('60 k€ et 25 min accepté', () => expect(ev({ ...onsite, salaryText: '55-65 k€', commuteMin: 25 })).toEqual({ status: 'eligible' }));
    it('60 k€ et 35 min refusé', () =>
      expect(ev({ ...onsite, salaryText: '55-65 k€', commuteMin: 35 })).toEqual(excluded('sur_site_conditions')));
    it('55 k€ et 15 min refusé', () =>
      expect(ev({ ...onsite, salaryText: '50-60 k€', commuteMin: 15 })).toEqual(excluded('sur_site_conditions')));
    it('trajet estimé 35 min à vérifier', () =>
      expect(ev({ ...onsite, salaryText: '60-70 k€', commuteMin: 35, commuteSource: 'estime' })).toEqual({
        status: 'a_verifier',
        reason: 'trajet_limite',
      }));
  });

  describe('trajet (hybride)', () => {
    it('55 min vérifié Maps refusé', () => expect(ev({ commuteMin: 55 })).toEqual(excluded('trajet')));
    it('55 min estimé à vérifier', () =>
      expect(ev({ commuteMin: 55, commuteSource: 'estime' })).toEqual({ status: 'a_verifier', reason: 'trajet_limite' }));
    it('65 min estimé refusé', () => expect(ev({ commuteMin: 65, commuteSource: 'estime' })).toEqual(excluded('trajet')));
    it('35 min estimé éligible', () => expect(ev({ commuteMin: 35, commuteSource: 'estime' })).toEqual({ status: 'eligible' }));
    it('trajet inconnu', () => expect(ev({ commuteMin: null, commuteSource: null })).toEqual(excluded('trajet_inconnu')));
    it('mode inconnu traité comme hybride', () => expect(ev({ workMode: 'inconnu' })).toEqual({ status: 'eligible' }));
  });
});

describe('ancienneté (freshness.maxAgeDays)', () => {
  const today = new Date('2026-11-28T12:00:00');
  const cfg15 = { ...cfg, freshness: { maxAgeDays: 15 } };
  it('plus de 15 jours : exclue', () =>
    expect(evaluate(makeOffer({ postedAt: '2026-11-10' }), cfg15, empty, today)).toEqual(excluded('trop_ancienne')));
  it('15 jours ou moins : acceptée', () =>
    expect(evaluate(makeOffer({ postedAt: '2026-11-14' }), cfg15, empty, today).status).not.toBe('exclu'));
  it('date inconnue : exclue', () =>
    expect(evaluate(makeOffer({ postedAt: null }), cfg15, empty, today)).toEqual(excluded('date_inconnue')));
  it('date inconnue sans limite (0) : acceptée', () =>
    expect(evaluate(makeOffer({ postedAt: null }), { ...cfg, freshness: { maxAgeDays: 0 } }, empty, today).status).not.toBe('exclu'));
  it('0 : aucune limite', () =>
    expect(evaluate(makeOffer({ postedAt: '2020-01-01' }), { ...cfg, freshness: { maxAgeDays: 0 } }, empty, today).status).not.toBe('exclu'));
});
