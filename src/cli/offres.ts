// Usage :
//   npx tsx src/cli/offres.ts check <liste.txt>        une URL ou « société|intitulé » par ligne → réf<TAB>statut<TAB>motif
//   npx tsx src/cli/offres.ts add clé=valeur … | --file <offre.json>
//        clés : url company title site verdict (envoyee|manuel|exclue|nulle) [motif] [postedAt]
//   npx tsx src/cli/offres.ts alias <url> <autre url>
import { readFileSync } from 'node:fs';
import { parseDataArgs } from '../cli-args.js';
import { loadConfig } from '../config.js';
import { addAlias, checkOffer, recordOffer, VERDICTS, type RecordInput } from '../memory/offres.js';

const [cmd, ...args] = process.argv.slice(2);
const usage = () => {
  console.log('Usage : offres.ts check <liste.txt> | add clé=valeur … | --file <offre.json> | alias <url> <autre url>');
  process.exit(1);
};

try {
  if (cmd === 'check') {
    if (!args[0]) usage();
    const noise = loadConfig().search.titleNoise;
    const refs = readFileSync(args[0], 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const r of refs) {
      const { status, motif } = checkOffer(r, { titleNoise: noise });
      console.log(`${r}\t${status}\t${motif ?? ''}`);
    }
  } else if (cmd === 'add') {
    const d = parseDataArgs(args, { readFile: (p) => readFileSync(p, 'utf8'), readStdin: () => readFileSync(0, 'utf8') }) as Partial<RecordInput>;
    if (!d.url || !d.verdict || !(VERDICTS as readonly string[]).includes(d.verdict))
      throw new Error(`url et verdict (${VERDICTS.join('|')}) sont obligatoires`);
    const cfg = loadConfig();
    const e = recordOffer(
      { url: d.url, company: d.company ?? '', title: d.title ?? '', site: d.site ?? '', verdict: d.verdict, motif: d.motif ?? null, postedAt: d.postedAt ?? null },
      { recheckDays: cfg.memoire.recheckDays, titleNoise: cfg.search.titleNoise },
    );
    console.log(`ok : ${e.verdict}${e.motif ? ` (${e.motif})` : ''}${e.recheckAfter ? `, revue le ${e.recheckAfter}` : ''}`);
  } else if (cmd === 'alias') {
    if (!args[0] || !args[1]) usage();
    addAlias(args[0], args[1]);
    console.log('ok');
  } else usage();
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
