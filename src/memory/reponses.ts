import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import { isoDay, readJson, writeJsonAtomic } from './json-store.js';

export const DEFAULT_REPONSES_FILE = 'cache/reponses.json';

export const ReponseSchema = z.object({
  question: z.string().min(1),
  key: z.string().min(1),
  answer: z.string(),
  kind: z.enum(['fait', 'preference']),
  /** Préférence conditionnelle : règle en clair, réévaluée pour chaque offre. */
  condition: z.string().nullable(),
  source: z.object({
    from: z.enum(['profil', 'cv', 'config', 'utilisateur']),
    file: z.string().nullable(),
    excerpt: z.string(),
  }),
  sourceHash: z.string().nullable(),
  learnedAt: z.string(),
  lastUsed: z.string(),
  uses: z.number().int().nonnegative(),
});
export type Reponse = z.infer<typeof ReponseSchema>;
export const ReponsesFileSchema = z.array(ReponseSchema);
export type ReponseInput = Omit<Reponse, 'key' | 'sourceHash' | 'learnedAt' | 'lastUsed' | 'uses'>;

type HashOf = (path: string) => string | null;
interface Opts {
  file?: string;
  today?: Date;
  hashOf?: HashOf;
}

const STOP = new Set(
  (
    'le la les l de des du d un une et ou a au aux en dans sur pour par avec que qui quel quelle quels quelles ' +
    'vous votre vos avez etes est sont etre avoir ce cet cette ces y il elle on ne pas se sa son ses ' +
    'the a an of to in on for and or you your do does have has are is be with what which'
  ).split(' '),
);
const SENSITIVE = new RegExp(
  [
    'mot de passe', 'password', 'identifiant de connexion', 'login',
    '\\biban\\b', '\\bbic\\b', '\\brib\\b', 'carte bancaire', 'credit card', 'bank account',
    'num[ée]ro de s[ée]curit[ée] sociale', '\\bnir\\b', '\\bssn\\b', 'social security',
    'passeport', 'passport', "carte d'identit[ée]", 'id card', 'nationalit',
    'date de naissance', 'birth', 'adresse (du )?domicile', 'adresse postale', 'home address', 'postal address',
    't[ée]l[ée]phone', 'phone number',
  ].join('|'),
  'i',
);

export function normalizeQuestion(q: string): string {
  return q
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .join(' ');
}

export function fileHash(path: string): string | null {
  if (!existsSync(path)) return null;
  return 'sha256:' + createHash('sha256').update(readFileSync(path)).digest('hex');
}

/** Seuil bas : le score est affiché, l'agent juge si la question correspond vraiment. */
const MIN_SCORE = 0.3;
const load = (file: string) => readJson(file, ReponsesFileSchema, []);

export function findAnswers(
  question: string,
  opts: Opts = {},
): { entry: Reponse; score: number; state: 'valide' | 'a_reverifier' }[] {
  const hashOf = opts.hashOf ?? fileHash;
  const q = new Set(normalizeQuestion(question).split(' ').filter(Boolean));
  if (!q.size) return [];
  return load(opts.file ?? DEFAULT_REPONSES_FILE)
    .map((entry) => {
      const k = new Set(entry.key.split(' '));
      const common = [...q].filter((w) => k.has(w)).length;
      return { entry, score: common / Math.max(q.size, k.size) };
    })
    .filter((r) => r.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ entry, score }) => {
      const stale =
        entry.source.from !== 'utilisateur' && entry.source.file !== null && hashOf(entry.source.file) !== entry.sourceHash;
      return { entry, score: Math.round(score * 100) / 100, state: stale ? ('a_reverifier' as const) : ('valide' as const) };
    });
}

export function addAnswer(input: ReponseInput, opts: Opts = {}): Reponse {
  if ([input.question ?? '', input.answer ?? '', input.source?.excerpt ?? ''].some((t) => SENSITIVE.test(t)))
    throw new Error('Donnée sensible (identifiant, identité, banque, coordonnées, domicile) : jamais enregistrée dans la mémoire.');
  if (input.source?.from !== 'utilisateur' && !input.source?.file)
    throw new Error('Une réponse déduite doit citer son fichier source (file=…), pour être revérifiée quand il change.');
  const file = opts.file ?? DEFAULT_REPONSES_FILE;
  const today = isoDay(opts.today ?? new Date());
  const key = normalizeQuestion(input.question);
  if (!key) throw new Error(`Question vide après normalisation : « ${input.question} »`);
  const data = load(file);
  const prev = data.find((e) => e.key === key);
  const entry: Reponse = ReponseSchema.parse({
    ...input,
    key,
    sourceHash: input.source.file ? (opts.hashOf ?? fileHash)(input.source.file) : null,
    learnedAt: today,
    lastUsed: today,
    uses: prev ? prev.uses : 1,
  });
  writeJsonAtomic(file, [...data.filter((e) => e.key !== key), entry]);
  return entry;
}

export function markUsed(key: string, opts: Omit<Opts, 'hashOf'> = {}): void {
  const file = opts.file ?? DEFAULT_REPONSES_FILE;
  const data = load(file);
  const e = data.find((x) => x.key === key);
  if (!e) throw new Error(`Réponse inconnue : ${key}`);
  e.uses += 1;
  e.lastUsed = isoDay(opts.today ?? new Date());
  writeJsonAtomic(file, data);
}
