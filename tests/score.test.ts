import { describe, it, expect } from 'vitest';
import { score } from '../src/score.js';
import { loadConfig } from '../src/config.js';
import { makeOffer } from './helpers.js';

const cfg = loadConfig();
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

  it('mode borné à [0, 15] même avec un trajet hors norme', () => {
    const s = score(makeOffer({ commuteMin: 120 }), cfg, today).mode;
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThanOrEqual(15);
  });
});
