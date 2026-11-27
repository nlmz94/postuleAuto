// Usage : npx tsx src/cli/pause.ts action|between  → attend un temps aléatoire (pacing, config/recherche.yaml)
import { loadConfig } from '../config.js';

const kind = process.argv[2];
if (kind !== 'action' && kind !== 'between') {
  console.log('Usage : pause.ts action|between');
  process.exit(kind === '--help' ? 0 : 1);
}
const { pacing } = loadConfig();
const [lo, hi] = kind === 'action' ? pacing.actionMs : pacing.betweenApplicationsS.map((s) => s * 1000);
const ms = Math.round(lo + Math.random() * (hi - lo));
await new Promise((r) => setTimeout(r, ms));
console.log(`pause ${(ms / 1000).toFixed(1)} s`);
