// Usage :
//   npx tsx src/cli/reponses.ts find "<question>"     3 réponses connues au plus : score, état (valide | a_reverifier), réponse, source
//   npx tsx src/cli/reponses.ts add --file <reponse.json> | clé=valeur …
//        clés : question answer kind (fait|preference) [condition] from (profil|cv|config|utilisateur) [file] excerpt
//   npx tsx src/cli/reponses.ts used <key>
import { readFileSync } from 'node:fs';
import { parseDataArgs } from '../cli-args.js';
import { addAnswer, findAnswers, markUsed, type ReponseInput } from '../memory/reponses.js';

const [cmd, ...args] = process.argv.slice(2);
const usage = () => {
  console.log('Usage : reponses.ts find "<question>" | add --file <reponse.json> | add clé=valeur … | used <key>');
  process.exit(1);
};

try {
  if (cmd === 'find') {
    const q = args.join(' ').trim();
    if (!q) usage();
    const r = findAnswers(q);
    if (!r.length) console.log('aucune');
    for (const { entry: e, score, state } of r) {
      console.log(`${score}\t${state}\t${e.key}`);
      console.log(`  réponse : ${e.answer}${e.condition ? `  (condition : ${e.condition})` : ''}`);
      console.log(`  source : ${e.source.from}${e.source.file ? ` ${e.source.file}` : ''} — ${e.source.excerpt}`);
    }
  } else if (cmd === 'add') {
    const d = parseDataArgs(args, { readFile: (p) => readFileSync(p, 'utf8'), readStdin: () => readFileSync(0, 'utf8') }) as Record<string, unknown>;
    // Forme plate (clé=valeur) ou objet complet (--file) acceptées.
    const input: ReponseInput = d.source
      ? (d as unknown as ReponseInput)
      : {
          question: String(d.question ?? ''),
          answer: String(d.answer ?? ''),
          kind: d.kind === 'preference' ? 'preference' : 'fait',
          condition: d.condition ? String(d.condition) : null,
          source: {
            from: (d.from as ReponseInput['source']['from']) ?? 'cv',
            file: d.file ? String(d.file) : null,
            excerpt: String(d.excerpt ?? ''),
          },
        };
    const e = addAnswer(input);
    console.log(`ok : ${e.key} → ${e.answer}`);
  } else if (cmd === 'used') {
    if (!args[0]) usage();
    markUsed(args.join(' '));
    console.log('ok');
  } else usage();
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
