import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

const { fabriquerPdfAvoir, fabriquerPdfDevis, fabriquerPdfFacture } = await import('./document');
const pages = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;

const base = {
  numero: null, objet: 'Formation chef d’agrès ventilation opérationnelle', date: '2026-12-14', validiteJours: 60, mentions: null,
  lignes: [{ libelle: 'Formation chef d’agrès', precision: '', quantite: '8 stagiaires × 3 jours', prix: 250, montant: 6000 }],
  total: 6000, identite: null, formation: null, brouillon: true,
  client: { nom: 'SDIS (exemple)', service: null, adresse: null, codePostal: null, ville: null, siret: null, personnePublique: true },
  decharge: { statut: 'projet' as const, valide_le: null, articles: [['Titre', 'Texte {assureur}'] as [string, string]], encadre: 'Encadré' },
  accueil: { structure: null, site: null, dates: null },
};

describe('PDF d’un devis', () => {
  it('fabrique un PDF d’une page, deux avec la décharge, même quand l’identité manque', async () => {
    const seul = await fabriquerPdfDevis({ ...base, annexeDecharge: false });
    expect(seul.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pages(seul)).toBe(1);
    const avec = await fabriquerPdfDevis({ ...base, annexeDecharge: true });
    expect(pages(avec)).toBe(2);
  }, 30_000);

  it('fabrique la facture sur une page, sans décharge', async () => {
    const pdf = await fabriquerPdfFacture({ ...base, annexeDecharge: false, echeance: '2027-01-13', devisOrigine: 'D-2026-001', engagement: 'EJ-1', codeService: null });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pages(pdf)).toBe(1);
  }, 30_000);

  it('fabrique l’avoir sur une page, montants en négatif', async () => {
    const pdf = await fabriquerPdfAvoir({
      ...base, annexeDecharge: false, numero: 'A-2027-001', brouillon: false, total: -6000,
      lignes: [{ ...base.lignes[0], montant: -6000 }], factureOrigine: { numero: 'F-2027-001', date: '2027-01-13' }, motif: 'Erreur sur le nombre de stagiaires',
    });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pages(pdf)).toBe(1);
  }, 30_000);
});
