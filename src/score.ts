import type { Config } from './config.js';
import { onsiteDays } from './onsite.js';
import { salaryForScore } from './salary.js';
import { fold, re } from './text.js';
import type { Offer } from './types.js';

export interface Score {
  total: number;
  poste: number;
  stack: number;
  salaire: number;
  mode: number;
  fraicheur: number;
  /** Pénalité (≤ 0) : jours au bureau au-delà du confortable, non compensés par le salaire. */
  presence: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Premier motif de `scoring.poste.rules` trouvé dans l'intitulé. */
function poste(title: string, cfg: Config): number {
  const t = fold(title);
  const { rules, default: fallback } = cfg.scoring.poste;
  return rules.find((r) => re(r.pattern).test(t))?.points ?? fallback;
}

/** Meilleur motif de chaque groupe de `scoring.stack.rules`, groupes additionnés, plafonné. */
function stack(text: string, cfg: Config): number {
  const t = fold(text);
  const best = new Map<string, number>();
  for (const r of cfg.scoring.stack.rules) {
    if (re(r.pattern).test(t)) best.set(r.group, Math.max(best.get(r.group) ?? 0, r.points));
  }
  const sum = [...best.values()].reduce((a, b) => a + b, 0);
  return Math.min(cfg.scoring.stack.max, sum);
}

function salaire(o: Offer, cfg: Config): number {
  const s = cfg.scoring.salaire;
  const v = salaryForScore(o);
  if (v === null) return s.unknown;
  const { min, target } = cfg.salary;
  if (v >= target) return Math.min(s.max, s.atTarget + (v - target) / s.stepAboveTarget);
  return clamp(((v - min) / (target - min)) * s.atTarget, 0, s.atTarget);
}

function mode(o: Offer, cfg: Config): number {
  const m = cfg.scoring.mode;
  if (o.workMode === 'teletravail') return m.teletravail;
  const proximity = m.proximity * (1 - (o.commuteMin ?? cfg.commute.max) / cfg.commute.max);
  return clamp(m[o.workMode] + proximity, 0, m.max);
}

/**
 * Chaque jour au bureau au-delà de `presence.comfortableDays` doit être payé `premiumPerExtraDay` de plus que la cible.
 * Les jours non compensés coûtent `pointsPerDay` chacun, pondérés par le trajet (×0,5 à côté, ×1,5 au trajet maximal).
 */
function presence(o: Offer, cfg: Config): number {
  const p = cfg.presence;
  const days = onsiteDays(o);
  if (days === null) return 0;
  const extra = days - p.comfortableDays;
  if (extra <= 0) return 0;
  const salary = salaryForScore(o) ?? cfg.salary.min;
  const needed = cfg.salary.target + extra * p.premiumPerExtraDay;
  const uncompensated = clamp((needed - salary) / p.premiumPerExtraDay, 0, extra);
  const commuteWeight = 0.5 + clamp((o.commuteMin ?? cfg.commute.max) / cfg.commute.max, 0, 1);
  const penalty = Math.round(p.pointsPerDay * uncompensated * commuteWeight * 10) / 10;
  return penalty === 0 ? 0 : -penalty;
}

function fraicheur(postedAt: string | null, today: Date, cfg: Config): number {
  const f = cfg.scoring.fraicheur;
  if (!postedAt) return f.unknown;
  const days = (today.getTime() - new Date(postedAt).getTime()) / 86_400_000;
  if (Number.isNaN(days)) return f.unknown;
  const steps = [...f.steps].sort((a, b) => a.maxDays - b.maxDays);
  return steps.find((s) => days <= s.maxDays)?.points ?? f.older;
}

export function score(o: Offer, cfg: Config, today: Date): Score {
  const parts = {
    poste: poste(o.title, cfg),
    stack: stack(`${o.title} ${o.description}`, cfg),
    salaire: salaire(o, cfg),
    mode: mode(o, cfg),
    fraicheur: fraicheur(o.postedAt, today, cfg),
    presence: presence(o, cfg),
  };
  const sum = parts.poste + parts.stack + parts.salaire + parts.mode + parts.fraicheur + parts.presence;
  const total = Math.round(Math.max(0, sum) * 10) / 10;
  return { total, ...parts };
}
