// Usage : npx tsx src/cli/cv-build.ts <override.json> <dossier-de-sortie>
// Vérifie l'override (garde-fou anti-invention), puis écrit le PDF et cv.json dans le dossier.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadCvData, pickVariant } from '../cv/data.js';
import { renderPdf } from '../cv/pdf.js';
import { applyOverride, checkOverride, cvFileName, type CvOverride } from '../cv/tailor.js';
import { renderCvHtml } from '../cv/template.js';

const [file, outDir] = process.argv.slice(2);
if (!file || !outDir) {
  console.log('Usage : npx tsx src/cli/cv-build.ts <override.json> <dossier-de-sortie>');
  process.exit(file === '--help' ? 0 : 1);
}

const override: CvOverride = JSON.parse(readFileSync(file, 'utf8'));
const source = loadCvData(override.lang);
const problems = checkOverride(override, source);
if (problems.length > 0) {
  console.error('CV refusé par le garde-fou :\n- ' + problems.join('\n- '));
  process.exit(1);
}

const variant = override.variant ?? pickVariant(source, override.offerTitle, override.offerDescription);
const cv = applyOverride({ ...override, variant }, source);
mkdirSync(outDir, { recursive: true });
const pdf = join(outDir, cvFileName(cv.name, cv.title));
await renderPdf(renderCvHtml(cv), pdf);
writeFileSync(join(outDir, 'cv.json'), JSON.stringify({ variant, override, cv }, null, 2));
console.log(`Variante : ${variant}\n→ ${pdf}`);
