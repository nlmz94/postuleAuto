// Usage : npx tsx src/cli/memoire-init.ts [--logs <dossier>]
// Remplit cache/offres.json depuis les journaux existants (logs/*.jsonl et *-offers.ranked.json). Relançable sans doublon.
import { loadConfig } from '../config.js';
import { seedFromLogs } from '../memory/init.js';

const args = process.argv.slice(2);
const i = args.indexOf('--logs');
const dir = i >= 0 ? args[i + 1] : 'logs';
try {
  const cfg = loadConfig();
  const { offres } = seedFromLogs(dir, { recheckDays: cfg.memoire.recheckDays, titleNoise: cfg.search.titleNoise });
  console.log(`${offres} offre(s) reprises depuis ${dir}/ → cache/offres.json`);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
