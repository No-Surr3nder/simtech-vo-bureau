import { simpleParser } from 'mailparser';
import { describe, expect, it } from 'vitest';
import { analyserMail, couper, sansCitation, texteSur, type MailDecode } from './analyse';

const CTX = { uid: 7, uidValidite: 42, adresseAsso: 'contact@exemple.fr', maintenant: new Date('2027-01-20T12:00:00Z') };
const decoder = async (eml: string) => (await simpleParser(eml.replace(/\n/g, '\r\n'))) as unknown as MailDecode;

const REPONSE = `Message-ID: <r2@sdis.exemple.fr>
In-Reply-To: <d1@exemple.fr>
References: <d1@exemple.fr> <r1@sdis.exemple.fr>
From: "Paul Exemple" <Paul.Exemple@sdis.exemple.fr>
To: contact@exemple.fr
Cc: chef@sdis.exemple.fr
Subject: Re: Devis D-2027-004 · SimTech-VO
Date: Tue, 19 Jan 2027 09:30:00 +0100
MIME-Version: 1.0
Content-Type: multipart/mixed; boundary="xx"

--xx
Content-Type: text/plain; charset=utf-8
Content-Transfer-Encoding: 8bit

Bonjour,

Le devis nous va. Vous trouverez le bon de commande en pièce jointe.

Cordialement,
Paul

Le 18 janv. 2027 à 10:00, SimTech-VO <contact@exemple.fr> a écrit :
> Bonjour,
> Vous trouverez ci-joint notre devis.
--xx
Content-Type: application/pdf; name="bon-de-commande.pdf"
Content-Disposition: attachment; filename="bon-de-commande.pdf"
Content-Transfer-Encoding: base64

JVBERi0xLjQK
--xx--
`;

describe('analyse d’un mail relevé', () => {
  it('garde l’essentiel : qui, le fil, la référence, le texte nouveau, la pièce jointe', async () => {
    const m = analyserMail(await decoder(REPONSE), CTX)!;
    expect(m).toMatchObject({
      message_id: '<r2@sdis.exemple.fr>', fil: '<d1@exemple.fr>', sortant: false, de_nom: 'Paul Exemple', de_adresse: 'paul.exemple@sdis.exemple.fr',
      a: ['contact@exemple.fr', 'chef@sdis.exemple.fr'], objet: 'Re: Devis D-2027-004 · SimTech-VO', reference: 'D-2027-004', publicite: false,
      recu_le: '2027-01-19T08:30:00.000Z', uid: 7,
    });
    expect(m.texte).toBe('Bonjour,\n\nLe devis nous va. Vous trouverez le bon de commande en pièce jointe.\n\nCordialement,\nPaul');
    expect(m.pieces).toEqual([{ nom: 'bon-de-commande.pdf', type: 'application/pdf', taille: 9 }]);
  });

  it('reconnaît une copie de ce que l’asso a envoyé, et une lettre d’information', async () => {
    const envoye = analyserMail(await decoder(`Message-ID: <e1@exemple.fr>\nFrom: SimTech-VO <Contact@exemple.fr>\nTo: a@sdis.exemple.fr\nSubject: Facture F-2027-001\nDate: Tue, 19 Jan 2027 09:30:00 +0100\n\nBonjour.`), CTX)!;
    expect(envoye).toMatchObject({ sortant: true, fil: '<e1@exemple.fr>', reference: 'F-2027-001', publicite: false });
    const lettre = analyserMail(await decoder(`Message-ID: <n1@exemple.fr>\nFrom: Info <news@exemple.fr>\nTo: contact@exemple.fr\nList-Unsubscribe: <mailto:stop@exemple.fr>\nSubject: Promo\n\nAchetez.`), CTX)!;
    expect(lettre.publicite).toBe(true);
    const auto = analyserMail(await decoder(`Message-ID: <n2@exemple.fr>\nFrom: noreply@exemple.fr\nTo: contact@exemple.fr\nSubject: Votre commande\n\nMerci.`), CTX)!;
    expect(auto.publicite).toBe(true);
  });

  it('un mail sans identifiant ni date garde un identifiant stable et la date d’arrivée ; sans expéditeur, rien', async () => {
    const m = analyserMail(await decoder(`From: a@exemple.fr\nSubject: Test\n\nTexte`), { ...CTX, dateInterne: new Date('2027-01-18T07:00:00Z') })!;
    expect(m.message_id).toBe('<releve-42-7@bureau.simtech-vo.fr>');
    // Dans les envoyés, les numéros recoupent ceux de la réception : l'identifiant le dit.
    const envoye = analyserMail(await decoder(`From: contact@exemple.fr\nTo: a@exemple.fr\nSubject: Re: Test\n\nTexte`), { ...CTX, boite: 'ENVOYES' })!;
    expect(envoye.message_id).toBe('<releve-envoyes-42-7@bureau.simtech-vo.fr>');
    expect(m.recu_le).toBe('2027-01-18T07:00:00.000Z');
    expect(analyserMail(await decoder(`Subject: Sans expéditeur\n\nTexte`), CTX)).toBeNull();
  });

  it('un mail en HTML seul devient du texte, sans balises', async () => {
    const m = analyserMail(await decoder(`Message-ID: <h1@exemple.fr>\nFrom: a@exemple.fr\nSubject: HTML\nContent-Type: text/html; charset=utf-8\n\n<p>Bonjour <b>Julien</b>,</p><script>alert(1)</script><p>À bientôt.</p>`), CTX)!;
    expect(m.texte).toBe('Bonjour Julien,\n\nÀ bientôt.');
    expect(m.texte).not.toContain('<');
    expect(m.texte).not.toContain('alert');
  });

  it('retire l’historique cité, quelle que soit sa forme', () => {
    expect(sansCitation('Oui.\n\nOn Mon, Jan 18, 2027 at 10:00 AM Paul <p@x.fr> wrote:\n> Avant')).toBe('Oui.');
    expect(sansCitation('Merci\n-----Original Message-----\nFrom: x')).toBe('Merci');
    expect(sansCitation('Ok\n\nDe : Paul\nEnvoyé : lundi')).toBe('Ok');
    expect(sansCitation('Ligne\n> citée\nSuite')).toBe('Ligne\nSuite');
  });
});

describe('mail du formulaire du site', () => {
  const FORMULAIRE = `Message-ID: <site1@exemple.fr>
From: "Site SimTech-VO" <contact@exemple.fr>
Reply-To: "Jean Dupont" <Jean.Dupont@sdis.exemple.fr>
To: contact@exemple.fr
Subject: [Site] Demander une présentation : Jean Dupont (SDIS Exemple)
Date: Tue, 19 Jan 2027 09:30:00 +0100
Content-Type: text/plain; charset=utf-8

Objet : Demander une présentation
Prénom : Jean
Nom : Dupont
E-mail : jean.dupont@sdis.exemple.fr

Bonjour, une présentation serait possible ?

---
Envoyé depuis le formulaire de simtech-vo.fr. Répondez directement à cet e-mail pour écrire à la personne.
`;

  it('est un mail reçu de la personne (Répondre à), pas un mail envoyé', async () => {
    const m = analyserMail(await decoder(FORMULAIRE), CTX)!;
    expect(m.sortant).toBe(false);
    expect(m.de_adresse).toBe('jean.dupont@sdis.exemple.fr');
    expect(m.de_nom).toBe('Jean Dupont');
  });

  it('un vrai mail envoyé par l’asso reste un mail envoyé, même avec « Répondre à »', async () => {
    const m = analyserMail(await decoder(FORMULAIRE.replace('[Site] Demander', 'Re: Demander')), CTX)!;
    expect(m.sortant).toBe(true);
    expect(m.de_adresse).toBe('contact@exemple.fr');
  });
});

describe('textes que la base accepte', () => {
  it('retire le caractère nul et les moitiés d’émoji isolées', () => {
    expect(texteSur('a\u0000b')).toBe('ab');
    expect(texteSur('x\uD83Dy')).toBe('xy');
    expect(texteSur('x\uDE00y')).toBe('xy');
    expect(texteSur('ok 😀')).toBe('ok 😀');
  });
  it('coupe sans casser un émoji', () => {
    expect(couper('ab😀', 3)).toBe('ab');
    expect(couper('ab😀', 4)).toBe('ab😀');
    expect(couper('abc', 10)).toBe('abc');
  });
});
