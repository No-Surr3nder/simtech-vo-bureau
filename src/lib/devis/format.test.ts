import { describe, expect, it } from 'vitest';
import { historiqueDevis, messageEnvoi, pointsDesDevis } from './format';
import type { DevisEnCours } from './types';

const base: DevisEnCours = { id: 'd1', numero: null, statut: 'premier_avis', objet: 'Formation CA', client: 'SDIS A', responsable: 'julien', avis1Par: 'julien', avis1Prenom: 'Julien', envoyeLe: null };

describe('les devis sur l’accueil', () => {
  it('le second avis est à prendre pour les autres, en attente pour qui a donné le premier', () => {
    expect(pointsDesDevis([base], 'loic', '2026-12-14')).toEqual([
      { id: 'devis:d1', titre: 'Donner ton avis sur le devis SDIS A', detail: 'Julien attend un 2ᵉ avis · Formation CA', pour: 'a_prendre', lien: '/devis/d1' },
    ]);
    expect(pointsDesDevis([base], 'julien', '2026-12-14')[0]).toMatchObject({ pour: 'autres', titre: 'Ton devis SDIS A attend un 2ᵉ avis' });
  });

  it('un devis validé est à envoyer par le responsable seulement', () => {
    const valide = { ...base, statut: 'valide' as const, numero: 'D-2026-001' };
    expect(pointsDesDevis([valide], 'julien', '2026-12-14')[0]).toMatchObject({ pour: 'moi', titre: 'Envoyer le devis D-2026-001 à SDIS A' });
    expect(pointsDesDevis([valide], 'loic', '2026-12-14')).toEqual([]);
  });

  it('un devis envoyé depuis deux semaines sans réponse est à relancer', () => {
    const envoye = { ...base, statut: 'envoye' as const, numero: 'D-2026-001', envoyeLe: '2026-12-01T10:00:00Z' };
    expect(pointsDesDevis([envoye], 'julien', '2026-12-14')).toEqual([]);
    expect(pointsDesDevis([envoye], 'julien', '2026-12-15')[0]).toMatchObject({ pour: 'moi', titre: 'Relancer SDIS A', detail: 'Devis D-2026-001 envoyé il y a 14 jours, sans réponse' });
  });
});

describe('le mail et l’historique', () => {
  it('le mail au client vouvoie, cite le numéro et la décharge si elle est jointe', () => {
    const avec = messageEnvoi({ numero: 'D-2026-001', objet: 'Formation CA', annexe: true, signataire: 'Julien Decarreaux' });
    expect(avec).toContain('Vous trouverez ci-joint notre devis D-2026-001 pour : Formation CA.');
    expect(avec).toContain('décharge de responsabilité');
    expect(avec).toMatch(/Julien Decarreaux\nSimTech-VO$/);
    expect(messageEnvoi({ numero: 'D-2026-001', objet: 'X', annexe: false, signataire: 'J' })).not.toContain('décharge');
  });

  it('raconte le devis dans l’ordre, avec « toi »', () => {
    const etapes = historiqueDevis({
      creePar: { id: 'julien', prenom: 'Julien' }, creeLe: '2026-12-10T09:00:00Z',
      avis1: { id: 'julien', prenom: 'Julien', le: '2026-12-11T09:00:00Z' }, avis2: { id: 'loic', prenom: 'Loïc', le: '2026-12-12T09:00:00Z' },
      numero: 'D-2026-001', envoyeLe: '2026-12-12T10:00:00Z', envoyeA: 'contact@exemple.fr', decideLe: '2026-12-20T10:00:00Z', statut: 'accepte',
    }, 'julien');
    expect(etapes.map((e) => e.titre)).toEqual([
      'Préparé par toi', 'Premier avis : toi', 'Second avis : Loïc', 'Envoyé à contact@exemple.fr', 'Accepté par le client',
    ]);
    expect(etapes[2].detail).toBe('Validé, numéro D-2026-001');
  });
});
