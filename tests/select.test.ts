import { describe, it, expect } from 'vitest';
import { rank } from '../src/select.js';
import { loadConfig } from '../src/config.js';
import { buildSeenIndex } from '../src/dedup.js';
import { makeOffer } from './helpers.js';

const cfg = loadConfig('config', 'tests/fixtures/perso-test.yaml');
const today = new Date('2026-11-27T10:00:00');
const seen = buildSeenIndex([]);

describe('rank', () => {
  it('classe les éligibles, écarte les exclus et calcule le manque', () => {
    const offers = [
      makeOffer({ url: 'https://a/1', title: 'Développeur Full Stack', company: 'A' }),
      makeOffer({ url: 'https://a/2', title: 'Développeur Back-End PHP', company: 'B' }),
      makeOffer({ url: 'https://a/3', contract: 'CDD', company: 'C' }),
      makeOffer({ url: 'https://a/4', salaryText: '35-40 k€', company: 'D' }),
      makeOffer({ url: 'https://a/5', title: 'Lead dev', company: 'E', commuteMin: 45, commuteSource: 'estime' }),
    ];
    const r = rank(offers, cfg, seen, today);
    expect(r.ranked).toHaveLength(3);
    expect(r.shortfall).toBe(17);
    expect(r.ranked[0].company).toBe('B');
    for (let i = 1; i < r.ranked.length; i++) expect(r.ranked[i - 1].score).toBeGreaterThanOrEqual(r.ranked[i].score);
    expect(r.ranked.find((o) => o.company === 'E')?.needsCommuteCheck).toBe(true);
    expect(r.ranked.find((o) => o.company === 'B')?.needsCommuteCheck).toBe(false);
    expect(r.excluded.map((e) => e.reason).sort()).toEqual(['contrat', 'salaire_min']);
  });

  it('liste vide', () => {
    expect(rank([], cfg, seen, today)).toEqual({ ranked: [], excluded: [], shortfall: 20 });
  });

  it('deux offres identiques dans le même lot : une seule gardée', () => {
    const o = makeOffer({ url: 'https://a/1' });
    expect(rank([o, { ...o }], cfg, seen, today).ranked).toHaveLength(1);
  });
});
