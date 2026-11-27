import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { enabledSites, loadConfig, searchUrl, type Config } from '../src/config.js';
import { buildSeenIndex, isSeen, normalizeTitle } from '../src/dedup.js';
import { contractAccepted, evaluate } from '../src/filter.js';
import { score } from '../src/score.js';
import { formatDate, toSheetRow } from '../src/sheet-row.js';
import { makeOffer } from './helpers.js';

/** Config publique + surcharge YAML, comme le ferait perso/config.yaml d'une autre personne. */
const withOverride = (yaml: string): Config => {
  const f = join(mkdtempSync(join(tmpdir(), 'param-')), 'config.yaml');
  writeFileSync(f, yaml);
  return loadConfig('config', ['tests/fixtures/perso-test.yaml', f]);
};
const base = loadConfig('config', 'tests/fixtures/perso-test.yaml');
const today = new Date('2026-11-27T12:00:00');

describe('contrat', () => {
  it('règles par défaut : CDI, permanent, durée indéterminée ; pas de CDD ni freelance', () => {
    for (const c of ['CDI', 'Permanent contract', 'Contrat à durée indéterminée']) expect(contractAccepted(c, base.contract)).toBe(true);
    for (const c of ['CDD 12 mois', 'Freelance', 'CDI ou CDD', 'Temps plein']) expect(contractAccepted(c, base.contract)).toBe(false);
  });
  it('une autre personne peut chercher du freelance', () => {
    const cfg = withOverride("contract:\n  label: Freelance\n  accept: ['freelance', 'independant']\n  reject: ['\\bcdd\\b']\n");
    expect(evaluate(makeOffer({ contract: 'Mission freelance' }), cfg, buildSeenIndex([])).status).not.toBe('exclu');
    expect(evaluate(makeOffer({ contract: 'CDI' }), cfg, buildSeenIndex([]))).toEqual({ status: 'exclu', reason: 'contrat' });
  });
  it('motif invalide refusé au chargement', () =>
    expect(() => withOverride("contract:\n  accept: ['(']\n")).toThrow(/contract\.accept\.0: expression régulière invalide/));
});

describe('seuils', () => {
  it('salaire minimum et trajet maximum surchargés', () => {
    const cfg = withOverride('salary:\n  min: 35000\n  target: 40000\ncommute:\n  max: 70\n  verifyFrom: 60\n  verifyTo: 80\n');
    const o = makeOffer({ salaryText: '33-38 k€', commuteMin: 55 });
    expect(evaluate(o, base, buildSeenIndex([]))).toEqual({ status: 'exclu', reason: 'salaire_min' });
    expect(evaluate(o, cfg, buildSeenIndex([])).status).not.toBe('exclu');
  });
});

describe('sites', () => {
  it('sites de la config, désactivation par enabled: false', () => {
    expect(enabledSites(base).map(([k]) => k)).toEqual(['linkedin', 'hellowork', 'wttj', 'welovedevs', 'visiometiers']);
    const cfg = withOverride('sites:\n  linkedin:\n    enabled: false\n');
    expect(enabledSites(cfg).map(([k]) => k)).not.toContain('linkedin');
    expect(cfg.sites.linkedin.home).toBe(base.sites.linkedin.home); // le reste est conservé
  });
  it('ajout d’un site', () => {
    const cfg = withOverride('sites:\n  indeed:\n    name: Indeed\n    cap: 10\n    home: https://fr.indeed.com/\n    search: "https://fr.indeed.com/jobs?q={keywords}&l={region}"\n    label: Indeed\n');
    const [, indeed] = enabledSites(cfg).find(([k]) => k === 'indeed')!;
    expect(indeed.secondary).toBe(false);
    expect(searchUrl(indeed, 'dev back-end', 'Lyon')).toBe('https://fr.indeed.com/jobs?q=dev%20back-end&l=Lyon');
  });
  it('site sans URL de recherche', () => expect(searchUrl(base.sites.wttj, 'x', 'y')).toBeNull());
  it('site incomplet refusé', () =>
    expect(() => withOverride('sites:\n  monster:\n    name: Monster\n')).toThrow(/sites\.monster\.cap/));
});

describe('Sheet', () => {
  const app = { offer: makeOffer({ postedAt: '2026-11-24' }), sentAt: '2026-11-27T14:03:00', status: 'Sent', shortTitle: 'Dev', companyLabel: 'Acme' };
  const cfg = withOverride(`sheet:
  dateFormat: YYYY-MM-DD
  statuses: { sent: Sent, manual: To do }
  columns:
    - { header: Link, value: url }
    - { header: Company, value: company }
    - { header: Notes }
    - { header: Sent on, value: sentAt }
`);
  it('colonnes, format de date et statuts propres à chacun', () =>
    expect(toSheetRow(app, cfg)).toEqual([makeOffer().url, 'Acme', '', '2026-11-27']));
  it('statut hors config refusé', () => expect(() => toSheetRow({ ...app, status: 'Envoyée' }, cfg)).toThrow(/sheet\.statuses/));
  it('colonne url obligatoire', () =>
    expect(() => withOverride('sheet:\n  columns:\n    - { header: A, value: title }\n')).toThrow(/value: url/));
  it('formats de date', () => {
    expect(formatDate('2026-03-09', 'DD/MM/YYYY')).toBe('09/03/2026');
    expect(formatDate('2026-03-09', 'MM/DD/YYYY')).toBe('03/09/2026');
  });
});

describe('dédoublonnage', () => {
  it('mots de lieu ignorés selon search.titleNoise', () => {
    expect(normalizeTitle('Dev back-end Lyon', ['lyon'])).toBe(normalizeTitle('Dev back-end'));
    expect(normalizeTitle('Dev back-end Lyon')).not.toBe(normalizeTitle('Dev back-end'));
    const seen = buildSeenIndex([{ cells: [], values: { company: 'Acme', title: 'Dev back-end Île-de-France' } }], base.search.titleNoise);
    expect(isSeen(makeOffer({ url: 'https://x/1', title: 'Dev back-end' }), seen)).toBe(true);
  });
});

describe('barème', () => {
  it('motifs de poste et de stack propres à un autre métier', () => {
    const cfg = withOverride(`scoring:
  poste:
    default: 0
    rules: [{ pattern: 'data engineer', points: 30 }]
  stack:
    max: 25
    rules:
      - { group: langage, pattern: 'python', points: 15 }
      - { group: outils, pattern: 'airflow|spark', points: 10 }
`);
    const o = makeOffer({ title: 'Data Engineer', description: 'Python, Spark et Airflow' });
    const s = score(o, cfg, today);
    expect(s.poste).toBe(30);
    expect(s.stack).toBe(25);
    expect(score(o, base, today).poste).toBe(base.scoring.poste.default);
  });
  it('pénalité de présence réglable', () => {
    const o = makeOffer({ onsiteDays: 5, salaryText: '45-50 k€', commuteMin: 25 });
    expect(score(o, withOverride('presence:\n  pointsPerDay: 0\n'), today).presence).toBe(0);
    expect(score(o, base, today).presence).toBeLessThan(0);
  });
});
