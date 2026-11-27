import type { Offer } from './types.js';

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’`]/g, "'");

const DAYS = String.raw`(\d)\s*(?:jours?|j|days?)\b`;
const PER_WEEK = String.raw`(?:\s*(?:par|/)\s*(?:semaine|sem\.?|week)|\s*a week|\s*per week)?`;

// « 3 jours au bureau », « 3 days in the office », « 2 jours de présentiel »
const ONSITE = new RegExp(
  `${DAYS}${PER_WEEK}\\s*(?:de\\s+|en\\s+)?(?:au bureau|sur site|on[- ]?site|in (?:the )?office|presentiel|dans nos locaux|a l'agence)`,
);
// « 2 jours de télétravail », « jusqu'à 3 jours de remote », « 2 days remote »
const REMOTE_AFTER = new RegExp(`${DAYS}${PER_WEEK}\\s*(?:de\\s+|of\\s+)?(?:teletravail|remote|home office|wfh|tt)\\b`);
// « Télétravail : jusqu'à 3 jours par semaine », « remote 2 days »
const REMOTE_BEFORE = new RegExp(`(?:teletravail|remote)\\s*:?\\s*(?:jusqu'?a\\s*|up to\\s*)?${DAYS}`);

/** Jours au bureau par semaine annoncés dans le texte, ou null. La mention « au bureau » l'emporte. */
export function parseOnsiteDays(text: string | null | undefined): number | null {
  if (!text) return null;
  const t = norm(text);
  const onsite = t.match(ONSITE);
  if (onsite) return clampDays(Number(onsite[1]));
  const remote = t.match(REMOTE_AFTER) ?? t.match(REMOTE_BEFORE);
  if (remote) return clampDays(5 - Number(remote[1]));
  return null;
}

const clampDays = (n: number) => (n >= 0 && n <= 5 ? n : null);

/**
 * Jours au bureau : champ de l'offre, sinon mode de travail (sur site = 5, télétravail complet = 0),
 * sinon lus dans la description ; null si inconnu.
 */
export function onsiteDays(o: Offer): number | null {
  if (o.onsiteDays !== undefined && o.onsiteDays !== null) return o.onsiteDays;
  if (o.workMode === 'sur_site') return 5;
  if (o.workMode === 'teletravail') return 0;
  return parseOnsiteDays(o.description);
}
