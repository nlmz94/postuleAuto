import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
import { persoDir } from './cv/paths.js';

const range = z.tuple([z.number(), z.number()]);
const site = z.enum(['linkedin', 'hellowork', 'wttj', 'welovedevs', 'visiometiers']);

export const ConfigSchema = z.object({
  salary: z.object({ min: z.number(), target: z.number(), estimateMargin: z.number() }),
  commute: z.object({ max: z.number(), verifyFrom: z.number(), verifyTo: z.number() }),
  onsite: z.object({ minSalary: z.number(), maxCommute: z.number() }),
  remote: z.object({ minSalary: z.number() }),
  experience: z.object({ maxRequired: z.number().int().positive() }).default({ maxRequired: 6 }),
  presence: z
    .object({ comfortableDays: z.number().int().min(0).max(5), premiumPerExtraDay: z.number().positive() })
    .default({ comfortableDays: 3, premiumPerExtraDay: 5000 }),
  run: z.object({ target: z.number().int().positive(), perSiteCap: z.record(site, z.number().int()) }),
  pacing: z.object({ actionMs: range, betweenApplicationsS: range }),
  search: z.object({
    home: z.string(),
    keywords: z.object({ fr: z.array(z.string()), en: z.array(z.string()) }),
  }),
  sheet: z
    .object({ id: z.string(), gid: z.coerce.string().default('0') })
    .default({ id: 'A_COMPLETER', gid: '0' }),
});

export type Config = z.infer<typeof ConfigSchema>;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Fusion récursive : les valeurs de `over` remplacent celles de `base` ; les tableaux sont remplacés en bloc. */
export function deepMerge(base: unknown, over: unknown): unknown {
  if (!isObject(base) || !isObject(over)) return over === undefined ? base : over;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = deepMerge(base[k], v);
  return out;
}

/**
 * Règles publiques de `config.yaml`, surchargées par `perso/config.yaml` (ignoré par git) :
 * domicile, Sheet, et tout réglage personnel.
 */
export function loadConfig(path = 'config.yaml', localPath: string | null = join(persoDir(), 'config.yaml')): Config {
  let raw: unknown = parse(readFileSync(path, 'utf8'));
  if (localPath && existsSync(localPath)) raw = deepMerge(raw, parse(readFileSync(localPath, 'utf8')) ?? {});
  const result = ConfigSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Config invalide (${path}${localPath && existsSync(localPath) ? ` + ${localPath}` : ''}) :\n${details}`);
  }
  return result.data;
}

const UNSET = /^\s*(A_COMPLETER)?\s*$/;

/** URL d'export CSV du Sheet de suivi ; erreur explicite si `sheet.id` n'est pas renseigné. */
export function sheetCsvUrl(cfg: Config): string {
  if (UNSET.test(cfg.sheet.id)) throw new Error('sheet.id manquant : renseigne-le dans perso/config.yaml (voir perso.example/config.yaml).');
  return `https://docs.google.com/spreadsheets/d/${cfg.sheet.id}/export?format=csv&gid=${cfg.sheet.gid}`;
}

/** URL d'édition du Sheet (pour l'ouvrir dans le navigateur). */
export function sheetEditUrl(cfg: Config): string {
  sheetCsvUrl(cfg); // même contrôle
  return `https://docs.google.com/spreadsheets/d/${cfg.sheet.id}/edit#gid=${cfg.sheet.gid}`;
}
