import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fetchUnseen, loadMailConfig, toMailItem } from '../src/mail.js';

const F = 'tests/fixtures/mails/';
const read = (f: string) => readFileSync(F + f);

describe('toMailItem', () => {
  it('mail texte : en-têtes et uid', async () => {
    const m = await toMailItem(read('plain.eml'), 7);
    expect(m).toMatchObject({ uid: 7, subject: 'Votre candidature chez Acme', fromName: 'Acme RH', fromAddress: 'rh@acme.com', fromDomain: 'acme.com' });
    expect(m.date).toBe('2026-11-30T09:00:00.000Z');
    expect(m.text).toContain('merci pour votre candidature');
  });
  it('HTML seul : texte extrait, sans balises', async () => {
    const m = await toMailItem(read('htmlOnly.eml'), 1);
    expect(m.text).toContain('Nous ne donnerons pas suite');
    expect(m.text).not.toMatch(/<\w+/);
  });
  it('accents quoted-printable UTF-8', async () => {
    const m = await toMailItem(read('accents-qp.eml'), 1);
    expect(m.subject).toBe('Accusé de réception');
    expect(m.text).toContain('Nous avons bien reçu votre candidature');
  });
  it('accents base64 ISO-8859-1', async () => {
    expect((await toMailItem(read('latin1-b64.eml'), 1)).text).toContain('Nous avons bien reçu votre candidature');
  });
  it('texte tronqué à 4000 caractères', async () => {
    const long = Buffer.from(read('plain.eml').toString().replace('Bonjour', 'x'.repeat(9000)));
    expect((await toMailItem(long, 1)).text.length).toBeLessThanOrEqual(4000);
  });
});

describe('loadMailConfig', () => {
  it('mot de passe non renseigné refusé', () => expect(() => loadMailConfig(F + 'mail-a-completer.yaml')).toThrow(/mot de passe/));
  it('fichier absent : message clair', () => expect(() => loadMailConfig(F + 'absent.yaml')).toThrow(/perso\/mail\.yaml|introuvable/));
});

describe('fetchUnseen', () => {
  it('Bridge injoignable : erreur claire, sans le mot de passe', async () => {
    const err = await fetchUnseen(loadMailConfig(F + 'mail-port-ferme.yaml')).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toMatch(/Bridge/);
    expect((err as Error).message).not.toContain('SECRET-XYZ');
  });
});

describe('loadMailConfig : YAML invalide', () => {
  it("message sans extrait du fichier (pas de mot de passe)", () => {
    let msg = '';
    try { loadMailConfig(F + 'mail-yaml-casse.yaml'); } catch (e) { msg = (e as Error).message; }
    expect(msg).toMatch(/YAML invalide/);
    expect(msg).not.toContain('SECRET-XYZ');
  });
});
