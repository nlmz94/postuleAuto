// Usage : npx tsx src/cli/sheet-verify.ts <url-de-l-offre>  → code 0 si la ligne est présente et alignée
import { loadConfig, sheetCsvUrl } from '../config.js';
import { fetchSheetCsv, parseSheetCsv } from '../dedup.js';
import { verifyRow } from '../sheet-row.js';

const url = process.argv[2];
if (!url || url === '--help') {
  console.log('Usage : npx tsx src/cli/sheet-verify.ts <url-de-l-offre>');
  process.exit(url ? 0 : 1);
}
const cfg = loadConfig();
const v = verifyRow(parseSheetCsv(await fetchSheetCsv(sheetCsvUrl(cfg)), cfg.sheet.columns), url, cfg);
console.log(v.ok ? 'OK : ligne présente et alignée' : `PROBLÈME : ${v.problem}`);
process.exit(v.ok ? 0 : 1);
