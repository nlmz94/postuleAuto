import { describe, it, expect } from 'vitest';
import { toSheetRow, toTsv, verifyRow, type Application } from '../src/sheet-row.js';
import { toSheetRowObject } from '../src/dedup.js';
import { loadConfig } from '../src/config.js';

const cfg = loadConfig('config', 'tests/fixtures/perso-test.yaml');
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
  it('remplit les 16 colonnes dans l’ordre du Sheet', () => {
    const r = toSheetRow(app(), cfg);
    expect(r).toHaveLength(16);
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
    expect(r[15]).toBe(''); // motif de refus : rempli plus tard par /mails
  });
  it('à faire manuellement : pas de date d’envoi', () => {
    expect(toSheetRow(app({ status: 'À faire manuellement', sentAt: null }), cfg)[1]).toBe('');
  });
  it('salaire non affiché : jamais d’estimation dans le Sheet', () => {
    expect(toSheetRow(app({}, { salaryText: null, salaryEstimate: 52000 }), cfg)[14]).toBe('Non indiqué');
    expect(toSheetRow(app({}, { salaryText: 'Selon profil', salaryEstimate: 52400 }), cfg)[14]).toBe('Non indiqué');
  });
  it('date de parution inconnue', () => {
    expect(toSheetRow(app({}, { postedAt: null }), cfg)[0]).toBe('');
  });
});

describe('toTsv', () => {
  it('neutralise tabulations et sauts de ligne', () => {
    const tsv = toTsv(toSheetRow(app({}, { title: 'Dev\tback\nend' }), cfg));
    expect(tsv.split('\t')).toHaveLength(16);
    expect(tsv).not.toContain('\n');
  });
});

describe('verifyRow', () => {
  const row = (cells: string[]) => toSheetRowObject(cells, cfg.sheet.columns);
  const url = 'https://www.welcometothejungle.com/fr/companies/acme/jobs/dev-back';
  it('ok si la ligne est présente et alignée', () => {
    expect(verifyRow([row(toSheetRow(app(), cfg))], url, cfg).ok).toBe(true);
  });
  it('absente', () => {
    const v = verifyRow([], url, cfg);
    expect(v.ok).toBe(false);
    expect(v.problem).toBeTruthy();
  });
  it('décalée', () => {
    const shifted = ['', ...toSheetRow(app(), cfg)].slice(0, 15);
    const v = verifyRow([row(shifted)], url, cfg);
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
