// Usage : npx tsx src/cli/extract-photo.ts [cv.pdf]  → extrait la plus grande image du PDF vers perso/photo.png
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync, crc32 } from 'node:zlib';
import { listSourcePdfs, photoPath } from '../cv/paths.js';

const pdfPath = process.argv[2] ?? listSourcePdfs()[0];
if (!pdfPath) {
  console.error('Aucun PDF dans perso/cv/');
  process.exit(1);
}
const buf = readFileSync(pdfPath);
const text = buf.toString('latin1');

type Img = { w: number; h: number; data: Buffer };
const images: Img[] = [];
for (const m of text.matchAll(/<<([^]*?)>>\s*stream\r?\n/g)) {
  const dict = m[1];
  if (!/\/Subtype\s*\/Image/.test(dict) || !/\/FlateDecode/.test(dict)) continue;
  const w = Number(dict.match(/\/Width (\d+)/)?.[1]);
  const h = Number(dict.match(/\/Height (\d+)/)?.[1]);
  const len = Number(dict.match(/\/Length (\d+)/)?.[1]);
  const start = m.index! + m[0].length;
  try {
    images.push({ w, h, data: inflateSync(buf.subarray(start, start + len)) });
  } catch {
    /* image non décodable : ignorée */
  }
}
const best = images.sort((a, b) => b.w * b.h - a.w * a.h)[0];
if (!best) {
  console.error('Aucune image exploitable trouvée. Déposez votre photo dans perso/photo.png.');
  process.exit(1);
}
const channels = best.data.length / (best.w * best.h);
if (![1, 3, 4].includes(channels)) {
  console.error(`Format d'image inattendu (${channels} composantes). Déposez votre photo dans perso/photo.png.`);
  process.exit(1);
}
const colorType = { 1: 0, 3: 2, 4: 6 }[channels]!;

// Encodage PNG minimal : filtre 0 sur chaque ligne.
const rows = Buffer.alloc((best.w * channels + 1) * best.h);
for (let y = 0; y < best.h; y++) best.data.copy(rows, y * (best.w * channels + 1) + 1, y * best.w * channels, (y + 1) * best.w * channels);
const chunk = (type: string, data: Buffer) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(best.w, 0);
ihdr.writeUInt32BE(best.h, 4);
ihdr[8] = 8;
ihdr[9] = colorType;
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(rows)),
  chunk('IEND', Buffer.alloc(0)),
]);
writeFileSync(photoPath(), png);
console.log(`Photo ${best.w}×${best.h} extraite de ${pdfPath} → ${photoPath()}`);
