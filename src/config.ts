import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
import { persoDir } from './cv/paths.js';

const range = z.tuple([z.number(), z.number()]);
const regex = z.string().refine(
  (p) => {
    try {
      new RegExp(p);
      return true;
    } catch {
      return false;
    }
  },
  { message: 'expression régulière invalide' },
);
const points = z.number();

const SiteSchema = z.object({
  name: z.string().min(1),
  enabled: z.boolean().default(true),
  secondary: z.boolean().default(false),
  cap: z.number().int().nonnegative(),
  home: z.string().url(),
  search: z.string().nullable().default(null),
  label: z.string().min(1),
  labelExternal: z.string().optional(),
  notes: z.array(z.string()).default([]),
});

export const SHEET_VALUES = [
  'postedAt',
  'sentAt',
  'siteLabel',
  'title',
  'contract',
  'company',
  'url',
  'shortTitle',
  'status',
  'salary',
  'rejectReason', // motif de refus : vide à la candidature, rempli par /mails
] as const;
export type SheetValue = (typeof SHEET_VALUES)[number];

const SheetSchema = z
  .object({
    id: z.string(),
    gid: z.coerce.string().default('0'),
    dateFormat: z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']).default('DD/MM/YYYY'),
    statuses: z.object({
      sent: z.string(),
      manual: z.string(),
      received: z.string().default('Accusé de réception'),
      info: z.string().default("Demande d'infos"),
      interview: z.string().default('Entretien'),
      offer: z.string().default('Offre reçue'),
      rejected: z.string().default('Refusée'),
      waiting: z.array(z.string()).default([]), // statuts saisis à la main, équivalents à « envoyée » (ex. Relancée)
    }),
    columns: z.array(z.object({ header: z.string(), value: z.enum(SHEET_VALUES).optional() })).min(1),
    salaryLabels: z.object({ unknown: z.string() }),
  })
  .refine((s) => s.columns.some((c) => c.value === 'url'), { message: 'une colonne doit avoir value: url' })
  .refine((s) => new Set(s.columns.filter((c) => c.value).map((c) => c.value)).size === s.columns.filter((c) => c.value).length, {
    message: 'une même value apparaît dans deux colonnes',
  });

export const ConfigSchema = z.object({
  contract: z.object({ label: z.string(), accept: z.array(regex).min(1), reject: z.array(regex) }),
  salary: z.object({ min: z.number(), target: z.number(), estimateMargin: z.number() }),
  commute: z.object({ max: z.number().positive(), verifyFrom: z.number(), verifyTo: z.number() }),
  onsite: z.object({ minSalary: z.number(), maxCommute: z.number() }),
  remote: z.object({ minSalary: z.number() }),
  junior: z.object({ minSalary: z.number() }).default({ minSalary: 0 }),
  experience: z.object({ maxRequired: z.number().int().positive() }),
  freshness: z.object({ maxAgeDays: z.number().int().nonnegative() }),
  memoire: z.object({ recheckDays: z.number().int().positive() }),
  presence: z.object({
    comfortableDays: z.number().int().min(0).max(5),
    premiumPerExtraDay: z.number().positive(),
    pointsPerDay: z.number().nonnegative(),
  }),
  search: z.object({
    home: z.string(),
    region: z.string(),
    fullRemotePass: z.boolean(),
    keywords: z.object({ fr: z.array(z.string()), en: z.array(z.string()) }),
    titleNoise: z.array(z.string()).default([]),
  }),
  run: z.object({
    target: z.number().int().positive(),
    testTarget: z.number().int().positive(),
    offersPerTarget: z.number().positive(),
    maxMinutes: z.number().int().positive().default(30), // durée maximale d'un lancement de /postule
  }),
  pacing: z.object({ actionMs: range, betweenApplicationsS: range }),
  sites: z.record(z.string().regex(/^[a-z0-9_-]+$/, 'identifiant de site : minuscules, chiffres, - ou _'), SiteSchema),
  scoring: z.object({
    poste: z.object({ default: points, rules: z.array(z.object({ pattern: regex, points })) }),
    stack: z.object({
      max: points,
      rules: z.array(z.object({ group: z.string(), pattern: regex, points })),
    }),
    salaire: z.object({ unknown: points, atTarget: points, max: points, stepAboveTarget: z.number().positive() }),
    mode: z.object({
      teletravail: points,
      hybride: points,
      inconnu: points,
      sur_site: points,
      proximity: points,
      max: points,
    }),
    fraicheur: z.object({
      unknown: points,
      steps: z.array(z.object({ maxDays: z.number(), points })),
      older: points,
    }),
  }),
  sheet: SheetSchema,
});

export type Config = z.infer<typeof ConfigSchema>;
export type SiteConfig = Config['sites'][string];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Fusion récursive : les valeurs de `over` remplacent celles de `base` ; les tableaux sont remplacés en bloc. */
export function deepMerge(base: unknown, over: unknown): unknown {
  if (!isObject(base) || !isObject(over)) return over === undefined ? base : over;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = deepMerge(base[k], v);
  return out;
}

const readYaml = (file: string): unknown => parse(readFileSync(file, 'utf8')) ?? {};

/** Un fichier YAML, ou tous les *.yaml d'un dossier fusionnés (ordre alphabétique). */
function readSource(source: string): unknown {
  if (!statSync(source).isDirectory()) return readYaml(source);
  return readdirSync(source)
    .filter((f) => /\.ya?ml$/.test(f))
    .sort()
    .reduce<unknown>((acc, f) => deepMerge(acc, readYaml(join(source, f))), {});
}

const UNSET = /^\s*(A_COMPLETER)?\s*$/;
const isUnset = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && UNSET.test(v));

/** Valeurs propres à chaque personne, laissées à A_COMPLETER dans config/ : à renseigner dans perso/config.yaml. */
function missingPersonal(raw: unknown): string[] {
  const get = (path: string) => path.split('.').reduce<unknown>((o, k) => (isObject(o) ? o[k] : undefined), raw);
  const missing = ['search.home', 'search.region', 'salary.min', 'salary.target', 'sheet.id'].filter((p) => isUnset(get(p)));
  const kw = get('search.keywords');
  const count = isObject(kw) ? [kw.fr, kw.en].reduce<number>((n, l) => n + (Array.isArray(l) ? l.length : 0), 0) : 0;
  if (count === 0) missing.push('search.keywords (fr ou en)');
  return missing;
}

/**
 * Config publique (`config/*.yaml`, valeurs neutres), surchargée dans l'ordre par `localPath`
 * (par défaut `perso/config.yaml`, ignoré par git) : domicile, Sheet, critères et barème de la personne.
 */
export function loadConfig(
  source = 'config',
  localPath: string | string[] | null = join(persoDir(), 'config.yaml'),
): Config {
  const locals = (localPath === null ? [] : [localPath].flat()).filter((p) => existsSync(p));
  const raw = locals.reduce((acc, p) => deepMerge(acc, readYaml(p)), readSource(source));
  const where = [source, ...locals].join(' + ');
  const missing = missingPersonal(raw);
  if (missing.length) {
    throw new Error(
      `Config incomplète (${where}) : à renseigner dans perso/config.yaml (voir perso.example/config.yaml) :\n` +
        missing.map((m) => `- ${m}`).join('\n'),
    );
  }
  const result = ConfigSchema.safeParse(raw);
  if (!result.success) {
    const details = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Config invalide (${where}) :\n${details}`);
  }
  if (result.data.salary.target <= result.data.salary.min) {
    throw new Error(`Config invalide (${where}) :\nsalary.target doit être supérieur à salary.min`);
  }
  return result.data;
}

/** URL d'export CSV du Sheet de suivi ; erreur explicite si `sheet.id` n'est pas renseigné. */
export function sheetCsvUrl(cfg: Config): string {
  if (UNSET.test(cfg.sheet.id)) {
    throw new Error('sheet.id manquant : renseigne-le dans perso/config.yaml (voir perso.example/config.yaml).');
  }
  return `https://docs.google.com/spreadsheets/d/${cfg.sheet.id}/export?format=csv&gid=${cfg.sheet.gid}`;
}

/** URL d'édition du Sheet (pour l'ouvrir dans le navigateur). */
export function sheetEditUrl(cfg: Config): string {
  sheetCsvUrl(cfg); // même contrôle
  return `https://docs.google.com/spreadsheets/d/${cfg.sheet.id}/edit#gid=${cfg.sheet.gid}`;
}

/** Sites actifs, dans l'ordre de la config. */
export function enabledSites(cfg: Config): [string, SiteConfig][] {
  return Object.entries(cfg.sites).filter(([, s]) => s.enabled);
}

/** URL de recherche d'un site pour des mots-clés, ou null si le site impose son champ de recherche. */
export function searchUrl(site: SiteConfig, keywords: string, region: string): string | null {
  if (!site.search) return null;
  return site.search
    .replaceAll('{keywords}', encodeURIComponent(keywords))
    .replaceAll('{region}', encodeURIComponent(region));
}
