import { describe, expect, it } from 'vitest';
import { euros } from '@/lib/devis/calcul';
import { etatFrais, libelleFrais, lireMontant, pointsDesFrais, totauxAnnee } from './format';
import type { Frais } from './types';

const frais = (f: Partial<Frais>): Frais => ({
  id: 'f', membre: { id: 'p', prenom: 'Paul' }, montant: 42.5, categorie: 'peage', le: '2026-12-10', session: null, note: null,
  justificatif: 'x', sansJustificatif: null, etat: 'envoye', envoyeLe: '2026-12-10T10:00:00Z', traitePar: null, remboursele: null, motifRefus: null, ...f,
});

describe('frais', () => {
  it('lit un montant tapé au téléphone', () => {
    expect(lireMontant('42,5')).toBe(42.5);
    expect(lireMontant(' 42.50 € ')).toBe(42.5);
    expect(lireMontant('0')).toBeNull();
    expect(lireMontant('12,345')).toBeNull();
    expect(lireMontant('9999')).toBeNull();
    expect(lireMontant('abc')).toBeNull();
  });
  it('écrit un frais en mots courts', () => {
    expect(libelleFrais(frais({}))).toBe(`${euros(42.5)} · Péage`);
    expect(etatFrais(frais({}))).toBe('En attente');
    expect(etatFrais(frais({ etat: 'rembourse', remboursele: '2026-12-12' }))).toBe('Remboursé le 12 déc.');
    expect(etatFrais(frais({ etat: 'refuse' }))).toBe('Non remboursé');
    expect(etatFrais(frais({ etat: 'don' }))).toBe('Don à l’asso');
  });
  it('fait les totaux de l’année d’une personne', () => {
    const liste = [frais({ id: 'a', etat: 'rembourse' }), frais({ id: 'b', montant: 10 }), frais({ id: 'c', le: '2025-12-01', etat: 'rembourse' }),
      frais({ id: 'd', membre: { id: 'q', prenom: 'Marie' } }), frais({ id: 'e', etat: 'refuse' }), frais({ id: 'g', montant: 8, etat: 'don' })];
    expect(totauxAnnee(liste, 'p', '2026')).toEqual({ rembourse: 42.5, enAttente: 10, dons: 8 });
  });
  it('donne au trésorier un point par personne, jamais pour ses propres frais', () => {
    const liste = [frais({ id: 'a' }), frais({ id: 'b', montant: 7.5, categorie: 'repas' }), frais({ id: 'c', membre: { id: 't', prenom: 'Vincent' } }),
      frais({ id: 'd', membre: { id: 'q', prenom: 'Marie' }, etat: 'rembourse' })];
    const points = pointsDesFrais(liste, 't', true);
    expect(points).toHaveLength(1);
    expect(points[0]).toMatchObject({ titre: 'Rembourser Paul', detail: `${euros(50)} · 2 frais`, pour: 'moi', lien: '/argent' });
    expect(pointsDesFrais(liste, 't', false)).toEqual([]);
  });
});
