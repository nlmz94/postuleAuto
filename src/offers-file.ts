import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { canonicalUrl } from './dedup.js';
import { OfferSchema, parseOffers } from './offer-schema.js';
import type { Offer } from './types.js';

const DESCRIPTION_MAX = 1500;

/** Offres d'un fichier, validées ; fichier absent → liste vide. */
export function readOffers(file: string): Offer[] {
  if (!existsSync(file)) return [];
  return parseOffers(JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')));
}

export function writeOffers(file: string, offers: Offer[]): void {
  writeFileSync(file, JSON.stringify(offers, null, 2) + '\n');
}

function validate(raw: unknown, label: string): Offer {
  const r = OfferSchema.safeParse(raw);
  if (!r.success) {
    throw new Error(r.error.issues.map((i) => `${label}.${i.path.join('.')} : ${i.message}`).join('\n'));
  }
  const o = r.data as Offer;
  if (o.description.length > DESCRIPTION_MAX) o.description = o.description.slice(0, DESCRIPTION_MAX);
  return o;
}

/**
 * Ajoute une ou plusieurs offres ; une offre dont l'URL (canonique) existe déjà est remplacée.
 * Renvoie le nombre d'ajouts et de remplacements.
 */
export function upsertOffers(existing: Offer[], incoming: unknown): { offers: Offer[]; added: number; replaced: number } {
  const list = Array.isArray(incoming) ? incoming : [incoming];
  const offers = [...existing];
  let added = 0;
  let replaced = 0;
  list.forEach((raw, i) => {
    const o = validate(raw, `offre[${i}]`);
    const at = offers.findIndex((x) => canonicalUrl(x.url) === canonicalUrl(o.url));
    if (at >= 0) {
      offers[at] = o;
      replaced++;
    } else {
      offers.push(o);
      added++;
    }
  });
  return { offers, added, replaced };
}

/** Modifie les champs d'une offre repérée par son URL ; l'offre modifiée doit rester valide. */
export function patchOffer(offers: Offer[], url: string, patch: Record<string, unknown>): Offer[] {
  const at = offers.findIndex((x) => canonicalUrl(x.url) === canonicalUrl(url));
  if (at < 0) throw new Error(`Aucune offre pour l'URL ${url}`);
  const unknown = Object.keys(patch).filter((k) => !(k in OfferSchema.shape));
  if (unknown.length) throw new Error(`Champ(s) inconnu(s) : ${unknown.join(', ')}`);
  const next = [...offers];
  next[at] = validate({ ...offers[at], ...patch }, 'offre');
  return next;
}
