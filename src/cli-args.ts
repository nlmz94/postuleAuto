/** Valeur d'une paire clé=valeur : nombre, booléen, null, sinon texte. */
export function coerceValue(raw: string): unknown {
  const v = raw.trim();
  if (v === 'null') return null;
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (/^["'].*["']$/.test(v)) return v.slice(1, -1);
  return raw;
}

/** « a=1 b=texte libre » → { a: 1, b: 'texte libre' } ; lève une erreur si un argument n'a pas de « = ». */
export function parsePairs(args: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const a of args) {
    const i = a.indexOf('=');
    if (i <= 0) throw new Error(`Argument attendu au format clé=valeur : « ${a} »`);
    out[a.slice(0, i)] = coerceValue(a.slice(i + 1));
  }
  return out;
}

/** JSON.parse avec un message explicite quand PowerShell 5.1 a retiré les guillemets ({mode:test}). */
export function parseJsonArg(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    const stripped = /^\s*[{[]/.test(text) && !text.includes('"');
    const hint = stripped
      ? ' Les guillemets ont été retirés (PowerShell 5.1) : passe des paires clé=valeur, --file <fichier.json>, ou lance la commande depuis Bash.'
      : '';
    throw new Error(`JSON invalide : ${(e as Error).message}.${hint}`);
  }
}

export interface DataSources {
  readFile: (path: string) => string;
  readStdin: () => string;
}

/**
 * Données d'un événement, sous l'une de ces formes :
 * (rien) → null · '<json>' · --file <chemin> · - (entrée standard) · clé=valeur …
 */
export function parseDataArgs(args: string[], src: DataSources): unknown {
  if (args.length === 0) return null;
  if (args[0] === '--file') {
    if (!args[1]) throw new Error('--file attend un chemin');
    return parseJsonArg(src.readFile(args[1]).replace(/^﻿/, ''));
  }
  if (args.length === 1 && args[0] === '-') return parseJsonArg(src.readStdin().replace(/^﻿/, ''));
  if (args.length === 1 && /^\s*[{["]|^\s*(null|true|false|-?\d)/.test(args[0]) && !/^\w+=/.test(args[0])) {
    return parseJsonArg(args[0]);
  }
  return parsePairs(args);
}
