import type { Config } from './config.js';
import { canonicalUrl, normalizeCompany, normalizeTitle, type SeenIndex } from './dedup.js';
import { evaluate, type ExclusionReason } from './filter.js';
import { score } from './score.js';
import type { Offer } from './types.js';

export type RankedOffer = Offer & { score: number; needsCommuteCheck: boolean };

export interface RankResult {
  ranked: RankedOffer[];
  excluded: { offer: Offer; reason: ExclusionReason }[];
  shortfall: number;
}

export function rank(offers: Offer[], cfg: Config, seen: SeenIndex, today: Date): RankResult {
  const ranked: RankedOffer[] = [];
  const excluded: RankResult['excluded'] = [];
  const batch = new Set<string>();

  for (const o of offers) {
    const keys = [canonicalUrl(o.url), `${normalizeCompany(o.company)}|${normalizeTitle(o.title)}`];
    if (keys.some((k) => batch.has(k))) continue; // même offre vue deux fois dans ce lancement
    keys.forEach((k) => batch.add(k));

    const v = evaluate(o, cfg, seen);
    if (v.status === 'exclu') {
      excluded.push({ offer: o, reason: v.reason });
      continue;
    }
    ranked.push({ ...o, score: score(o, cfg, today).total, needsCommuteCheck: v.status === 'a_verifier' });
  }

  ranked.sort((a, b) => b.score - a.score || (b.postedAt ?? '').localeCompare(a.postedAt ?? ''));
  return { ranked, excluded, shortfall: Math.max(0, cfg.run.target - ranked.length) };
}
