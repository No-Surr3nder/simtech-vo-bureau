import { describe, expect, it } from 'vitest';
import { historiqueFacture, messageFacture, pointsDesFactures, verifierFacture } from './format';
import type { FactureEnCours } from './types';

const base: FactureEnCours = { id: 'f1', numero: 'F-2026-001', statut: 'envoyee', objet: 'Formation CA', client: 'SDIS A', responsable: 'julien', avis1Par: 'julien', avis1Prenom: 'Julien', echeance: '2027-01-13' };
const complet = { asso: { siret: true, mentionTva: true, iban: true }, client: { id: 'c1', adresse: true, personnePublique: true, siret: true } };

describe('factures', () => {
  it('relance une facture échue, pas avant', () => {
    expect(pointsDesFactures([base], 'julien', '2027-01-13')).toEqual([]);
    expect(pointsDesFactures([base], 'julien', '2027-01-20')[0]).toMatchObject({ pour: 'moi', titre: 'Relancer SDIS A : paiement en retard', detail: 'Facture F-2026-001 échue depuis 7 jours' });
    expect(pointsDesFactures([base], 'loic', '2027-01-20')).toEqual([]);
  });

  it('le second avis est à prendre pour les autres, l’envoi pour le responsable', () => {
    expect(pointsDesFactures([{ ...base, statut: 'premier_avis', numero: null }], 'loic', '2027-01-01')[0]).toMatchObject({ pour: 'a_prendre', lien: '/factures/f1' });
    expect(pointsDesFactures([{ ...base, statut: 'validee' }], 'julien', '2027-01-01')[0]).toMatchObject({ pour: 'moi', titre: 'Envoyer la facture F-2026-001 à SDIS A' });
  });

  it('demande les dates de la prestation et l’IBAN avant tout avis', () => {
    const points = verifierFacture([{ prix: 250 }], false, { ...complet, asso: { ...complet.asso, iban: false } });
    expect(Object.fromEntries(points.map((p) => [p.cle, p.ok]))).toEqual({ prix: true, dates: false, siret: true, tva: true, iban: false, client: true });
    expect(verifierFacture([{ prix: 250 }], true, complet).every((p) => p.ok)).toBe(true);
  });

  it('écrit le mail et l’histoire de la facture', () => {
    const m = messageFacture({ numero: 'F-2026-001', objet: 'Formation CA', echeance: '2027-01-13', signataire: 'Julien Decarreaux' });
    expect(m).toContain('notre facture F-2026-001 pour : Formation CA.');
    expect(m).toContain('au plus tard le 13 janvier 2027');
    const h = historiqueFacture({ creePar: { id: 'julien', prenom: 'Julien' }, creeLe: '2026-12-20T10:00:00Z', avis1: null, avis2: null, numero: null,
      envoyeeLe: '2026-12-21T10:00:00Z', envoyeePar: 'chorus', envoyeeA: null, payeeLe: '2027-01-10', paiement: 'Virement', devisNumero: 'D-2026-001' }, 'julien');
    expect(h.map((e) => e.titre)).toEqual(['Préparée par toi', 'Déposée sur Chorus Pro', 'Payée']);
    expect(h[0].detail).toBe('D’après le devis D-2026-001');
  });
});
