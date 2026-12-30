import type { SheetValue } from './config.js';
import type { Offer } from './types.js';

/** Colonne du Sheet (config/sheet.yaml) : en-tête et donnée écrite, absente pour une colonne remplie à la main. */
export interface SheetColumn {
  header: string;
  value?: SheetValue;
}

/** Ligne du Sheet : cellules brutes et valeurs des colonnes repérées par leur `value`. */
export interface SheetRow {
  cells: string[];
  values: Partial<Record<SheetValue, string>>;
}

export function toSheetRowObject(cells: string[], columns: SheetColumn[]): SheetRow {
  const values: SheetRow['values'] = {};
  columns.forEach((c, i) => {
    if (c.value) values[c.value] = cells[i] ?? '';
  });
  return { cells, values };
}

/** Parser CSV RFC 4180 : guillemets, "" échappés, sauts de ligne dans les champs. */
export function parseCsv(csv: string): string[][] {
  const records: string[][] = [];
  let field = '';
  let record: string[] = [];
  let inQuotes = false;
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i];
    if (inQuotes) {
      if (c === '"' && csv[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        inQuotes = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      record.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && csv[i + 1] === '\n') i++;
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else {
      field += c;
    }
  }
  if (field !== '' || record.length > 0) {
    record.push(field);
    records.push(record);
  }
  return records;
}

/** Lignes du Sheet (en-tête exclu), lignes entièrement vides ignorées. */
export function parseSheetCsv(csv: string, columns: SheetColumn[]): SheetRow[] {
  const [, ...data] = parseCsv(csv.replace(/^\uFEFF/, ''));
  return data.filter((r) => r.some((v) => v.trim() !== '')).map((r) => toSheetRowObject(r, columns));
}

/** Export CSV du Sheet de suivi ; l'URL vient de `sheetCsvUrl(loadConfig())`. */
export async function fetchSheetCsv(url: string): Promise<string> {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`Lecture du Sheet impossible (HTTP ${res.status})`);
  return res.text();
}

export function canonicalUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return url.trim().toLowerCase();
  }
  if (u.hostname.includes('linkedin.')) {
    const id = u.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d{6,})\/?$/)?.[1] ?? u.searchParams.get('currentJobId');
    if (id) return `linkedin:${id}`;
  }
  // WeLoveDevs : toutes les offres partagent le même chemin, seul `jobId` les distingue.
  if (/(^|\.)welovedevs\.com$/.test(u.hostname)) {
    const id = u.searchParams.get('jobId');
    if (id) return `welovedevs:${id.toLowerCase()}`;
  }
  return `${u.protocol}//${u.host}${u.pathname}`.toLowerCase().replace(/\/+$/, '');
}

function basicNormalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ');
}

// Formes juridiques et mots génériques qui varient d'un site à l'autre pour une même société.
const COMPANY_NOISE =
  /\b(sas|sasu|sa|sarl|eurl|inc|ltd|gmbh|llc|group|groupe|france|technologies|technology|tech|consulting|digital)\b/g;

export function normalizeCompany(s: string): string {
  return basicNormalize(s)
    .replace(/\b([a-z])\.(?=[a-z]\.)/g, '$1') // S.A.S. → SAS.
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(COMPANY_NOISE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Mentions qui décorent un intitulé sans changer le poste. Les lieux viennent de search.titleNoise.
const TITLE_NOISE = /\b(cdi|cdd|hybride|hybrid|teletravail|remote|full remote|[hfmxd](\s*\/\s*[hfmxd])+)\b/g;

const words = (s: string) => s.replace(/[^a-z0-9]+/g, ' ').trim();

/** Intitulé normalisé, mots triés : l'ordre des mots ne compte pas. `extraNoise` : mots propres à la recherche (lieux…). */
export function normalizeTitle(s: string, extraNoise: string[] = []): string {
  let t = ` ${words(
    basicNormalize(s)
      .replace(/[·•.]\s*(se|euse|e|ice|trice)\b/g, '') // écriture inclusive : développeur·se
      .replace(/\d+\s*-\s*\d+\s*k\s*(€|eur)?/g, ' ')
      .replace(TITLE_NOISE, ' '),
  )} `;
  // Après normalisation, « Île-de-France » et « ile de france » sont identiques.
  for (const n of extraNoise.map((w) => words(basicNormalize(w))).filter(Boolean)) {
    while (t.includes(` ${n} `)) t = t.replace(` ${n} `, ' ');
  }
  return [...new Set(t.split(/\s+/).filter(Boolean))].sort().join(' ');
}

/** Ajoute des URLs déjà candidatées (journal) à l'index. */
export function addUrls(idx: SeenIndex, urls: string[]): void {
  for (const u of urls) idx.urls.add(canonicalUrl(u));
}

export interface SeenIndex {
  urls: Set<string>;
  keys: Set<string>;
  titleNoise: string[];
}

/** Clé société + intitulé, insensible aux variantes d'écriture entre sites. */
export const offerKey = (company: string, title: string, titleNoise: string[] = []) =>
  `${normalizeCompany(company)}|${normalizeTitle(title, titleNoise)}`;

/** Index des offres déjà dans le Sheet : par URL (colonne url) et par société + intitulé (colonnes company, title). */
export function buildSeenIndex(rows: SheetRow[], titleNoise: string[] = []): SeenIndex {
  const idx: SeenIndex = { urls: new Set(), keys: new Set(), titleNoise };
  for (const { values } of rows) {
    const link = (values.url ?? '').trim();
    if (link) idx.urls.add(canonicalUrl(link));
    const company = (values.company ?? '').trim();
    const title = (values.title ?? '').trim();
    if (company && title) idx.keys.add(offerKey(company, title, titleNoise));
  }
  return idx;
}

export function isSeen(o: Offer, idx: SeenIndex): boolean {
  return idx.urls.has(canonicalUrl(o.url)) || idx.keys.has(offerKey(o.company, o.title, idx.titleNoise));
}
