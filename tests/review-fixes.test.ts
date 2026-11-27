import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseSalary } from '../src/salary.js';
import { evaluate } from '../src/filter.js';
import { score } from '../src/score.js';
import { loadConfig } from '../src/config.js';
import { buildSeenIndex, canonicalUrl, normalizeCompany, normalizeTitle, isSeen, addUrls } from '../src/dedup.js';
import { appendEvent, loadSentUrls } from '../src/runlog.js';
import { loadCvData } from '../src/cv/data.js';
import { checkOverride, type CvOverride } from '../src/cv/tailor.js';
import { makeOffer } from './helpers.js';

const cfg = loadConfig('config', 'tests/fixtures/perso-test.yaml');
const seen = buildSeenIndex([]);

describe('salaire : mois de bonus et périodes', () => {
  it.each([
    ['45-55 k€ + 13e mois', 45000, 55000],
    ['45 000 € - 55 000 € brut annuel, 13ème mois', 45000, 55000],
    ['50 k€ + prime de 2 mois', 50000, 50000],
    ['45-55 k€, période d’essai 3 mois', 45000, 55000],
    ['3 500 € brut mensuel', 42000, 42000],
    ['3 500 € par mois', 42000, 42000],
  ])('%s', (t, min, max) => expect(parseSalary(t)).toEqual({ min, max }));
});

describe('contrat', () => {
  it.each(['CDI - Temps plein', 'Permanent contract', 'cdi'])('%s accepté', (c) =>
    expect(evaluate(makeOffer({ contract: c }), cfg, seen).status).toBe('eligible'));
  it.each(['CDD', 'Freelance', 'Alternance', 'Temps plein', 'CDD ou CDI'])('%s refusé', (c) =>
    expect(evaluate(makeOffer({ contract: c }), cfg, seen)).toEqual({ status: 'exclu', reason: 'contrat' }));
});

describe('doublons entre sites', () => {
  it.each([
    ['Groupe Acme', 'Acme'],
    ['Acme France', 'ACME'],
    ['Acme Technologies', 'Acme'],
    ['S.A.S. Acme', 'Acme'],
  ])('société %s = %s', (a, b) => expect(normalizeCompany(a)).toBe(normalizeCompany(b)));
  it.each([
    ['Développeur Back-End PHP - CDI', 'Développeur Back-End PHP'],
    ['Développeur Back-End PHP – Hybride', 'Développeur Back-End PHP'],
    ['Développeur Back-End PHP H/F/X', 'Développeur Back-End PHP'],
    ['Développeur·se Back-End PHP', 'Développeur Back-End PHP'],
    ['Back-End PHP Développeur', 'Développeur Back-End PHP'],
  ])('intitulé %s = %s', (a, b) => expect(normalizeTitle(a)).toBe(normalizeTitle(b)));
});

describe('LinkedIn', () => {
  it('identifiant en fin de slug', () => {
    expect(canonicalUrl('https://www.linkedin.com/jobs/view/developpeur-php-8-h-f-at-acme-4012345678/')).toBe(
      'linkedin:4012345678',
    );
  });
});

describe('score du poste', () => {
  it.each(['Développeur PHP Symfony', 'Développeur Symfony confirmé'])('%s = back-end', (t) =>
    expect(score(makeOffer({ title: t }), cfg, new Date('2026-11-27')).poste).toBe(30));
  it('full stack PHP reste full stack', () =>
    expect(score(makeOffer({ title: 'Développeur Full Stack PHP' }), cfg, new Date('2026-11-27')).poste).toBe(18));
});

describe('filet anti-doublon via le journal', () => {
  it('une candidature journalisée « envoyee » compte comme vue', () => {
    const dir = mkdtempSync(join(tmpdir(), 'logs-'));
    appendEvent('r1', 'envoyee', { url: 'https://www.linkedin.com/jobs/view/4012345678/' }, dir);
    appendEvent('r1', 'exclue', { url: 'https://x/2' }, dir);
    const idx = buildSeenIndex([]);
    addUrls(idx, loadSentUrls(dir));
    expect(isSeen(makeOffer({ url: 'https://www.linkedin.com/jobs/search/?currentJobId=4012345678' }), idx)).toBe(true);
    expect(isSeen(makeOffer({ url: 'https://x/2' }), idx)).toBe(false);
  });
  it('dossier de journal absent → aucune URL', () => {
    expect(loadSentUrls(join(tmpdir(), 'nexiste-pas-' + Date.now()))).toEqual([]);
  });
});

describe('garde-fou de l’accroche', () => {
  beforeAll(() => {
    process.env.POSTULE_PERSO = 'tests/fixtures';
  });
  const base: CvOverride = { lang: 'fr', variant: 'backend', offerTitle: 'x', offerDescription: '' };
  const p = (summary: string) => checkOverride({ ...base, summary }, loadCvData('fr')).join(' ');
  it('années inventées', () => expect(p('Développeur PHP, 8 ans en production.')).toMatch(/8 ans/));
  it('taille d’équipe inventée', () => expect(p('Encadrement de 10 développeurs.')).toMatch(/10 d[eé]veloppeurs/));
  it('diplôme inventé', () => expect(p('Diplôme d’ingénieur, développeur PHP.')).toMatch(/ing[eé]nieur/i));
  it('notion présentée comme expertise', () => expect(p('Expert Go et PHP.')).toMatch(/Go/));
  it('notion présentée comme notion : OK', () => expect(p('Développeur PHP, notions de Go.')).toBe(''));
  it('chiffres présents dans les sources : OK', () => expect(p('Développeur PHP, 5 ans en production.')).toBe(''));
});
