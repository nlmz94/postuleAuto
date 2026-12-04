// Usage : npx tsx src/cli/log.ts <runId> <type> [données]
//   données : '<json>'  |  clé=valeur …  |  --file <fichier.json>  |  -  (JSON sur l'entrée standard)
// Sous PowerShell 5.1, préférer clé=valeur ou --file : les guillemets du JSON y sont retirés.
import { readFileSync } from 'node:fs';
import { parseDataArgs } from '../cli-args.js';
import { appendEvent } from '../runlog.js';
import { existsSync } from 'node:fs';
import { loadConfig } from '../config.js';
import { rememberLogged } from '../memory/offres.js';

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
  // Mémoire locale : une candidature envoyée ou mise de côté n'est plus jamais reproposée.
  // Un échec ici n'annule pas l'événement déjà journalisé : simple avertissement.
  if (type === 'envoyee' || type === 'manuel') {
    let warning: string | null;
    try {
      const offersFile = `logs/${runId}-offers.json`;
      const offers = existsSync(offersFile) ? JSON.parse(readFileSync(offersFile, 'utf8')) : [];
      const cfg = loadConfig();
      warning = rememberLogged(type, data, offers, { recheckDays: cfg.memoire.recheckDays, titleNoise: cfg.search.titleNoise });
    } catch (e) {
      warning = `mémoire non mise à jour : ${(e as Error).message}`;
    }
    if (warning) console.error(`avertissement — ${warning}`);
  }
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
