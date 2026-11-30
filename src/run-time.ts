/** Échéance d'un lancement (ISO) : `start` + `maxMinutes`. */
export function deadlineFrom(start: Date, maxMinutes: number): string {
  return new Date(start.getTime() + maxMinutes * 60_000).toISOString();
}

/** Minutes entières restantes avant l'échéance (≤ 0 : temps écoulé). */
export function minutesLeft(deadline: string, now: Date = new Date()): number {
  const t = Date.parse(deadline);
  if (Number.isNaN(t)) throw new Error(`échéance invalide : ${deadline}`);
  return Math.floor((t - now.getTime()) / 60_000);
}
