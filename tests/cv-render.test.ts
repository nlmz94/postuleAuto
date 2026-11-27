import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { listSourcePdfs } from '../src/cv/paths.js';
import { loadCvData, variantCv, pickVariant } from '../src/cv/data.js';
import { renderCvHtml } from '../src/cv/template.js';
import { renderPdf } from '../src/cv/pdf.js';

beforeAll(() => {
  process.env.POSTULE_PERSO = 'tests/fixtures';
});

describe('listSourcePdfs', () => {
  it('liste tous les PDF, quels que soient noms et casse', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cv-'));
    for (const f of ['a.pdf', 'b.PDF', 'c.txt']) writeFileSync(join(dir, f), '');
    expect(listSourcePdfs(dir)).toHaveLength(2);
  });
});

describe('pickVariant', () => {
  const data = () => loadCvData('fr');
  it('choisit la variante dont les mots-clés correspondent le plus', () => {
    expect(pickVariant(data(), 'Lead dev', '')).toBe('lead');
    expect(pickVariant(data(), 'Développeur Symfony', 'API PHP')).toBe('backend');
  });
  it('première variante si rien ne correspond', () => {
    expect(pickVariant(data(), 'Data Engineer', 'Spark')).toBe('backend');
  });
});

describe('renderCvHtml', () => {
  it('affiche titre, compétences dans l’ordre et gras', () => {
    const html = renderCvHtml(variantCv(loadCvData('fr'), 'backend'));
    expect(html).toContain("Développeur back-end PHP · 5 ans d'expérience");
    const pos = ['Back-end', 'Données', 'Lead', 'Notions'].map((l) => html.indexOf(`>${l}<`));
    expect(pos.every((p) => p > 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    expect(html).toContain('<strong>back-end PHP</strong>');
  });
  it('typographie des deux-points selon la langue', () => {
    expect(renderCvHtml(variantCv(loadCvData('fr'), 'backend'))).toContain('Langues :</strong>');
    expect(renderCvHtml(variantCv(loadCvData('en'), 'backend'))).toContain('Languages:</strong>');
  });
  it('échappe le HTML du contenu', () => {
    const cv = variantCv(loadCvData('fr'), 'backend');
    cv.summary = '<script>x</script>';
    expect(renderCvHtml(cv)).not.toContain('<script>x');
  });
});

describe('renderPdf', () => {
  it('produit un PDF d’une page', async () => {
    const out = join(mkdtempSync(join(tmpdir(), 'pdf-')), 'cv.pdf');
    await renderPdf(renderCvHtml(variantCv(loadCvData('fr'), 'lead')), out);
    const pdf = readFileSync(out).toString('latin1');
    expect(pdf.startsWith('%PDF')).toBe(true);
    expect(pdf.match(/\/Type\s*\/Page(?!s)/g)).toHaveLength(1);
  }, 60_000);

  it('reste sur une page même avec un contenu trop long', async () => {
    const cv = variantCv(loadCvData('fr'), 'lead');
    cv.experience[0].groups[0].bullets = Array.from({ length: 40 }, (_, i) => `Réalisation numéro ${i} décrite sur une ligne.`);
    const out = join(mkdtempSync(join(tmpdir(), 'pdf-')), 'long.pdf');
    await renderPdf(renderCvHtml(cv), out);
    expect(readFileSync(out).toString('latin1').match(/\/Type\s*\/Page(?!s)/g)).toHaveLength(1);
  }, 60_000);
});
