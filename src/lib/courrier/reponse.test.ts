import { describe, expect, it } from 'vitest';
import { brouillon, citation, destinataire, enTetesFil, identifiantMessage, mailARepondre, objetReponse, reponseVide, texteEnvoye } from './reponse';
import type { Mail } from './types';

const mail = (p: Partial<Mail>): Mail => ({
  id: 'm', messageId: '<m@exemple.fr>', fil: '<m@exemple.fr>', sortant: false, deNom: 'Paul Exemple', deAdresse: 'paul@sdis.exemple.fr',
  a: ['contact@exemple.fr'], objet: 'Devis', recuLe: '2027-01-12T15:42:00Z', texte: 'Bonjour,\n\nLe devis nous va.', pieces: [], publicite: false,
  reference: null, dossier: null, client: null, etat: 'a_traiter', prisPar: null, traitePar: null, traiteLe: null, tache: null, envoyePar: null, ...p,
});

describe('répondre à un mail', () => {
  it('l’objet prend un seul « Re: »', () => {
    expect(objetReponse('Devis D-2027-004')).toBe('Re: Devis D-2027-004');
    expect(objetReponse('RE: Devis')).toBe('RE: Devis');
    expect(objetReponse('  ')).toBe('Re: (sans objet)');
  });

  it('répond au dernier mail reçu (pas à une publicité), sinon au destinataire du dernier envoi', () => {
    const a = mail({ id: 'a', messageId: '<a@x>' });
    const envoi = mail({ id: 'e', sortant: true, a: ['paul@sdis.exemple.fr'] });
    const pub = mail({ id: 'p', publicite: true });
    expect(mailARepondre([a, envoi, pub])?.id).toBe('a');
    expect(mailARepondre([envoi])?.id).toBe('e');
    expect(destinataire(envoi)).toBe('paul@sdis.exemple.fr');
    expect(destinataire(a)).toBe('paul@sdis.exemple.fr');
  });

  it('les en-têtes rangent la réponse dans la conversation', () => {
    expect(enTetesFil({ fil: '<f@x>', messageId: '<b@x>' })).toEqual({ inReplyTo: '<b@x>', references: ['<f@x>', '<b@x>'] });
    expect(enTetesFil({ fil: '<b@x>', messageId: '<b@x>' }).references).toEqual(['<b@x>']);
  });

  it('cite le mail auquel on répond, à l’heure de Paris', () => {
    expect(citation(mail({}))).toBe('Le 12 janvier 2027 à 16:42, Paul Exemple <paul@sdis.exemple.fr> a écrit :\n> Bonjour,\n>\n> Le devis nous va.');
    expect(texteEnvoye('Merci !\r\n\r\n', mail({}))).toMatch(/^Merci !\n\nLe 12 janvier 2027/);
    expect(texteEnvoye('Merci !', mail({ texte: ' ' }))).toBe('Merci !\n');
    const long = citation(mail({ texte: Array.from({ length: 80 }, (_, i) => `ligne ${i}`).join('\n') }));
    expect(long.split('\n')).toHaveLength(62);
    expect(long.endsWith('> […]')).toBe(true);
  });

  it('propose un brouillon signé ; le brouillon tel quel ne part pas', () => {
    const modele = brouillon({ prenom: 'Julien', nom: 'Exemple', fonction: 'Président' }, 'contact@exemple.fr');
    expect(modele).toBe('Bonjour,\n\n\n\nBien cordialement,\nJulien Exemple\nPrésident · SimTech-VO\ncontact@exemple.fr');
    expect(reponseVide(modele, modele)).toBe(true);
    expect(reponseVide('  ', modele)).toBe(true);
    expect(reponseVide(modele.replace('Bonjour,\n\n', 'Bonjour,\n\nC’est noté pour le 21.'), modele)).toBe(false);
  });

  it('fabrique un identifiant au domaine de l’asso', () => {
    expect(identifiantMessage('contact@exemple.fr', 'abc')).toBe('<abc@exemple.fr>');
  });
});
