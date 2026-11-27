import { describe, it, expect, beforeAll } from 'vitest';
import { loadCvData } from '../src/cv/data.js';
import { applyOverride, checkOverride, cvFileName, type CvOverride } from '../src/cv/tailor.js';

beforeAll(() => {
  process.env.POSTULE_PERSO = 'tests/fixtures';
});

const base: CvOverride = { lang: 'fr', variant: 'backend', offerTitle: 'Dev back', offerDescription: '' };
const problems = (o: Partial<CvOverride>) => checkOverride({ ...base, ...o }, loadCvData('fr'));

describe('checkOverride', () => {
  it('accepte un titre reformulé justifié par les sources', () => {
    expect(problems({ title: "Développeur back-end senior · Lead · 5 ans d'expérience" })).toEqual([]);
  });
  it('refuse une techno qui n’est qu’une notion dans le titre', () => {
    expect(problems({ title: 'Développeur Java senior · 5 ans' }).join(' ')).toMatch(/Java/);
  });
  it('refuse une notion dans le titre même si elle apparaît aussi dans l’expérience', () => {
    const src = loadCvData('fr');
    src.base.experience[0].groups[0].bullets.push('Extension Keycloak en Java.');
    expect(checkOverride({ ...base, title: 'Développeur Java · 5 ans' }, src).join(' ')).toMatch(/Java/);
  });
  it('refuse une techno absente des sources dans l’accroche', () => {
    expect(problems({ summary: 'Expert **React** et PHP.' }).join(' ')).toMatch(/React/);
  });
  it('accepte une notion dans l’accroche', () => {
    expect(problems({ summary: 'Développeur PHP, notions de Go.' })).toEqual([]);
  });
  it('ne confond pas Java et JavaScript', () => {
    expect(problems({ summary: 'Développeur PHP et JavaScript.' }).join(' ')).not.toMatch(/\bJava\b(?!Script)/);
  });
  it('exige la mention d’années d’expérience dans le titre', () => {
    expect(problems({ title: 'Développeur back-end senior' }).join(' ')).toMatch(/5 ans/);
  });
  it('exige une permutation exacte des compétences', () => {
    expect(problems({ skillsOrder: ['Back-end', 'Données', 'Lead'] }).join(' ')).toMatch(/compétences/);
    expect(problems({ skillsOrder: ['Lead', 'Back-end', 'Données', 'Notions'] })).toEqual([]);
  });
  it('refuse une variante inconnue', () => {
    expect(problems({ variant: 'nope' }).join(' ')).toMatch(/nope/);
  });
  it('anglais : titre fidèle accepté', () => {
    const en = loadCvData('en');
    expect(
      checkOverride({ ...base, lang: 'en', title: 'Senior Back-End Developer · 5 years of experience' }, en),
    ).toEqual([]);
  });
});

describe('applyOverride', () => {
  it('choisit la variante selon l’offre si non précisée', () => {
    const cv = applyOverride({ ...base, variant: undefined, offerTitle: 'Lead dev' }, loadCvData('fr'));
    expect(cv.title).toMatch(/Référent technique/);
  });
  it('applique titre, accroche et ordre des compétences', () => {
    const cv = applyOverride(
      { ...base, title: 'T · 5 ans', summary: 'S', skillsOrder: ['Lead', 'Back-end', 'Données', 'Notions'] },
      loadCvData('fr'),
    );
    expect(cv.title).toBe('T · 5 ans');
    expect(cv.summary).toBe('S');
    expect(cv.skills.map((s) => s.label)).toEqual(['Lead', 'Back-end', 'Données', 'Notions']);
  });
});

describe('cvFileName', () => {
  it('nom de fichier sans accents ni espaces', () => {
    expect(cvFileName('Camille Exemple', "Développeur back-end PHP · 5 ans d'expérience")).toBe(
      'CV_Camille_Exemple_Developpeur_back-end_PHP.pdf',
    );
  });
});
