import { describe, it, expect } from 'vitest';
import { coerceValue, parseDataArgs, parsePairs } from '../src/cli-args.js';

const src = (files: Record<string, string> = {}, stdin = '') => ({
  readFile: (p: string) => {
    if (!(p in files)) throw new Error(`absent : ${p}`);
    return files[p];
  },
  readStdin: () => stdin,
});

describe('coerceValue', () => {
  it.each([
    ['40', 40],
    ['-3.5', -3.5],
    ['true', true],
    ['false', false],
    ['null', null],
    ['"007"', '007'],
    ['maps', 'maps'],
    ['https://x.fr/a?b=1', 'https://x.fr/a?b=1'],
  ])('%s', (raw, expected) => expect(coerceValue(raw)).toEqual(expected));
});

describe('parsePairs', () => {
  it('garde les « = » de la valeur (URL avec paramètres)', () =>
    expect(parsePairs(['url=https://x.fr/?a=1&b=2', 'n=3'])).toEqual({ url: 'https://x.fr/?a=1&b=2', n: 3 }));
  it('refuse un argument sans clé', () => expect(() => parsePairs(['oups'])).toThrow(/clé=valeur/));
});

describe('parseDataArgs', () => {
  it('rien → null', () => expect(parseDataArgs([], src())).toBeNull());
  it('JSON en un argument', () => expect(parseDataArgs(['{"mode":"test"}'], src())).toEqual({ mode: 'test' }));
  it('paires clé=valeur', () =>
    expect(parseDataArgs(['statut=A faire manuellement', 'traitees=3'], src())).toEqual({
      statut: 'A faire manuellement',
      traitees: 3,
    }));
  it('--file, BOM compris', () =>
    expect(parseDataArgs(['--file', 'e.json'], src({ 'e.json': '﻿{"a":[1,2]}' }))).toEqual({ a: [1, 2] }));
  it('- lit l’entrée standard', () => expect(parseDataArgs(['-'], src({}, '{"b":true}'))).toEqual({ b: true }));
  it('explique le JSON privé de ses guillemets par PowerShell', () =>
    expect(() => parseDataArgs(['{mode:test}'], src())).toThrow(/PowerShell 5\.1/));
  it('une paire seule n’est pas prise pour du JSON', () =>
    expect(parseDataArgs(['url=https://a.fr'], src())).toEqual({ url: 'https://a.fr' }));
});
