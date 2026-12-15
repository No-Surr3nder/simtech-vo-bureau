import { describe, expect, it } from 'vitest';
import { lienTelephone, telephonePropre } from '@/lib/membres/telephone';
import { parRayon } from './format';
import type { Document } from './types';

const doc = (d: Partial<Document>): Document => ({
  id: 'd', titre: 'Statuts', sorte: 'statuts', le: '2025-03-01', nomFichier: 'statuts.pdf', typeMime: 'application/pdf', taille: 1000, ajouteLe: '2026-12-01T10:00:00Z', ...d,
});

describe('documents et annuaire', () => {
  it('range les documents par rayon, les plus récents d’abord', () => {
    const rayons = parRayon([doc({ id: 'a', sorte: 'compte_rendu', le: '2026-01-10' }), doc({ id: 'b' }), doc({ id: 'c', sorte: 'compte_rendu', le: '2026-06-02' })]);
    expect(rayons.map((r) => r.sorte)).toEqual(['statuts', 'compte_rendu']);
    expect(rayons[1].documents.map((d) => d.id)).toEqual(['c', 'a']);
  });
  it('écrit un numéro proprement, ou le refuse', () => {
    expect(telephonePropre('0612345678')).toBe('06 12 34 56 78');
    expect(telephonePropre('06.12.34.56.78')).toBe('06 12 34 56 78');
    expect(telephonePropre('+33612345678')).toBe('+33 6 12 34 56 78');
    expect(telephonePropre('')).toBeNull();
    expect(telephonePropre('appelle-moi')).toBeUndefined();
  });
  it('fait un lien d’appel', () => {
    expect(lienTelephone('06 12 34 56 78')).toBe('tel:+33612345678');
    expect(lienTelephone('+33 6 12 34 56 78')).toBe('tel:+33612345678');
    expect(lienTelephone(null)).toBeNull();
  });
});
