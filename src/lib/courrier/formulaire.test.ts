import { describe, expect, it } from 'vitest';
import { estDemandeSite, lireDemandeSite, parametres } from './formulaire';

const PIED = '---\nEnvoyé depuis le formulaire de simtech-vo.fr. Répondez directement à cet e-mail pour écrire à la personne.';

describe('demande arrivée par le formulaire du site', () => {
  it('lit toutes les rubriques du nouveau formulaire', () => {
    const texte = ['Objet : Demander une présentation', 'Prénom : Jean', 'Nom : Dupont', 'Grade : Capitaine', 'E-mail : Jean.Dupont@Exemple.fr',
      'Téléphone : 01 23 45 67 89', 'Structure : SDIS Exemple', 'Fonction : Formateur', 'Commune : Versailles', 'Langue du site : français',
      '', 'Bonjour, Nom : pas une rubrique.', '', PIED].join('\n');
    expect(lireDemandeSite('[Site] Demander une présentation : Jean Dupont (SDIS Exemple)', texte)).toEqual({
      prenom: 'Jean', nom: 'Dupont', email: 'jean.dupont@exemple.fr', telephone: '01 23 45 67 89', grade: 'Capitaine',
      structure: 'SDIS Exemple', fonction: 'Formateur', commune: 'Versailles', objet: 'Demander une présentation', suspect: false,
    });
  });

  it('lit l’ancien formulaire : nom et prénom ensemble, rubriques « non précisée »', () => {
    const texte = ['Objet : Autre demande', 'Nom : Marie Claire Martin', 'E-mail : mc@exemple.fr', 'Structure : (non précisée)', 'Fonction : (non précisée)',
      'Langue du site : français', '', 'Bonjour', '', PIED].join('\n');
    expect(lireDemandeSite('[Site] Autre demande : Marie Claire Martin', texte)).toMatchObject({
      prenom: 'Marie Claire', nom: 'Martin', structure: null, fonction: null, telephone: null,
    });
  });

  it('ne reconnaît que les mails du formulaire, avec une adresse valable', () => {
    expect(estDemandeSite('Re: devis', `Nom : x\n${PIED}`)).toBe(false);
    expect(lireDemandeSite('[Site] x', 'Nom : Dupont\nE-mail : Dupont@exemple.fr')).toBeNull();
    expect(lireDemandeSite('[Site] x', `Nom : Dupont\nE-mail : pas-une-adresse\n\n${PIED}`)).toBeNull();
  });

  it('lit un message signalé à vérifier (avertissement en tête), sans garder un faux téléphone', () => {
    const d = lireDemandeSite('[Site][À VÉRIFIER] x', `⚠ À VÉRIFIER avant de répondre : lien.\nPossible hameçonnage.\n\nObjet : Partenariat\nNom : Dupont\nE-mail : d@exemple.fr\nTéléphone : hxxps://x\n\n${PIED}`);
    expect(d).toMatchObject({ nom: 'Dupont', email: 'd@exemple.fr', telephone: null, suspect: true });
    expect(parametres({ nom: 'Dupont', prenom: null, email: 'd@exemple.fr' })).toBe('nom=Dupont&email=d%40exemple.fr');
  });
});
