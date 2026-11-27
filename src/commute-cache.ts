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

function load(file: string): Record<string, CommuteEntry> {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

export function getCommute(address: string, file = DEFAULT_FILE): CommuteEntry | null {
  return load(file)[keyOf(address)] ?? null;
}

/** Enregistre un trajet ; une valeur Google Maps n'est jamais écrasée par une estimation. */
export function setCommute(address: string, minutes: number, source: CommuteSource, file = DEFAULT_FILE): void {
  const all = load(file);
  const k = keyOf(address);
  if (all[k]?.source === 'maps' && source === 'estime') return;
  all[k] = { minutes, source };
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(all, null, 2));
}
