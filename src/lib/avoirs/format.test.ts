import { describe, expect, it } from 'vitest';
import { historiqueAvoir, messageAvoir, pointsDesAvoirs } from './format';
import type { AvoirEnCours } from './types';

const base: AvoirEnCours = {
  id: 'a1', numero: null, statut: 'premier_avis', factureNumero: 'F-2027-001', motif: 'Erreur sur le nombre de stagiaires',
  client: 'SDIS A', responsable: 'julien', avis1Par: 'julien', avis1Prenom: 'Julien',
};

describe('avoirs', () => {
  it('le second avis est à prendre pour les autres ; celui qui l’a préparé attend', () => {
    expect(pointsDesAvoirs([base], 'loic')[0]).toMatchObject({ pour: 'a_prendre', titre: 'Donner ton avis sur l’avoir SDIS A', lien: '/avoirs/a1' });
    expect(pointsDesAvoirs([base], 'loic')[0].detail).toContain('Julien veut annuler la facture F-2027-001');
    expect(pointsDesAvoirs([base], 'julien')[0]).toMatchObject({ pour: 'autres', titre: 'Ton avoir SDIS A attend un 2ᵉ avis' });
  });

  it('validé : à envoyer par le responsable du dossier, et par lui seul', () => {
    const valide = { ...base, statut: 'valide' as const, numero: 'A-2027-001' };
    expect(pointsDesAvoirs([valide], 'julien')[0]).toMatchObject({ pour: 'moi', titre: 'Envoyer l’avoir A-2027-001 à SDIS A' });
    expect(pointsDesAvoirs([valide], 'loic')).toEqual([]);
    expect(pointsDesAvoirs([{ ...valide, statut: 'envoye' }], 'julien')).toEqual([]);
  });

  it('le mail dit que la facture n’est plus à payer, avec le motif', () => {
    const m = messageAvoir({ numero: 'A-2027-001', facture: 'F-2027-001', motif: 'Erreur de stagiaires', signataire: 'Julien D' });
    expect(m).toContain('Il annule en entier la facture F-2027-001, qui n’est plus à payer.');
    expect(m).toContain('Motif : Erreur de stagiaires');
    expect(m.endsWith('Julien D\nSimTech-VO')).toBe(true);
  });

  it('raconte l’avoir : préparé, validé (numéro, facture annulée), envoyé', () => {
    const etapes = historiqueAvoir({
      avis1: { id: 'julien', prenom: 'Julien', le: '2027-01-20T09:00:00Z' }, avis2: { id: 'loic', prenom: 'Loïc', le: '2027-01-20T10:00:00Z' },
      numero: 'A-2027-001', factureNumero: 'F-2027-001', motif: 'Erreur', envoyeLe: '2027-01-20T11:00:00Z', envoyePar: 'chorus', envoyeA: null,
    }, 'julien');
    expect(etapes.map((e) => e.titre)).toEqual(['Préparé par toi (premier avis)', 'Second avis : Loïc', 'Déposé sur Chorus Pro']);
    expect(etapes[1].detail).toBe('Validé, numéro A-2027-001 · la facture F-2027-001 est annulée');
  });
});
