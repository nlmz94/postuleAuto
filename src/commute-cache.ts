import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export type CommuteSource = 'estime' | 'maps';
export interface CommuteEntry {
  minutes: number;
  source: CommuteSource;
}

const DEFAULT_FILE = 'cache/commute.json';

const keyOf = (address: string) =>
  address
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

// Numéro (bis/ter éventuel) suivi d'un type de voie : « 55 Rue La Boétie », « 1 All. des Tilleuls ».
const STREET =
  /\b\d+\s*(?:bis|ter|[a-d])?\s*,?\s+(?:rue|avenue|av|boulevard|bd|place|pl|allee|all|quai|cours|chemin|impasse|route|rte|square|passage|esplanade|parvis|villa|cite|sentier|promenade|rond[- ]point|voie|mail|faubourg|fg|parc|street|st|road|rd)\b/;

/**
 * Une adresse « précise » contient un numéro et une voie. Une ville seule (« Paris », « 93200 Saint-Denis »)
 * couvre des trajets trop différents pour être mise en cache : la même valeur servirait à toutes les offres de la ville.
 */
export function isPreciseAddress(address: string): boolean {
  return STREET.test(keyOf(address));
}

export class ImpreciseAddressError extends Error {
  constructor(address: string) {
    super(
      `Adresse imprécise : « ${address} ». Il faut un numéro et une voie (page entreprise, bloc « Le lieu de travail », ` +
        `ou recherche « <Société> <ville> » sur Google Maps). Une estimation à l'échelle de la ville se met dans l'offre, pas dans le cache.`,
    );
  }
}

function load(file: string): Record<string, CommuteEntry> {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

/** Trajet en cache ; toujours null pour une adresse imprécise. */
export function getCommute(address: string, file = DEFAULT_FILE): CommuteEntry | null {
  if (!isPreciseAddress(address)) return null;
  return load(file)[keyOf(address)] ?? null;
}

/** Enregistre un trajet ; une valeur Google Maps n'est jamais écrasée par une estimation. */
export function setCommute(address: string, minutes: number, source: CommuteSource, file = DEFAULT_FILE): void {
  if (!isPreciseAddress(address)) throw new ImpreciseAddressError(address);
  if (!Number.isFinite(minutes) || minutes <= 0) throw new Error(`Durée invalide : ${minutes}`);
  const all = load(file);
  const k = keyOf(address);
  if (all[k]?.source === 'maps' && source === 'estime') return;
  all[k] = { minutes, source };
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(all, null, 2));
}

/** Retire du cache les entrées imprécises écrites avant cette règle. Renvoie les clés supprimées. */
export function purgeImprecise(file = DEFAULT_FILE): string[] {
  const all = load(file);
  const removed = Object.keys(all).filter((k) => !isPreciseAddress(k));
  if (removed.length === 0) return [];
  for (const k of removed) delete all[k];
  writeFileSync(file, JSON.stringify(all, null, 2));
  return removed;
}
