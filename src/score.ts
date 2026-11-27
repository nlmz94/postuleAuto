import type { Config } from './config.js';
import { salaryForScore } from './salary.js';
import type { Offer } from './types.js';

export interface Score {
  total: number;
  poste: number;
  stack: number;
  salaire: number;
  mode: number;
  fraicheur: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function poste(title: string): number {
  const t = fold(title);
  if (/back[\s-]?end/.test(t)) return 30;
  if (/\blead\b|referent|architecte?\b|architect/.test(t)) return 24;
  if (/full[\s-]?stack/.test(t)) return 18;
  if (/\bphp\b|symfony|\bapi\b/.test(t)) return 30; // poste back-end sans le mot « back-end »
  return 8;
}

function stack(text: string): number {
  const t = fold(text);
  let s = /\bphp\b|symfony/.test(t) ? 17 : /\bnode|typescript|nestjs/.test(t) ? 10 : 0;
  if (/\bvue|nuxt/.test(t)) s += 4;
  if (/docker|kubernetes|\bk8s\b|\bgcp\b/.test(t)) s += 4;
  return Math.min(25, s);
}

function salaire(o: Offer, cfg: Config): number {
  const v = salaryForScore(o);
  if (v === null) return 6;
  const { min, target } = cfg.salary;
  if (v >= target) return 12 + Math.min(8, (v - target) / 2500);
  return clamp(((v - min) / (target - min)) * 12, 0, 12);
}

function mode(o: Offer, cfg: Config): number {
  if (o.workMode === 'teletravail') return 10;
  const proximity = 8 * (1 - (o.commuteMin ?? cfg.commute.max) / cfg.commute.max);
  const base = o.workMode === 'sur_site' ? 4 : 7;
  return clamp(base + proximity, 0, 15);
}

function fraicheur(postedAt: string | null, today: Date): number {
  if (!postedAt) return 4;
  const days = (today.getTime() - new Date(postedAt).getTime()) / 86_400_000;
  if (Number.isNaN(days)) return 4;
  if (days <= 2) return 10;
  if (days <= 7) return 7;
  if (days <= 14) return 4;
  if (days <= 30) return 2;
  return 0;
}

export function score(o: Offer, cfg: Config, today: Date): Score {
  const parts = {
    poste: poste(o.title),
    stack: stack(`${o.title} ${o.description}`),
    salaire: salaire(o, cfg),
    mode: mode(o, cfg),
    fraicheur: fraicheur(o.postedAt, today),
  };
  const total = Math.round((parts.poste + parts.stack + parts.salaire + parts.mode + parts.fraicheur) * 10) / 10;
  return { total, ...parts };
}
