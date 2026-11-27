// Usage : npx tsx src/cli/sheet-row.ts <application.json> [--out ligne.tsv]
//   Affiche la ligne à coller (TSV) et la ligne du Sheet où la coller.
//   Avec --out, écrit aussi la TSV dans un fichier UTF-8 (pour la copier dans le presse-papiers).
import { readFileSync, writeFileSync } from 'node:fs';
import { loadConfig, sheetCsvUrl } from '../config.js';
import { fetchSheetCsv } from '../dedup.js';
import { nextEmptyRow, toSheetRow, toTsv } from '../sheet-row.js';

const [file, flag, out] = process.argv.slice(2);
if (!file || file === '--help') {
  console.log('Usage : npx tsx src/cli/sheet-row.ts <application.json> [--out ligne.tsv]');
  process.exit(file ? 0 : 1);
}
const cfg = loadConfig();
const tsv = toTsv(toSheetRow(JSON.parse(readFileSync(file, 'utf8')), cfg));
if (flag === '--out' && out) writeFileSync(out, tsv, 'utf8');
console.log(`Ligne cible : A${nextEmptyRow(await fetchSheetCsv(sheetCsvUrl(cfg)))}`);
console.log(tsv);
