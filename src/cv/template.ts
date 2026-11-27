import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { CvData } from './data.js';
import { photoPath } from './paths.js';

const require = createRequire(import.meta.url);

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Échappe puis rend **gras**. */
const rich = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

function fontFaces(): string {
  const face = (weight: number) => {
    const file = require.resolve(`@fontsource/lato/files/lato-latin-${weight}-normal.woff2`);
    const b64 = readFileSync(file).toString('base64');
    return `@font-face{font-family:'Lato';font-weight:${weight};src:url(data:font/woff2;base64,${b64}) format('woff2');}`;
  };
  return face(400) + face(700);
}

function photo(): string {
  const p = photoPath();
  if (!existsSync(p)) return '';
  return `<img class="photo" src="data:image/png;base64,${readFileSync(p).toString('base64')}" alt="">`;
}

const LABELS = {
  fr: { skills: 'Compétences', exp: 'Expérience professionnelle', edu: 'Formation & langues', langs: 'Langues' },
  en: { skills: 'Skills', exp: 'Professional experience', edu: 'Education & languages', langs: 'Languages' },
};

export function renderCvHtml(cv: CvData): string {
  const L = LABELS[cv.lang];
  const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8');

  const skills = cv.skills
    .map(
      (s) =>
        `<tr${s.notion ? ' class="notion"' : ''}><td class="label">${esc(s.label)}</td><td>${rich(s.value)}</td></tr>`,
    )
    .join('');

  const jobs = cv.experience
    .map((j) => {
      const groups = j.groups
        .map(
          (g) =>
            `<div class="group-head"><span>${esc(g.heading)}</span><span class="dates">${esc(g.dates)}</span></div>` +
            `<ul>${g.bullets.map((b) => `<li>${rich(b)}</li>`).join('')}</ul>`,
        )
        .join('');
      return (
        `<div class="job"><div class="job-head"><span class="who">${esc(j.company)} · ${esc(j.role)}</span>` +
        `<span class="dates">${esc(j.dates)}</span></div><div class="context">${esc(j.context)}</div>` +
        (j.intro ? `<div class="intro">${rich(j.intro)}</div>` : '') +
        groups +
        '</div>'
      );
    })
    .join('');

  const edu = cv.education
    .map(
      (e) =>
        `<div class="edu"><span><strong>${esc(e.title)}</strong>` +
        (e.school ? ` <span class="school">· ${esc(e.school)}</span>` : '') +
        `</span><span class="dates">${esc(e.dates)}</span></div>`,
    )
    .join('');

  return `<!doctype html>
<html lang="${cv.lang}"><head><meta charset="utf-8"><title>${esc(cv.name)}</title>
<style>${fontFaces()}${css}</style></head>
<body><div class="page">
<header><div><h1>${esc(cv.name)}</h1><div class="title">${esc(cv.title)}</div><div class="contact">${esc(cv.contact)}</div></div>${photo()}</header>
<p class="summary">${rich(cv.summary)}</p>
<h2>${L.skills}</h2><table class="skills">${skills}</table>
<h2>${L.exp}</h2>${jobs}
<h2>${L.edu}</h2>${edu}
<div class="langs"><strong>${L.langs}${cv.lang === 'fr' ? ' :' : ':'}</strong> ${esc(cv.languages)}</div>
</div></body></html>`;
}
