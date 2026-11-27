// Usage : npx tsx src/cli/sheet-row.ts <application.json>  → affiche la ligne en TSV, à coller dans la colonne A
import { readFileSync } from 'node:fs';
import { toSheetRow, toTsv } from '../sheet-row.js';

const file = process.argv[2];
if (!file || file === '--help') {
  console.log('Usage : npx tsx src/cli/sheet-row.ts <application.json>');
  process.exit(file ? 0 : 1);
}
process.stdout.write(toTsv(toSheetRow(JSON.parse(readFileSync(file, 'utf8')))) + '\n');
