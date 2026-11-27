import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deepMerge, loadConfig, sheetCsvUrl } from '../src/config.js';

describe('loadConfig', () => {
  it('lit les seuils de config.yaml', () => {
    const cfg = loadConfig('config', null);
    expect(cfg.salary.min).toBe(45000);
    expect(cfg.onsite.maxCommute).toBe(30);
    expect(cfg.remote.minSalary).toBe(65000);
    expect(cfg.run.target).toBe(20);
  });

  it('refuse une config invalide en nommant le champ fautif', () => {
    expect(() => loadConfig('tests/fixtures/bad-config.yaml', null)).toThrow(/salary\.min/);
  });
});

describe('config personnelle (perso/config.yaml)', () => {
  const local = (yaml: string) => {
    const f = join(mkdtempSync(join(tmpdir(), 'cfg-')), 'config.yaml');
    writeFileSync(f, yaml);
    return f;
  };

  it('surcharge seulement les clés données', () => {
    const cfg = loadConfig('config', local('search:\n  home: "3 rue Test, Lyon"\nsheet:\n  id: abc\n'));
    expect(cfg.search.home).toBe('3 rue Test, Lyon');
    expect(cfg.search.keywords.fr.length).toBeGreaterThan(0); // conservé depuis config/
    expect(cfg.sheet).toMatchObject({ id: 'abc', gid: '0' });
    expect(cfg.sheet.columns).toHaveLength(15); // colonnes conservées
    expect(cfg.salary.min).toBe(45000);
  });

  it('fichier absent : valeurs publiques, Sheet non renseigné', () => {
    const cfg = loadConfig('config', join(tmpdir(), 'absent-xyz.yaml'));
    expect(cfg.search.home).toBe('A_COMPLETER');
    expect(() => sheetCsvUrl(cfg)).toThrow(/sheet\.id manquant/);
  });

  it('URL d’export du Sheet', () => {
    const cfg = loadConfig('config', local('sheet:\n  id: XYZ\n  gid: "12"\n'));
    expect(sheetCsvUrl(cfg)).toBe('https://docs.google.com/spreadsheets/d/XYZ/export?format=csv&gid=12');
  });

  it('deepMerge remplace les tableaux en bloc', () =>
    expect(deepMerge({ a: [1, 2], b: { c: 1, d: 2 } }, { a: [3], b: { d: 5 } })).toEqual({ a: [3], b: { c: 1, d: 5 } }));
});
