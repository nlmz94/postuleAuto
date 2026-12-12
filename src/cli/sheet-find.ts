// Usage :
//   npx tsx src/cli/sheet-find.ts [--json]        candidatures (numéro de ligne, société, poste, URL, statut) + colonne Statut
//   npx tsx src/cli/sheet-find.ts --snapshot <f>  enregistre l'export CSV actuel du Sheet dans <f>
//   npx tsx src/cli/sheet-find.ts --diff <f>      cellules modifiées depuis le snapshot <f> (une par ligne : N12 « avant » → « après »)
import { readFileSync, writeFileSync } from 'node:fs';
import { loadConfig, sheetCsvUrl } from '../config.js';
import { fetchSheetCsv } from '../dedup.js';
import { columnLetter, diffCells, listApplications } from '../sheet-row.js';

try {
  const cfg = loadConfig();
  const csv = await fetchSheetCsv(sheetCsvUrl(cfg));
  const arg = (name: string) => {
    const i = process.argv.indexOf(name);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  const snap = arg('--snapshot');
  const diff = arg('--diff');
  if (snap) {
    writeFileSync(snap, csv);
    console.log(`snapshot → ${snap}`);
  } else if (diff) {
    const changes = diffCells(readFileSync(diff, 'utf8'), csv);
    for (const c of changes) console.log(`${c.cell} « ${c.before} » → « ${c.after} »`);
    console.log(`${changes.length} cellule(s) modifiée(s)`);
  } else {
    const apps = listApplications(csv, cfg);
    const statusColumn = columnLetter(cfg, 'status');
    // colonne facultative : null si le Sheet n'a pas de colonne Motif de refus
    const reasonColumn = cfg.sheet.columns.some((c) => c.value === 'rejectReason') ? columnLetter(cfg, 'rejectReason') : null;
    if (process.argv.includes('--json')) {
      console.log(JSON.stringify({ statusColumn, reasonColumn, applications: apps }, null, 2));
    } else {
      for (const a of apps) console.log(`${String(a.row).padStart(3)}  ${a.company.padEnd(24)} ${a.title.slice(0, 40).padEnd(40)} ${a.status}`);
      console.log(`Colonne Statut : ${statusColumn}${reasonColumn ? ` ; colonne Motif de refus : ${reasonColumn}` : ''}`);
    }
  }
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
