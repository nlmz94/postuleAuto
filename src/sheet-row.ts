import type { Config, SheetValue } from './config.js';
import { canonicalUrl, parseCsv, type SheetRow } from './dedup.js';
import { parseSalary } from './salary.js';
import type { Offer } from './types.js';

export interface Application {
  offer: Offer;
  sentAt: string | null; // ISO, null si la candidature n'est pas envoyée
  status: string; // sheet.statuses.sent ou sheet.statuses.manual
  shortTitle: string;
  companyLabel: string; // ex. "Parallel (Paris 2e)"
}

type SheetCfg = Config['sheet'];

export function formatDate(iso: string | null, format: SheetCfg['dateFormat']): string {
  if (!iso) return '';
  let y: string, m: string, d: string;
  const plain = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (plain) {
    [, y, m, d] = plain;
  } else {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const p = (n: number) => String(n).padStart(2, '0');
    [y, m, d] = [String(date.getFullYear()), p(date.getMonth() + 1), p(date.getDate())];
  }
  if (format === 'YYYY-MM-DD') return `${y}-${m}-${d}`;
  if (format === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
  return `${d}/${m}/${y}`;
}

const k = (v: number) => Math.round(v / 1000);

function salaryLabel(o: Offer, labels: SheetCfg['salaryLabels']): string {
  const r = parseSalary(o.salaryText);
  if (r) return r.min === r.max ? `${k(r.min)} k€` : `${k(r.min)}-${k(r.max)} k€`;
  // Seul le salaire affiché sur l'offre va dans le Sheet : l'estimation reste interne (filtre et score).
  return labels.unknown;
}

function cellValue(value: SheetValue, a: Application, cfg: Config): string {
  const o = a.offer;
  const s = cfg.sheet;
  switch (value) {
    case 'postedAt':
      return formatDate(o.postedAt, s.dateFormat);
    case 'sentAt':
      return a.status === s.statuses.sent ? formatDate(a.sentAt, s.dateFormat) : '';
    case 'siteLabel':
      return o.siteLabel;
    case 'title':
      return o.title;
    case 'contract':
      return cfg.contract.label;
    case 'company':
      return a.companyLabel;
    case 'url':
      return o.url;
    case 'shortTitle':
      return a.shortTitle;
    case 'status':
      return a.status;
    case 'salary':
      return salaryLabel(o, s.salaryLabels);
    case 'rejectReason':
      return '';
  }
}

/** Les cellules de la ligne, dans l'ordre de `sheet.columns` ; vides pour les colonnes sans `value`. */
export function toSheetRow(a: Application, cfg: Config): string[] {
  const { sent, manual } = cfg.sheet.statuses;
  if (a.status !== sent && a.status !== manual) {
    throw new Error(`Statut « ${a.status} » inconnu : attendu « ${sent} » ou « ${manual} » (sheet.statuses)`);
  }
  return cfg.sheet.columns.map((c) => (c.value ? cellValue(c.value, a, cfg) : ''));
}

export function toTsv(row: string[]): string {
  return row.map((v) => v.replace(/[\t\r\n]+/g, ' ').trim()).join('\t');
}

/** La ligne de l'offre est présente, avec le lien et le contrat dans leurs colonnes (sinon : collage décalé). */
export function verifyRow(rows: SheetRow[], url: string, cfg: Config): { ok: boolean; problem?: string } {
  const cols = cfg.sheet.columns;
  const link = cols.findIndex((c) => c.value === 'url');
  const contract = cols.findIndex((c) => c.value === 'contract');
  const target = canonicalUrl(url);
  for (const r of rows) {
    const at = r.cells.findIndex((v) => v.trim() !== '' && canonicalUrl(v) === target);
    if (at === -1) continue;
    if (at !== link) return { ok: false, problem: `Ligne décalée : le lien est en colonne ${at + 1} au lieu de ${link + 1}` };
    if (contract >= 0 && (r.cells[contract] ?? '') !== cfg.contract.label) {
      return { ok: false, problem: `Ligne décalée : « ${cfg.contract.label} » absent de sa colonne` };
    }
    return { ok: true };
  }
  return { ok: false, problem: `Ligne absente du Sheet pour ${url}` };
}

/** Numéro (1-based) de la ligne du Sheet où coller : juste après la dernière ligne non vide. */
export function nextEmptyRow(csv: string): number {
  const records = parseCsv(csv.replace(/^﻿/, ''));
  let last = 0;
  records.forEach((r, i) => {
    if (r.some((v) => v.trim() !== '')) last = i + 1;
  });
  return last + 1;
}

/** Lettre de la colonne (A, B, …, Z, AA…) dont la `value` vaut `value` dans sheet.columns. */
export function columnLetter(cfg: Config, value: SheetValue): string {
  const i = cfg.sheet.columns.findIndex((c) => c.value === value);
  if (i < 0) throw new Error(`Aucune colonne avec value: ${value} dans sheet.columns`);
  return letter(i + 1);
}

/** Candidature du Sheet avec son numéro de ligne (1-based, en-tête = 1), pour la commande /mails. */
export interface ApplicationRow {
  row: number;
  company: string;
  title: string;
  shortTitle: string;
  siteLabel: string;
  url: string;
  status: string;
  rejectReason: string;
}

/** Candidatures du Sheet (export CSV) ; les lignes vides sont ignorées sans décaler les numéros. */
export function listApplications(csv: string, cfg: Config): ApplicationRow[] {
  const [, ...data] = parseCsv(csv.replace(/^﻿/, ''));
  const col = (v: SheetValue) => cfg.sheet.columns.findIndex((c) => c.value === v);
  const get = (r: string[], v: SheetValue) => (col(v) >= 0 ? (r[col(v)] ?? '').trim() : '');
  return data.flatMap((r, i) =>
    r.some((v) => v.trim() !== '')
      ? [{ row: i + 2, company: get(r, 'company'), title: get(r, 'title'), shortTitle: get(r, 'shortTitle'), siteLabel: get(r, 'siteLabel'), url: get(r, 'url'), status: get(r, 'status'), rejectReason: get(r, 'rejectReason') }]
      : [],
  );
}

/** Cellules (notation A1) dont la valeur diffère entre deux exports CSV du Sheet. */
export function diffCells(beforeCsv: string, afterCsv: string): { cell: string; before: string; after: string }[] {
  const a = parseCsv(beforeCsv.replace(/^﻿/, ''));
  const b = parseCsv(afterCsv.replace(/^﻿/, ''));
  const out: { cell: string; before: string; after: string }[] = [];
  for (let r = 0; r < Math.max(a.length, b.length); r++) {
    const ra = a[r] ?? [], rb = b[r] ?? [];
    for (let c = 0; c < Math.max(ra.length, rb.length); c++) {
      const va = ra[c] ?? '', vb = rb[c] ?? '';
      if (va !== vb) out.push({ cell: letter(c + 1) + (r + 1), before: va, after: vb });
    }
  }
  return out;
}

function letter(n: number): string {
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
