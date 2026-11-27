import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deepMerge, loadConfig, sheetCsvUrl } from '../src/config.js';

const TEST = 'tests/fixtures/perso-test.yaml';

describe('loadConfig', () => {
  it('lit config/ surchargé par la config personnelle', () => {
    const cfg = loadConfig('config', TEST);
    expect(cfg.salary.min).toBe(45000);
    expect(cfg.onsite.maxCommute).toBe(30);
    expect(cfg.remote.minSalary).toBe(65000);
    expect(cfg.run.target).toBe(20);
  });

  it('refuse une config invalide en nommant le champ fautif', () => {
    expect(() => loadConfig('config', [TEST, 'tests/fixtures/bad-config.yaml'])).toThrow(/Config invalide[\s\S]*salary\.min/);
  });
});

describe('config personnelle (perso/config.yaml)', () => {
  const local = (yaml: string) => {
    const f = join(mkdtempSync(join(tmpdir(), 'cfg-')), 'config.yaml');
    writeFileSync(f, yaml);
    return f;
  };

  it('surcharge seulement les clés données', () => {
    const cfg = loadConfig('config', [TEST, local('search:\n  home: "3 rue Test, Lyon"\nsheet:\n  id: abc\n')]);
    expect(cfg.search.home).toBe('3 rue Test, Lyon');
    expect(cfg.search.keywords.fr.length).toBeGreaterThan(0); // conservé
    expect(cfg.sheet).toMatchObject({ id: 'abc', gid: '0' });
    expect(cfg.sheet.columns).toHaveLength(15); // colonnes de config/
    expect(cfg.salary.min).toBe(45000);
  });

  it('sans config personnelle : liste des valeurs à renseigner', () => {
    const err = () => loadConfig('config', join(tmpdir(), 'absent-xyz.yaml'));
    expect(err).toThrow(/Config incomplète/);
    for (const k of ['search.home', 'search.region', 'salary.min', 'salary.target', 'sheet.id', 'search.keywords']) {
      expect(err).toThrow(k);
    }
  });

  it('config personnelle minimale suffisante, le reste neutre', () => {
    const cfg = loadConfig(
      'config',
      local('search:\n  home: "3 rue Test, Lyon"\n  region: Lyon\n  keywords: { fr: [dev] }\nsalary: { min: 30000, target: 35000 }\nsheet: { id: abc }\n'),
    );
    expect(cfg.scoring.poste.rules).toEqual([]);
    expect(cfg.experience.maxRequired).toBe(99);
    expect(cfg.presence.comfortableDays).toBe(5);
  });

  it('salary.target doit dépasser salary.min', () =>
    expect(() => loadConfig('config', [TEST, local('salary: { min: 50000, target: 50000 }\n')])).toThrow(/salary\.target/));

  it('URL d’export du Sheet', () => {
    const cfg = loadConfig('config', [TEST, local('sheet:\n  id: XYZ\n  gid: "12"\n')]);
    expect(sheetCsvUrl(cfg)).toBe('https://docs.google.com/spreadsheets/d/XYZ/export?format=csv&gid=12');
  });

  it('deepMerge remplace les tableaux en bloc', () =>
    expect(deepMerge({ a: [1, 2], b: { c: 1, d: 2 } }, { a: [3], b: { d: 5 } })).toEqual({ a: [3], b: { c: 1, d: 5 } }));
});
