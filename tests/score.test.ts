import { describe, it, expect } from 'vitest';
import { score } from '../src/score.js';
import { loadConfig } from '../src/config.js';
import { makeOffer } from './helpers.js';

const cfg = loadConfig('config', 'tests/fixtures/perso-test.yaml');
const today = new Date('2026-11-27T10:00:00');

describe('score', () => {
  const backend = makeOffer({
    title: 'Développeur Back-End PHP Symfony',
    description: 'API Symfony, Docker, Kubernetes',
    salaryText: '55-60 k€',
    commuteMin: 20,
    postedAt: '2026-11-26',
  });

  it('une offre back-end Symfony bien payée et proche score haut', () => {
    const s = score(backend, cfg, today);
    expect(s.poste).toBe(30);
    expect(s.total).toBeGreaterThanOrEqual(85);
    expect(s.total).toBeLessThanOrEqual(100);
  });

  it('une offre full stack React/Node à 45-50 k€ score plus bas', () => {
    const fullstack = makeOffer({
      title: 'Développeur Fullstack React/Node',
      description: 'React, Node.js',
      salaryText: '45-50 k€',
      commuteMin: 20,
      postedAt: '2026-11-26',
    });
    expect(score(fullstack, cfg, today).total).toBeLessThan(score(backend, cfg, today).total);
  });

  it('référent technique entre back-end et full stack', () => {
    expect(score(makeOffer({ title: 'Référent technique PHP' }), cfg, today).poste).toBe(24);
    expect(score(makeOffer({ title: 'Full Stack Developer' }), cfg, today).poste).toBe(18);
    expect(score(makeOffer({ title: 'Data Engineer' }), cfg, today).poste).toBe(8);
  });

  it('fraîcheur', () => {
    expect(score(makeOffer({ postedAt: '2026-11-17' }), cfg, today).fraicheur).toBe(4);
    expect(score(makeOffer({ postedAt: null }), cfg, today).fraicheur).toBe(4);
    expect(score(makeOffer({ postedAt: '2026-09-01' }), cfg, today).fraicheur).toBe(0);
  });

  describe('présence au bureau (confortable : 3 jours, +5 k€ par jour en plus)', () => {
    const at = (o: Parameters<typeof makeOffer>[0]) => score(makeOffer(o), cfg, today).presence;
    it('3 jours ou moins : aucune pénalité', () => {
      expect(at({ onsiteDays: 3, salaryText: '40-50 k€', commuteMin: 50 })).toBe(0);
      expect(at({ workMode: 'teletravail', commuteMin: null })).toBe(0);
      expect(at({ description: 'Télétravail fréquent' })).toBe(0); // jours inconnus
    });
    it('4 jours à 45 k€ près du trajet max : pénalisé', () =>
      expect(at({ onsiteDays: 4, salaryText: '45 k€', commuteMin: 48 })).toBeCloseTo(-5.8, 1));
    it('même offre à 20 min : pénalité plus faible', () => {
      const near = at({ onsiteDays: 4, salaryText: '45 k€', commuteMin: 20 });
      expect(near).toBeLessThan(0);
      expect(near).toBeGreaterThan(at({ onsiteDays: 4, salaryText: '45 k€', commuteMin: 48 }));
    });
    it('4 jours compensés par 55 k€ : aucune pénalité', () =>
      expect(at({ onsiteDays: 4, salaryText: '55 k€', commuteMin: 48 })).toBe(0));
    it('jours lus dans la description', () =>
      expect(at({ description: '1 jour de télétravail par semaine', salaryText: '45 k€', commuteMin: 48 })).toBeLessThan(0));
    it('à poste égal, 4 jours mal payés passent derrière 2 jours', () => {
      const base = { salaryText: '45 k€', commuteMin: 45 };
      expect(score(makeOffer({ ...base, onsiteDays: 4 }), cfg, today).total).toBeLessThan(
        score(makeOffer({ ...base, onsiteDays: 2 }), cfg, today).total,
      );
    });
  });

  it('mode borné à [0, 15] même avec un trajet hors norme', () => {
    const s = score(makeOffer({ commuteMin: 120 }), cfg, today).mode;
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThanOrEqual(15);
  });
});
