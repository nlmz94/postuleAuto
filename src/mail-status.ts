import type { Config } from './config.js';

export type StatusKey = 'sent' | 'manual' | 'waiting' | 'received' | 'info' | 'interview' | 'offer' | 'rejected';
export const RESPONSE_KEYS = ['received', 'info', 'interview', 'offer', 'rejected'] as const;

const RANK: Record<StatusKey, number> = { sent: 0, manual: 0, waiting: 0, received: 1, info: 2, interview: 3, offer: 4, rejected: 5 };

/** Clé du statut dont le libellé (sheet.statuses) vaut `label`, sinon null (valeur saisie à la main). */
export function statusKeyOf(label: string, cfg: Config): StatusKey | null {
  const l = label.trim();
  const { waiting, ...single } = cfg.sheet.statuses;
  if (waiting.includes(l)) return 'waiting';
  const hit = (Object.entries(single) as [StatusKey, string][]).find(([, v]) => v === l);
  return hit ? hit[0] : null;
}

/**
 * Le statut `next` peut-il remplacer `currentLabel` ? Progression sans retour arrière ;
 * le refus est final et ne remplace pas une offre ; un statut inconnu n'est jamais écrasé.
 */
export function canAdvance(currentLabel: string, next: StatusKey, cfg: Config): boolean {
  const cur = statusKeyOf(currentLabel, cfg);
  if (cur === null || cur === 'rejected') return false;
  if (next === 'rejected') return cur !== 'offer';
  return RANK[next] > RANK[cur];
}
