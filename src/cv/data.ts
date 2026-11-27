import { readFileSync } from 'node:fs';
import { cvDataPath } from './paths.js';

export interface CvGroup {
  heading: string;
  dates: string;
  bullets: string[]; // **gras** autorisé
}
export interface CvExperience {
  company: string;
  role: string;
  dates: string;
  context: string;
  intro?: string;
  groups: CvGroup[];
}
export interface CvData {
  lang: 'fr' | 'en';
  name: string;
  title: string;
  contact: string;
  summary: string; // **gras** autorisé
  skills: { label: string; value: string; notion?: boolean }[];
  experience: CvExperience[];
  education: { title: string; school?: string; dates: string }[];
  languages: string;
}
export interface CvVariant {
  source: string;
  title: string;
  summary: string;
  keywords: string[];
}
export interface CvDataFile {
  base: CvData;
  variants: Record<string, CvVariant>;
}

export function loadCvData(lang: 'fr' | 'en'): CvDataFile {
  return JSON.parse(readFileSync(cvDataPath(lang), 'utf8'));
}

/** Copie indépendante du CV de base avec le titre et l'accroche de la variante. */
export function variantCv(data: CvDataFile, key: string): CvData {
  const v = data.variants[key];
  if (!v) throw new Error(`Variante inconnue : ${key} (disponibles : ${Object.keys(data.variants).join(', ')})`);
  return { ...structuredClone(data.base), title: v.title, summary: v.summary };
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Variante dont les mots-clés apparaissent le plus (titre compté double) ; la première en cas d'égalité. */
export function pickVariant(data: CvDataFile, offerTitle: string, description: string): string {
  const title = fold(offerTitle);
  const desc = fold(description);
  let best = Object.keys(data.variants)[0];
  let bestScore = 0;
  for (const [key, v] of Object.entries(data.variants)) {
    const s = v.keywords.reduce(
      (acc, k) => acc + (title.includes(fold(k)) ? 2 : 0) + (desc.includes(fold(k)) ? 1 : 0),
      0,
    );
    if (s > bestScore) {
      best = key;
      bestScore = s;
    }
  }
  return best;
}
