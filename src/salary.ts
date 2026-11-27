import type { Config } from './config.js';
import type { Offer } from './types.js';

export interface SalaryRange {
  min: number;
  max: number;
}

const NUMBER = /(\d{1,3}(?:[   .]\d{3})+|\d+(?:[.,]\d+)?)\s*(k)?/gi;

/** Fourchette annuelle en euros, ou null si le texte n'en contient pas une exploitable. */
export function parseSalary(text: string | null): SalaryRange | null {
  if (!text) return null;
  if (/\/\s*jour|par jour|\btjm\b|\/\s*j\b|per day|daily/i.test(text)) return null;

  const matches = [...text.matchAll(NUMBER)];
  if (matches.length === 0) return null;

  const anyK = matches.some((m) => m[2]);
  const monthly = /mois|month|mensuel/i.test(text);
  const values = matches.map((m) => {
    let v = Number(m[1].replace(/[   .]/g, '').replace(',', '.'));
    if (v < 1000 && anyK) v *= 1000;
    if (monthly) v *= 12;
    return Math.round(v);
  });

  const plausible = values.filter((v) => v >= 20000 && v <= 300000);
  if (plausible.length === 0) return null;
  return { min: Math.min(...plausible), max: Math.max(...plausible) };
}

/** Pour le minimum absolu : borne haute affichée, sinon l'estimation. */
export function salaryForMinimum(o: Offer): number | null {
  return parseSalary(o.salaryText)?.max ?? o.salaryEstimate;
}

/** Pour les exceptions sur site / télétravail : milieu affiché, sinon estimation moins la marge. */
export function salaryForException(o: Offer, cfg: Config): number | null {
  const r = parseSalary(o.salaryText);
  if (r) return (r.min + r.max) / 2;
  return o.salaryEstimate === null ? null : o.salaryEstimate - cfg.salary.estimateMargin;
}

/** Pour le score : milieu affiché, sinon estimation décotée de 10 %. */
export function salaryForScore(o: Offer): number | null {
  const r = parseSalary(o.salaryText);
  if (r) return (r.min + r.max) / 2;
  return o.salaryEstimate === null ? null : o.salaryEstimate * 0.9;
}
