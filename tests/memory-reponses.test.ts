import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { addAnswer, findAnswers, markUsed, normalizeQuestion, type ReponseInput } from '../src/memory/reponses.js';

let file: string;
beforeEach(() => {
  file = join(mkdtempSync(join(tmpdir(), 'reponses-')), 'reponses.json');
});
const hashA = () => 'sha256:aaa';
const hashB = () => 'sha256:bbb';
const fact: ReponseInput = {
  question: "Combien d'années d'expérience avez-vous dans le secteur Services financiers ?",
  answer: '0',
  kind: 'fait',
  condition: null,
  source: { from: 'cv', file: 'perso/cv-data.fr.json', excerpt: 'aucune expérience en finance' },
};

describe('mémoire des réponses', () => {
  it('fichier absent → aucune réponse', () => expect(findAnswers('Diplôme ?', { file })).toEqual([]));

  it('normalisation : accents, casse, ponctuation et mots vides retirés', () =>
    expect(normalizeQuestion("Avez-vous le niveau d'études requis : Master ?")).toBe('niveau etudes requis master'));

  it('question reformulée retrouvée, état valide', () => {
    addAnswer(fact, { file, hashOf: hashA });
    const r = findAnswers('Années d’expérience secteur services financiers', { file, hashOf: hashA });
    expect(r).toHaveLength(1);
    expect(r[0].entry.answer).toBe('0');
    expect(r[0].score).toBeGreaterThanOrEqual(0.5);
    expect(r[0].state).toBe('valide');
  });

  it('reformulation courte retrouvée (« Depuis quand faites-vous du Symfony ? »)', () => {
    addAnswer({ ...fact, question: 'Depuis combien de temps utilisez-vous Symfony ?', answer: 'nov. 2021' }, { file, hashOf: hashA });
    expect(findAnswers('Depuis quand faites-vous du Symfony ?', { file, hashOf: hashA })[0]?.entry.answer).toBe('nov. 2021');
  });

  it('question sans rapport → aucune réponse', () => {
    addAnswer(fact, { file, hashOf: hashA });
    expect(findAnswers('Avez-vous le permis B ?', { file, hashOf: hashA })).toEqual([]);
  });

  it('source modifiée depuis l’apprentissage → a_reverifier', () => {
    addAnswer(fact, { file, hashOf: hashA });
    expect(findAnswers(fact.question, { file, hashOf: hashB })[0].state).toBe('a_reverifier');
  });

  it('réponse donnée par l’utilisateur : jamais a_reverifier', () => {
    addAnswer({ ...fact, source: { from: 'utilisateur', file: null, excerpt: 'réponse dans le chat' } }, { file, hashOf: hashA });
    expect(findAnswers(fact.question, { file, hashOf: hashB })[0].state).toBe('valide');
  });

  it('donnée sensible refusée', () =>
    expect(() => addAnswer({ ...fact, question: 'Votre mot de passe ?' }, { file, hashOf: hashA })).toThrow());

  it('même question deux fois → une seule entrée, réponse remplacée', () => {
    addAnswer(fact, { file, hashOf: hashA });
    addAnswer({ ...fact, answer: '1' }, { file, hashOf: hashA });
    const r = findAnswers(fact.question, { file, hashOf: hashA });
    expect(r).toHaveLength(1);
    expect(r[0].entry.answer).toBe('1');
  });

  it('markUsed incrémente uses et met à jour lastUsed', () => {
    const e = addAnswer(fact, { file, hashOf: hashA, today: new Date('2026-12-01T12:00:00') });
    markUsed(e.key, { file, today: new Date('2026-12-04T12:00:00') });
    const r = findAnswers(fact.question, { file, hashOf: hashA })[0].entry;
    expect(r.uses).toBe(2);
    expect(r.lastUsed).toBe('2026-12-04');
  });
});

describe('garde-fous (revue finale)', () => {
  const add = (over: Partial<typeof fact>) => () => addAnswer({ ...fact, ...over }, { file, hashOf: hashA });
  it.each(['Passport number', 'Date de naissance', 'Votre adresse postale', 'Numéro de téléphone', 'Votre RIB', 'Nationalité'])(
    'refusé : %s',
    (q) => expect(add({ question: q })).toThrow(),
  );
  it('accepté : travail à domicile', () => expect(add({ question: 'Êtes-vous disposé à travailler à domicile ?' })).not.toThrow());
  it('refusé : donnée sensible dans l’extrait', () =>
    expect(add({ source: { from: 'cv', file: 'x', excerpt: 'adresse du domicile : 1 rue X' } })).toThrow());
  it('source fichier obligatoire hors utilisateur', () =>
    expect(add({ source: { from: 'profil', file: null, excerpt: 'x' } })).toThrow(/fichier source/));
});
