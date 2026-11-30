import { existsSync, readFileSync } from 'node:fs';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { parse } from 'yaml';
import { z } from 'zod';

/** Mail non lu, réduit à ce qu'il faut pour le rapprocher d'une candidature et le classer. */
export interface MailItem {
  uid: number;
  date: string; // ISO
  fromName: string;
  fromAddress: string;
  fromDomain: string;
  subject: string;
  text: string; // ≤ 4000 caractères
}

const MAX_TEXT = 4000;

const MailConfigSchema = z.object({
  imap: z.object({
    host: z.string(),
    port: z.coerce.number().int().positive(),
    security: z.enum(['starttls', 'tls', 'none']).default('starttls'),
    user: z.string(),
    password: z.string(),
  }),
});
export type MailConfig = z.infer<typeof MailConfigSchema>['imap'];

/** Identifiants IMAP de Proton Mail Bridge (mode adresses séparées), lus dans perso/mail.yaml. */
export function loadMailConfig(path = 'perso/mail.yaml'): MailConfig {
  if (!existsSync(path)) throw new Error(`Fichier ${path} introuvable : créer perso/mail.yaml (voir README, section /mails)`);
  let raw: unknown;
  try {
    raw = parse(readFileSync(path, 'utf8'));
  } catch (e) {
    // l'erreur du parseur cite un extrait du fichier : ne jamais l'afficher (mot de passe)
    const line = (e as { linePos?: { line: number }[] }).linePos?.[0]?.line;
    throw new Error(`${path} : YAML invalide${line ? ` (ligne ${line})` : ''}`);
  }
  const res = MailConfigSchema.safeParse(raw);
  if (!res.success) throw new Error(`${path} invalide : ${res.error.issues.map((i) => i.path.join('.')).join(', ')}`);
  const cfg = res.data.imap;
  if (!cfg.password || cfg.password === 'A_COMPLETER') throw new Error(`${path} : mot de passe Bridge non renseigné (imap.password)`);
  return cfg;
}

/** Décode un mail brut (MIME) : en-têtes utiles et texte (HTML converti si pas de partie texte). */
export async function toMailItem(raw: Buffer, uid: number): Promise<MailItem> {
  const m = await simpleParser(raw);
  const from = m.from?.value[0];
  const address = (from?.address ?? '').toLowerCase();
  const body = m.text?.trim() ? m.text : htmlToText(typeof m.html === 'string' ? m.html : '');
  return {
    uid,
    date: (m.date ?? new Date(0)).toISOString(),
    fromName: from?.name ?? '',
    fromAddress: address,
    fromDomain: address.split('@')[1] ?? '',
    subject: m.subject ?? '',
    text: body.replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim().slice(0, MAX_TEXT),
  };
}

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function client(cfg: MailConfig): ImapFlow {
  return new ImapFlow({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.security === 'tls',
    doSTARTTLS: cfg.security === 'starttls' ? true : cfg.security === 'none' ? false : undefined,
    tls: { rejectUnauthorized: false }, // certificat local auto-signé de Bridge
    auth: { user: cfg.user, pass: cfg.password },
    logger: false,
  });
}

async function withInbox<T>(cfg: MailConfig, readOnly: boolean, fn: (c: ImapFlow) => Promise<T>): Promise<T> {
  const c = client(cfg);
  c.on('error', () => {}); // les erreurs de connexion sont remontées par connect()
  try {
    await c.connect();
  } catch (e) {
    if ((e as { authenticationFailed?: boolean }).authenticationFailed) {
      throw new Error('Connexion IMAP refusée : identifiants Bridge incorrects (imap.user / imap.password dans perso/mail.yaml)');
    }
    const code = (e as { code?: string }).code ?? (e as Error).message;
    throw new Error(`Connexion IMAP impossible : Proton Mail Bridge est-il lancé ? (${String(code).replaceAll(cfg.password, '***')})`);
  }
  try {
    // lecture : EXAMINE (lecture seule, aucun drapeau modifiable) ; seen : SELECT
    const lock = await c.getMailboxLock('INBOX', { readOnly });
    try {
      return await fn(c);
    } finally {
      lock.release();
    }
  } finally {
    await c.logout().catch(() => {});
  }
}

/** Mails non lus de INBOX, sans les marquer comme lus, du plus ancien au plus récent. */
export async function fetchUnseen(cfg: MailConfig): Promise<MailItem[]> {
  return withInbox(cfg, true, async (c) => {
    const uids = (await c.search({ seen: false }, { uid: true })) || [];
    if (!uids.length) return [];
    const raws: { uid: number; source: Buffer }[] = [];
    for await (const msg of c.fetch(uids, { uid: true, source: true }, { uid: true })) {
      if (msg.source) raws.push({ uid: msg.uid, source: msg.source });
    }
    const items = await Promise.all(raws.map((r) => toMailItem(r.source, r.uid)));
    return items.sort((a, b) => a.date.localeCompare(b.date));
  });
}

/** Pose le drapeau \Seen sur ces UID (seule modification faite dans la boîte). */
export async function markSeen(cfg: MailConfig, uids: number[]): Promise<void> {
  if (!uids.length) return;
  await withInbox(cfg, false, (c) => c.messageFlagsAdd(uids, ['\\Seen'], { uid: true }).then(() => undefined));
}
