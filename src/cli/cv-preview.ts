// Usage : npx tsx src/cli/cv-preview.ts [fr|en]  → un PDF par variante dans candidatures/_apercu/
import { join } from 'node:path';
import { loadCvData, variantCv } from '../cv/data.js';
import { renderPdf } from '../cv/pdf.js';
import { renderCvHtml } from '../cv/template.js';

const lang = (process.argv[2] ?? 'fr') as 'fr' | 'en';
const data = loadCvData(lang);
for (const key of Object.keys(data.variants)) {
  const out = join('candidatures', '_apercu', `${key}.${lang}.pdf`);
  await renderPdf(renderCvHtml(variantCv(data, key)), out);
  console.log(`→ ${out}`);
}
