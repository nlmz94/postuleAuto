import { readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Dossier des données personnelles ; surchargé par POSTULE_PERSO (tests). */
export const persoDir = () => process.env.POSTULE_PERSO ?? 'perso';
export const cvDataPath = (lang: 'fr' | 'en') => join(persoDir(), `cv-data.${lang}.json`);
export const photoPath = () => join(persoDir(), 'photo.png');
export const profilPath = () => join(persoDir(), 'profil.yaml');

/** Tous les PDF de <perso>/cv, quels que soient leurs noms. */
export function listSourcePdfs(dir = join(persoDir(), 'cv')): string[] {
  return readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith('.pdf'))
    .sort()
    .map((f) => join(dir, f));
}
