import { describe, it, expect } from 'vitest';
import { toSheetRow, toTsv, verifyRow, type Application } from '../src/sheet-row.js';
import { SHEET_COLUMNS, type SheetRow } from '../src/dedup.js';
import { makeOffer } from './helpers.js';

const app = (over: Partial<Application> = {}, offer = {}): Application => ({
  offer: makeOffer({ postedAt: '2026-11-24', salaryText: '45 000 € - 55 000 €', ...offer }),
  sentAt: '2026-11-27T14:03:00',
  status: 'Envoyée',
  shortTitle: 'Dev Symfony',
  companyLabel: 'Acme (Paris 11e)',
  ...over,
});

describe('toSheetRow', () => {
  it('remplit les 15 colonnes dans l’ordre du Sheet', () => {
    const r = toSheetRow(app());
    expect(r).toHaveLength(15);
    expect(r[0]).toBe('24/11/2026');
    expect(r[1]).toBe('27/11/2026');
    expect(r[2]).toBe('Welcome to the Jungle');
    expect(r[3]).toBe('Développeur Back-End PHP Symfony');
    expect(r[4]).toBe('CDI');
    expect(r[5]).toBe('Acme (Paris 11e)');
    expect(r.slice(6, 11)).toEqual(['', '', '', '', '']);
    expect(r[11]).toBe(makeOffer().url);
    expect(r[12]).toBe('Dev Symfony');
    expect(r[13]).toBe('Envoyée');
    expect(r[14]).toBe('45-55 k€');
  });
  it('à faire manuellement : pas de date d’envoi', () => {
    expect(toSheetRow(app({ status: 'À faire manuellement', sentAt: null }))[1]).toBe('');
  });
  it('salaire estimé', () => {
    expect(toSheetRow(app({}, { salaryText: null, salaryEstimate: 52000 }))[14]).toBe('Non indiqué (estimé ~52 k€)');
    expect(toSheetRow(app({}, { salaryText: 'Selon profil', salaryEstimate: 52400 }))[14]).toBe('Non indiqué (estimé ~52 k€)');
  });
  it('date de parution inconnue', () => {
    expect(toSheetRow(app({}, { postedAt: null }))[0]).toBe('');
  });
});

describe('toTsv', () => {
  it('neutralise tabulations et sauts de ligne', () => {
    const tsv = toTsv(toSheetRow(app({}, { title: 'Dev\tback\nend' })));
    expect(tsv.split('\t')).toHaveLength(15);
    expect(tsv).not.toContain('\n');
  });
});

describe('verifyRow', () => {
  const row = (cells: string[]) => Object.fromEntries(SHEET_COLUMNS.map((c, i) => [c, cells[i] ?? ''])) as SheetRow;
  const url = 'https://www.welcometothejungle.com/fr/companies/acme/jobs/dev-back';
  it('ok si la ligne est présente et alignée', () => {
    expect(verifyRow([row(toSheetRow(app()))], url).ok).toBe(true);
  });
  it('absente', () => {
    const v = verifyRow([], url);
    expect(v.ok).toBe(false);
    expect(v.problem).toBeTruthy();
  });
  it('décalée', () => {
    const shifted = ['', ...toSheetRow(app())].slice(0, 15);
    const v = verifyRow([row(shifted)], url);
    expect(v.ok).toBe(false);
    expect(v.problem).toMatch(/décal/);
  });
});

describe('nextEmptyRow', () => {
  it('ligne suivant la dernière ligne non vide (en-tête = ligne 1)', async () => {
    const { nextEmptyRow } = await import('../src/sheet-row.js');
    const { readFileSync } = await import('node:fs');
    expect(nextEmptyRow(readFileSync('tests/fixtures/sheet.csv', 'utf8'))).toBe(6);
    expect(nextEmptyRow('a,b\n')).toBe(2);
    expect(nextEmptyRow('a,b\n1,2\n,\n3,4\n,\n')).toBe(5);
  });
});
