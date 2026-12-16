import { simpleParser } from 'mailparser';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { fabriquerReponse } = await import('./envoi');

describe('le mail d’une réponse, tel qu’il part', () => {
  it('vient de contact@ avec le nom du membre, suit la conversation et porte le PDF du devis', async () => {
    const pdf = Buffer.from('%PDF-1.7\n% essai\n');
    const brut = await fabriquerReponse({
      nomExpediteur: 'Julien Exemple · SimTech-VO', adresseAsso: 'contact@exemple.fr', a: 'paul@sdis.exemple.fr',
      objet: 'Re: Devis D-2027-004', texte: 'Bonjour,\n\nVoici le devis.\n', html: '<p>Bonjour,</p><p>Voici le devis.</p>',
      messageId: '<rep@exemple.fr>', inReplyTo: '<q@sdis.exemple.fr>', references: ['<f@exemple.fr>', '<q@sdis.exemple.fr>'],
      pieces: [{ nom: 'Devis-D-2027-004-SDIS-A.pdf', contenu: pdf, type: 'application/pdf' }],
    }, new Date('2027-01-20T10:00:00Z'));
    const m = await simpleParser(brut);
    expect(m.from?.value[0]).toEqual({ name: 'Julien Exemple · SimTech-VO', address: 'contact@exemple.fr' });
    expect(m.replyTo?.value[0]?.address).toBe('contact@exemple.fr');
    expect(m.messageId).toBe('<rep@exemple.fr>');
    expect(m.inReplyTo).toBe('<q@sdis.exemple.fr>');
    expect(m.references).toEqual(['<f@exemple.fr>', '<q@sdis.exemple.fr>']);
    expect(m.subject).toBe('Re: Devis D-2027-004');
    expect(m.text).toContain('Voici le devis.');
    expect(m.attachments).toHaveLength(1);
    expect(m.attachments[0]).toMatchObject({ filename: 'Devis-D-2027-004-SDIS-A.pdf', contentType: 'application/pdf' });
    expect(Buffer.compare(m.attachments[0]!.content, pdf)).toBe(0);
  });
});

describe('nouveau mail', () => {
  it('cache la copie cachée aux destinataires, la garde dans les envoyés', async () => {
    const { fabriquerNouveau } = await import('./envoi');
    const { part, garde } = await fabriquerNouveau({
      nomExpediteur: 'Paul Exemple · SimTech-VO', adresse: 'contact@exemple.fr', a: ['a@exemple.fr'], cc: ['b@exemple.fr'], cci: ['secret@exemple.fr'],
      objet: 'Formation', texte: 'Bonjour', html: '<p>Bonjour</p>', messageId: '<id1@exemple.fr>',
    }, new Date('2026-12-16T10:00:00Z'));
    const p = part.toString(), g = garde.toString();
    expect(p).toMatch(/^To: a@exemple\.fr/m);
    expect(p).toMatch(/^Cc: b@exemple\.fr/m);
    expect(p).not.toContain('secret@exemple.fr');
    expect(g).toMatch(/^Bcc: secret@exemple\.fr/m);
    expect(p).toMatch(/^Message-ID: <id1@exemple\.fr>/m);
    expect(g).toMatch(/^Message-ID: <id1@exemple\.fr>/m);
  });
});
