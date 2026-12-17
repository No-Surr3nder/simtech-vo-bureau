import 'server-only';
import { LIBELLES_STATUT_AVOIR, type StatutAvoir } from '@/lib/avoirs/types';
import { LIBELLES_STATUT, type StatutDevis } from '@/lib/devis/types';
import { LIBELLES_STATUT_FACTURE, type StatutFacture } from '@/lib/factures/types';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { controlerSerie, type ControleSerie, type PieceRegistre } from './registre';

interface Brut { id: string; numero: string; statut: string; emis_le: string | null; client: { nom?: string } | null; total: number | string | null; pdf_empreinte: string | null }

/**
 * Le registre d'une année : toutes les pièces numérotées (devis, factures, avoirs), dans l'ordre des numéros,
 * et le contrôle de chaque série (la base filtre : bureau seul).
 */
export async function lireRegistre(annee: number): Promise<{ pieces: PieceRegistre[]; controles: ControleSerie[] }> {
  const supabase = await supabaseServeur();
  const champs = 'id, numero, statut, emis_le, client, total, pdf_empreinte';
  const [devis, factures, avoirs, compteurs] = await Promise.all([
    supabase.from('devis').select(`${champs}, objet`).like('numero', `D-${annee}-%`).order('numero'),
    supabase.from('factures').select(`${champs}, objet`).like('numero', `F-${annee}-%`).order('numero'),
    supabase.from('avoirs').select(`${champs}, motif, factures(numero)`).like('numero', `A-${annee}-%`).order('numero'),
    supabase.rpc('numeros_de_l_annee', { p_annee: annee }),
  ]);
  for (const r of [devis, factures, avoirs, compteurs]) if (r.error) throw new Error(`Lecture du registre : ${r.error.message}`);

  const commun = (b: Brut) => ({
    id: b.id, numero: b.numero, emisLe: b.emis_le, client: b.client?.nom?.trim() || 'Client', empreinte: b.pdf_empreinte,
  });
  const pieces: PieceRegistre[] = [
    ...((devis.data ?? []) as unknown as (Brut & { objet: string })[]).map((b) => ({
      ...commun(b), sorte: 'devis' as const, objet: b.objet, montant: Number(b.total ?? 0), etat: LIBELLES_STATUT[b.statut as StatutDevis] ?? b.statut,
    })),
    ...((factures.data ?? []) as unknown as (Brut & { objet: string })[]).map((b) => ({
      ...commun(b), sorte: 'facture' as const, objet: b.objet, montant: Number(b.total ?? 0), etat: LIBELLES_STATUT_FACTURE[b.statut as StatutFacture] ?? b.statut,
    })),
    ...((avoirs.data ?? []) as unknown as (Brut & { motif: string; factures: { numero: string | null } | null })[]).map((b) => ({
      ...commun(b), sorte: 'avoir' as const, objet: `Annule ${b.factures?.numero ?? 'une facture'} · ${b.motif}`,
      montant: -Math.abs(Number(b.total ?? 0)), etat: LIBELLES_STATUT_AVOIR[b.statut as StatutAvoir] ?? b.statut,
    })),
  ];
  const derniers = new Map(((compteurs.data ?? []) as { serie: string; dernier: number }[]).map((c) => [c.serie, c.dernier]));
  const numeros = pieces.map((p) => p.numero);
  const controles = (['devis', 'facture', 'avoir'] as const).map((s) => controlerSerie(s, annee, numeros, derniers.get({ devis: 'D', facture: 'F', avoir: 'A' }[s]) ?? 0));
  return { pieces, controles };
}

