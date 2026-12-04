import { z } from 'zod';
import { canonicalUrl, offerKey } from '../dedup.js';
import { isoDay, readJson, writeJsonAtomic } from './json-store.js';

export const DEFAULT_OFFRES_FILE = 'cache/offres.json';

export const VERDICTS = ['envoyee', 'manuel', 'exclue', 'nulle'] as const;
export type Verdict = (typeof VERDICTS)[number];

/** Motifs qui peuvent disparaître (annonce complétée, trajet vérifié…) : l'offre est revue après le délai. */
export const TEMPORARY_MOTIFS = ['contrat_vide', 'salaire_inconnu', 'trajet_inconnu', 'adresse_introuvable'];

/**
 * Verdict qui vaut pour la même offre publiée sous une autre URL (rapprochement société|intitulé)
 * et qui ne dépend pas des critères de la config : la candidature est faite, ou l'offre est trop vieille.
 */
const isStable = (e: { verdict: Verdict; motif: string | null }) =>
  e.verdict !== 'exclue' || !!e.motif && (e.motif.startsWith('deja_') || e.motif === 'trop_ancienne');
/** Rapprochement par société|intitulé seulement pour une candidature faite (sinon : autre lieu, autre salaire…). */
const followsKey = (e: { verdict: Verdict; motif: string | null }) =>
  e.verdict === 'envoyee' || e.verdict === 'manuel' || (e.verdict === 'exclue' && !!e.motif?.startsWith('deja_'));

export const OffreVueSchema = z.object({
  url: z.string(),
  aliases: z.array(z.string()),
  key: z.string(),
  company: z.string(),
  title: z.string(),
  site: z.string(),
  verdict: z.enum(VERDICTS),
  motif: z.string().nullable(),
  postedAt: z.string().nullable(),
  firstSeen: z.string(),
  lastSeen: z.string(),
  recheckAfter: z.string().nullable(),
});
export type OffreVue = z.infer<typeof OffreVueSchema>;
export const OffresFileSchema = z.record(z.string(), OffreVueSchema);
type OffresFile = z.infer<typeof OffresFileSchema>;

export interface RecordInput {
  url: string;
  company: string;
  title: string;
  site: string;
  verdict: Verdict;
  motif?: string | null;
  postedAt?: string | null;
}
interface Opts {
  file?: string;
  today?: Date;
  titleNoise?: string[];
}

const load = (file: string): OffresFile => readJson(file, OffresFileSchema, {});

/** Clé société|intitulé, vide si l'une des deux manque (pas de rapprochement sur des champs vides). */
const keyOf = (company: string, title: string, noise: string[] = []) =>
  company.trim() && title.trim() ? offerKey(company, title, noise) : '';

function findEntry(data: OffresFile, urls: string[], key: string): string | null {
  const canon = urls.map(canonicalUrl);
  for (const [id, e] of Object.entries(data)) {
    if (canon.includes(id) || e.aliases.some((a) => canon.includes(canonicalUrl(a)))) return id;
  }
  if (key) for (const [id, e] of Object.entries(data)) if (e.key === key && followsKey(e)) return id;
  return null;
}

export function recordOffer(input: RecordInput, opts: Opts & { recheckDays: number }): OffreVue {
  const file = opts.file ?? DEFAULT_OFFRES_FILE;
  const today = opts.today ?? new Date();
  const data = load(file);
  const key = keyOf(input.company, input.title, opts.titleNoise);
  const id = findEntry(data, [input.url], key) ?? canonicalUrl(input.url);
  const prev = data[id];
  const motif = input.motif ?? null;
  const recheck = motif && TEMPORARY_MOTIFS.includes(motif) ? new Date(today.getTime() + opts.recheckDays * 86_400_000) : null;
  const aliases = new Set(prev?.aliases ?? []);
  if (prev && canonicalUrl(prev.url) !== canonicalUrl(input.url)) aliases.add(input.url);
  const entry: OffreVue = {
    url: prev?.url ?? input.url,
    aliases: [...aliases],
    key: key || prev?.key || '',
    company: input.company || prev?.company || '',
    title: input.title || prev?.title || '',
    site: input.site || prev?.site || '',
    verdict: input.verdict,
    motif,
    postedAt: input.postedAt ?? prev?.postedAt ?? null,
    firstSeen: prev?.firstSeen ?? isoDay(today),
    lastSeen: isoDay(today),
    recheckAfter: recheck ? isoDay(recheck) : null,
  };
  data[id] = entry;
  writeJsonAtomic(file, data);
  return entry;
}

/** `ref` : une URL, ou « société|intitulé ». */
export function checkOffer(ref: string, opts: Opts = {}): { status: 'inconnue' | 'a_revoir' | Verdict; motif: string | null } {
  const data = load(opts.file ?? DEFAULT_OFFRES_FILE);
  const isUrl = /^https?:\/\//i.test(ref.trim());
  const [company, title] = isUrl ? ['', ''] : ref.split('|');
  const id = findEntry(data, isUrl ? [ref] : [], isUrl ? '' : keyOf(company ?? '', title ?? '', opts.titleNoise));
  if (!id) return { status: 'inconnue', motif: null };
  const e = data[id];
  const today = isoDay(opts.today ?? new Date());
  if (e.recheckAfter && today >= e.recheckAfter) return { status: 'a_revoir', motif: e.motif };
  return { status: e.verdict, motif: e.motif };
}

export function addAlias(url: string, other: string, file = DEFAULT_OFFRES_FILE): void {
  const data = load(file);
  const id = findEntry(data, [url], '');
  if (!id) throw new Error(`Offre inconnue : ${url}`);
  if (!data[id].aliases.includes(other)) data[id].aliases.push(other);
  writeJsonAtomic(file, data);
}

/** Sépare les offres déjà jugées définitivement (exclues d'office avec leur motif) des autres. */
export function applyMemory<O extends { url: string; company: string; title: string }>(
  offers: O[],
  opts: Opts = {},
): { kept: O[]; excluded: { offer: O; reason: string }[] } {
  const kept: O[] = [];
  const excluded: { offer: O; reason: string }[] = [];
  for (const o of offers) {
    let r = checkOffer(o.url, opts);
    if (r.status === 'inconnue' && o.company && o.title) r = checkOffer(`${o.company}|${o.title}`, opts);
    // Exclusion liée aux critères (salaire, trajet, contrat…) : rescorée par rank, la config a pu changer.
    if (r.status === 'inconnue' || r.status === 'a_revoir' || !isStable({ verdict: r.status, motif: r.motif })) kept.push(o);
    else excluded.push({ offer: o, reason: r.motif ?? 'deja_vue' });
  }
  return { kept, excluded };
}

/**
 * Mémorise un événement `envoyee` / `manuel` du journal. `offers` : les offres du lancement (société, intitulé…).
 * Ne lève jamais : renvoie un avertissement (l'événement est déjà journalisé, le relancer créerait un doublon).
 */
export function rememberLogged(
  type: string,
  data: unknown,
  offers: { url: string; company: string; title: string; site: string; postedAt: string | null }[],
  opts: Opts & { recheckDays: number },
): string | null {
  const d = (data ?? {}) as Record<string, unknown>;
  if ((type !== 'envoyee' && type !== 'manuel') || typeof d.url !== 'string') return null;
  const url = d.url;
  try {
    const known = offers.find((o) => canonicalUrl(o.url) === canonicalUrl(url));
    recordOffer(
      {
        url,
        company: known?.company ?? '',
        title: known?.title ?? '',
        site: known?.site ?? '',
        verdict: type,
        motif: typeof d.motif === 'string' ? d.motif : null,
        postedAt: known?.postedAt ?? null,
      },
      opts,
    );
    return known ? null : `mémoire : offre absente du journal du lancement, enregistrée sans société ni intitulé (${url})`;
  } catch (e) {
    return `mémoire non mise à jour : ${(e as Error).message}`;
  }
}
