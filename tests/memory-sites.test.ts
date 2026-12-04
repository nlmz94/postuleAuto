import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { checkSiteFile, parseFrontMatter, whichSite } from '../src/memory/sites.js';

let dir: string;
const fiche = (id: string, hosts: string[], body = 'Étapes…') =>
  `---\nid: ${id}\nhosts: [${hosts.join(', ')}]\nverifie: 2026-12-04\n---\n${body}\n`;
beforeEach(() => {
  dir = join(mkdtempSync(join(tmpdir(), 'sites-')), 'sites');
  mkdirSync(dir);
  writeFileSync(join(dir, 'nicoka.md'), fiche('nicoka', ['nicoka.com']));
});

describe('fiches par site', () => {
  it('en-tête lu', () =>
    expect(parseFrontMatter(fiche('taleez', ['taleez.com']))).toEqual({ id: 'taleez', hosts: ['taleez.com'], verifie: '2026-12-04' }));

  it('sous-domaine → fiche du domaine', () =>
    expect(whichSite('https://warren-walter.nicoka.com/public/jobs/1/apply', dir)).toBe(join(dir, 'nicoka.md')));

  it('domaine qui se termine pareil sans être un sous-domaine → aucune', () =>
    expect(whichSite('https://evilnicoka.com/x', dir)).toBeNull());

  it('dossier absent → aucune', () => expect(whichSite('https://taleez.com/x', join(dir, 'absent'))).toBeNull());

  it('fiche de plus de 40 lignes signalée', () => {
    const p = join(dir, 'long.md');
    writeFileSync(p, fiche('long', ['long.example'], Array.from({ length: 40 }, (_, i) => `ligne ${i}`).join('\n')));
    expect(checkSiteFile(p).join(' ')).toMatch(/40 lignes/);
  });

  it('fiche sans en-tête signalée', () => {
    const p = join(dir, 'nue.md');
    writeFileSync(p, 'pas d’en-tête');
    expect(checkSiteFile(p).length).toBeGreaterThan(0);
  });

  it('fiche correcte → aucune erreur', () => expect(checkSiteFile(join(dir, 'nicoka.md'))).toEqual([]));
});
