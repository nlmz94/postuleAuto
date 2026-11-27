import { canonicalUrl, parseCsv, SHEET_COLUMNS, type SheetRow } from './dedup.js';
import { parseSalary } from './salary.js';
import type { Offer } from './types.js';

export interface Application {
  offer: Offer;
  sentAt: string | null; // ISO, null si « À faire manuellement »
  status: 'Envoyée' | 'À faire manuellement';
  shortTitle: string;
  companyLabel: string; // ex. "Parallel (Paris 2e)"
}

function frDate(iso: string | null): string {
  if (!iso) return '';
  const plain = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (plain) return `${plain[3]}/${plain[2]}/${plain[1]}`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

const k = (v: number) => Math.round(v / 1000);

function salaryLabel(o: Offer): string {
  const r = parseSalary(o.salaryText);
  if (r) return r.min === r.max ? `${k(r.min)} k€` : `${k(r.min)}-${k(r.max)} k€`;
  if (o.salaryEstimate !== null) return `Non indiqué (estimé ~${k(o.salaryEstimate)} k€)`;
  return 'Non indiqué';
}

/** Les 15 valeurs, dans l'ordre de SHEET_COLUMNS. */
export function toSheetRow(a: Application): string[] {
  const o = a.offer;
  return [
    frDate(o.postedAt),
    a.status === 'Envoyée' ? frDate(a.sentAt) : '',
    o.siteLabel,
    o.title,
    'CDI',
    a.companyLabel,
    '', '', '', '', '',
    o.url,
    a.shortTitle,
    a.status,
    salaryLabel(o),
  ];
}

export function toTsv(row: string[]): string {
  return row.map((v) => v.replace(/[\t\r\n]+/g, ' ').trim()).join('\t');
}

const LINK = SHEET_COLUMNS.indexOf("Lien de l'offre");

export function verifyRow(rows: SheetRow[], url: string): { ok: boolean; problem?: string } {
  const target = canonicalUrl(url);
  for (const r of rows) {
    const cells = SHEET_COLUMNS.map((c) => r[c]);
    const at = cells.findIndex((v) => v.trim() !== '' && canonicalUrl(v) === target);
    if (at === -1) continue;
    if (at !== LINK) return { ok: false, problem: `Ligne décalée : le lien est en colonne ${at + 1} au lieu de ${LINK + 1}` };
    if (r['Type de contrat (CDD / CDI)'] !== 'CDI') return { ok: false, problem: 'Ligne décalée : « CDI » absent de sa colonne' };
    return { ok: true };
  }
  return { ok: false, problem: `Ligne absente du Sheet pour ${url}` };
}

/** Numéro (1-based) de la ligne du Sheet où coller : juste après la dernière ligne non vide. */
export function nextEmptyRow(csv: string): number {
  const records = parseCsv(csv.replace(/^\uFEFF/, ''));
  let last = 0;
  records.forEach((r, i) => {
    if (r.some((v) => v.trim() !== '')) last = i + 1;
  });
  return last + 1;
}
