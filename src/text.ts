/** Minuscules, sans accents, apostrophes typographiques normalisées : forme sur laquelle s'appliquent les motifs de config. */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’`]/g, "'");

const cache = new Map<string, RegExp>();
/** Motif de config compilé une seule fois. */
export function re(pattern: string): RegExp {
  let r = cache.get(pattern);
  if (!r) cache.set(pattern, (r = new RegExp(pattern)));
  return r;
}
