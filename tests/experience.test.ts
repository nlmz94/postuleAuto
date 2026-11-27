import { describe, it, expect } from 'vitest';
import { parseExperienceMin } from '../src/experience.js';

describe('parseExperienceMin', () => {
  it.each([
    ['Solide expérience (10+ ans) en développement logiciel', 10],
    ['Exp. 3 ans min.', 3],
    ['Expérience : > 4 ans', 4],
    ["Vous justifiez d'au moins 3 ans d'expérience professionnelle (hors alternance)", 3],
    ["Expérience de 3 à 5 ans sur un poste similaire", 3],
    ['You have 8+ years of experience in backend development', 8],
    ['At least 7 years of professional experience', 7],
    ['Minimum 6 ans d’expérience en PHP', 6],
    ["5 ans d'expérience minimum", 5],
    ['Senior (7 ans et +)', 7],
  ])('%s → %i', (text, n) => expect(parseExperienceMin(text)).toBe(n));

  it.each([
    'Fondée il y a 20 ans, notre société compte 300 collaborateurs.',
    'Créée en 2005, 350+ collaborateurs.',
    'Une belle expérience vous attend dans une équipe de 7 développeurs.',
    '',
  ])('rien d’explicite : %s', (text) => expect(parseExperienceMin(text)).toBeNull());

  it('ignore une phrase sans rapport avant la bonne', () =>
    expect(parseExperienceMin("Depuis 30 ans nous innovons.\nExpérience : 2 ans minimum.")).toBe(2));
  it('null / undefined', () => {
    expect(parseExperienceMin(null)).toBeNull();
    expect(parseExperienceMin(undefined)).toBeNull();
  });
});
