import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  parseSheetCsv,
  canonicalUrl,
  normalizeCompany,
  normalizeTitle,
  buildSeenIndex,
  isSeen,

} from '../src/dedup.js';
import { loadConfig } from '../src/config.js';
import { makeOffer } from './helpers.js';

const cfg = loadConfig('config', 'tests/fixtures/perso-test.yaml');
const rows = parseSheetCsv(readFileSync('tests/fixtures/sheet.csv', 'utf8'), cfg.sheet.columns);
const idx = buildSeenIndex(rows, cfg.search.titleNoise);

describe('parseSheetCsv', () => {
  it('a 16 colonnes', () => {
    expect(cfg.sheet.columns).toHaveLength(16);
  });
  it('ignore les lignes vides', () => {
    expect(rows).toHaveLength(4);
  });
  it('garde les colonnes alignées malgré virgules et sauts de ligne entre guillemets', () => {
    const tricky = rows[3];
    expect(tricky.values.title).toBe('Lead dev, back-end\n(H/F)');
    expect(tricky.values.url).toBe('https://www.welcometothejungle.com/fr/companies/quanta/jobs/lead-dev?q=1');
    expect(tricky.values.status).toBe('À faire manuellement');
    expect(tricky.values.salary).toBe('"Selon profil"');
  });
});

describe('canonicalUrl', () => {
  it('ramène les URL LinkedIn à l’identifiant de l’offre', () => {
    expect(canonicalUrl('https://www.linkedin.com/jobs/view/4494112052/?trk=abc')).toBe('linkedin:4494112052');
    expect(canonicalUrl('https://www.linkedin.com/jobs/search/?currentJobId=4494112052&keywords=x')).toBe(
      'linkedin:4494112052',
    );
  });
  it('distingue les offres WeLoveDevs par leur jobId, quel que soit le chemin', () => {
    const id = 'welovedevs:developpeur-php-acme';
    expect(canonicalUrl('https://welovedevs.com/app/jobs?jobId=developpeur-php-acme')).toBe(id);
    expect(canonicalUrl('https://www.welovedevs.com/fr/app/jobs?query=php&jobId=developpeur-php-acme')).toBe(id);
    expect(canonicalUrl('https://welovedevs.com/app/jobs?jobId=lead-dev-globex')).not.toBe(id);
  });
  it('retire query, fragment, casse et / final ailleurs', () => {
    expect(canonicalUrl('https://WWW.HelloWork.com/fr-fr/emplois/123.html/?utm=x#top')).toBe(
      'https://www.hellowork.com/fr-fr/emplois/123.html',
    );
  });
});

describe('normalisation', () => {
  it('société', () => {
    expect(normalizeCompany('Nimbus (Paris 2e)')).toBe(normalizeCompany('NIMBUS'));
    expect(normalizeCompany('Groupe KELVIN (ESN, Bois-Colombes)')).toBe(normalizeCompany('Groupe Kelvin'));
    expect(normalizeCompany('Quanta SAS')).toBe(normalizeCompany('Quanta'));
  });
  it('intitulé', () => {
    expect(normalizeTitle('Senior Software Engineer Fullstack - 75-90k')).toBe(
      normalizeTitle('Senior Software Engineer Fullstack (H/F)'),
    );
    expect(normalizeTitle('Développeur Back-End F/H')).toBe(normalizeTitle('developpeur back end'));
  });
});

describe('isSeen', () => {
  it('reconnaît une offre déjà notée sur un autre site (société + intitulé)', () => {
    const o = makeOffer({
      url: 'https://www.welcometothejungle.com/fr/companies/nimbus/jobs/senior',
      company: 'Nimbus',
      title: 'Senior Software Engineer Fullstack',
    });
    expect(isSeen(o, idx)).toBe(true);
  });
  it('ne confond pas deux postes de la même société', () => {
    expect(isSeen(makeOffer({ url: 'https://x.io/1', company: 'Nimbus', title: 'Backend Engineer' }), idx)).toBe(false);
  });
  it('reconnaît une URL LinkedIn différente pour la même offre', () => {
    const o = makeOffer({
      url: 'https://www.linkedin.com/jobs/search/?currentJobId=4494112052',
      company: 'Autre',
      title: 'Autre',
    });
    expect(isSeen(o, idx)).toBe(true);
  });
  it('compte aussi les lignes « À faire manuellement »', () => {
    const o = makeOffer({ url: 'https://www.welcometothejungle.com/fr/companies/quanta/jobs/lead-dev' });
    expect(isSeen(o, idx)).toBe(true);
  });
});

describe('même offre sur deux sites (cas réels)', () => {
  it('Edflex : intitulés WTTJ et HelloWork identiques une fois normalisés', () =>
    expect(normalizeTitle('Développeur·se Backend senior – PHP/Symfony – API & Integrations')).toBe(
      normalizeTitle('Développeur·se Backend Senior - PHP - Symfony - Api & Integrations H/F'),
    ));
});
