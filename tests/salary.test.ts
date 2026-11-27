import { describe, it, expect } from 'vitest';
import { parseSalary, salaryForMinimum, salaryForException, salaryForScore } from '../src/salary.js';
import { loadConfig } from '../src/config.js';
import { makeOffer } from './helpers.js';

const cfg = loadConfig('config', 'tests/fixtures/perso-test.yaml');

describe('parseSalary', () => {
  it.each([
    ['45-55 k€', 45000, 55000],
    ['45 000 € - 55 000 €', 45000, 55000],
    ['€62K–€80K', 62000, 80000],
    ['50K', 50000, 50000],
    ['3 500 € / mois', 42000, 42000],
    ['62-80 k€', 62000, 80000],
    ['Entre 45000 et 55000 € par an', 45000, 55000],
    ['45-55 k€ + 2 jours de télétravail', 45000, 55000],
  ])('%s', (text, min, max) => {
    expect(parseSalary(text)).toEqual({ min, max });
  });

  it.each([['Selon profil'], [null], [''], ['500 € / jour'], ['TJM 450€'], ['Non indiqué']])(
    'renvoie null pour %s',
    (text) => {
      expect(parseSalary(text)).toBeNull();
    },
  );
});

describe('salaire effectif', () => {
  it('minimum : borne haute si affiché', () => {
    expect(salaryForMinimum(makeOffer({ salaryText: '40-48 k€' }))).toBe(48000);
  });
  it('minimum : estimation sinon', () => {
    expect(salaryForMinimum(makeOffer({ salaryText: null, salaryEstimate: 52000 }))).toBe(52000);
  });
  it('minimum : null sans aucune donnée', () => {
    expect(salaryForMinimum(makeOffer({ salaryText: null, salaryEstimate: null }))).toBeNull();
  });
  it('exception : milieu si affiché', () => {
    expect(salaryForException(makeOffer({ salaryText: '55-65 k€' }), cfg)).toBe(60000);
  });
  it('exception : estimation moins la marge sinon', () => {
    expect(salaryForException(makeOffer({ salaryText: null, salaryEstimate: 66000 }), cfg)).toBe(61000);
  });
  it('score : milieu si affiché, estimation décotée sinon', () => {
    expect(salaryForScore(makeOffer({ salaryText: '50-60 k€' }))).toBe(55000);
    expect(salaryForScore(makeOffer({ salaryText: null, salaryEstimate: 50000 }))).toBe(45000);
  });
});
