import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from 'playwright';

// A4 à 96 dpi
const A4_WIDTH_PX = 794;
const A4_HEIGHT_PX = 1123;

/** Rend le HTML en PDF A4 (fonds imprimés) avec Chromium. */
export async function renderPdf(html: string, outPath: string): Promise<void> {
  mkdirSync(dirname(outPath), { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setViewportSize({ width: A4_WIDTH_PX, height: A4_HEIGHT_PX });
    await page.setContent(html, { waitUntil: 'load' });
    // Si le contenu dépasse une page A4, on réduit l'ensemble pour qu'il tienne sur une seule.
    await page.evaluate((maxH) => {
      const h = document.documentElement.scrollHeight;
      if (h > maxH) document.body.style.zoom = String(Math.floor((maxH / h) * 1000) / 1000);
    }, A4_HEIGHT_PX - 2);
    await page.pdf({ path: outPath, format: 'A4', printBackground: true, preferCSSPageSize: true });
  } finally {
    await browser.close();
  }
}
