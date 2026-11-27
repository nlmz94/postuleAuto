import type { Offer } from './types.js';

export const SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/<sheet.id>/export?format=csv&gid=0';

export const SHEET_COLUMNS = [
  "Date de parution de l'offre",
  "Date d'envoi de la candidature",
  "Site de l'annonce",
  'Poste proposé',
  'Type de contrat (CDD / CDI)',
  'Nom de la société',
  'Réponse (oui / non)',
  'Date entretien 1',
  'Date entretien 2',
  'Date entretien 3',
  'Date de relance et moyen (mail, téléphone)',
  "Lien de l'offre",
  'Intitulé résumé',
  'Statut',
  'Salaire affiché',
] as const;

export type SheetColumn = (typeof SHEET_COLUMNS)[number];
export type SheetRow = Record<SheetColumn, string>;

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
export function parseSheetCsv(csv: string): SheetRow[] {
  const [, ...data] = parseCsv(csv.replace(/^\uFEFF/, ''));
  return data
    .filter((r) => r.some((v) => v.trim() !== ''))
    .map((r) => Object.fromEntries(SHEET_COLUMNS.map((col, i) => [col, r[i] ?? ''])) as SheetRow);
}

export async function fetchSheetCsv(url = SHEET_CSV_URL): Promise<string> {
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

// Mentions qui décorent un intitulé sans changer le poste.
const TITLE_NOISE =
  /\b(cdi|cdd|hybride|hybrid|teletravail|remote|full remote|paris|ile de france|idf|[hfmxd](\s*\/\s*[hfmxd])+)\b/g;

/** Intitulé normalisé, mots triés : l'ordre des mots ne compte pas. */
export function normalizeTitle(s: string): string {
  const words = basicNormalize(s)
    .replace(/[·•.]\s*(se|euse|e|ice|trice)\b/g, '') // écriture inclusive : développeur·se
    .replace(/\d+\s*-\s*\d+\s*k\s*(€|eur)?/g, ' ')
    .replace(TITLE_NOISE, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return [...new Set(words)].sort().join(' ');
}

/** Ajoute des URLs déjà candidatées (journal) à l'index. */
export function addUrls(idx: SeenIndex, urls: string[]): void {
  for (const u of urls) idx.urls.add(canonicalUrl(u));
}

export interface SeenIndex {
  urls: Set<string>;
  keys: Set<string>;
}

const key = (company: string, title: string) => `${normalizeCompany(company)}|${normalizeTitle(title)}`;

export function buildSeenIndex(rows: SheetRow[]): SeenIndex {
  const idx: SeenIndex = { urls: new Set(), keys: new Set() };
  for (const r of rows) {
    const link = r["Lien de l'offre"].trim();
    if (link) idx.urls.add(canonicalUrl(link));
    if (r['Nom de la société'].trim() && r['Poste proposé'].trim()) {
      idx.keys.add(key(r['Nom de la société'], r['Poste proposé']));
    }
  }
  return idx;
}

export function isSeen(o: Offer, idx: SeenIndex): boolean {
  return idx.urls.has(canonicalUrl(o.url)) || idx.keys.has(key(o.company, o.title));
}
