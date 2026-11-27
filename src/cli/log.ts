// Usage : npx tsx src/cli/log.ts <runId> <type> [données]
//   données : '<json>'  |  clé=valeur …  |  --file <fichier.json>  |  -  (JSON sur l'entrée standard)
// Sous PowerShell 5.1, préférer clé=valeur ou --file : les guillemets du JSON y sont retirés.
import { readFileSync } from 'node:fs';
import { parseDataArgs } from '../cli-args.js';
import { appendEvent } from '../runlog.js';

const [runId, type, ...rest] = process.argv.slice(2);
if (!runId || !type || runId === '--help') {
  console.log("Usage : log.ts <runId> <type> ['<json>' | clé=valeur … | --file <fichier.json> | -]");
  process.exit(runId === '--help' ? 0 : 1);
}
try {
  const data = parseDataArgs(rest, {
    readFile: (p) => readFileSync(p, 'utf8'),
    readStdin: () => readFileSync(0, 'utf8'),
  });
  appendEvent(runId, type, data);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
