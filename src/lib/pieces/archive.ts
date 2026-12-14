import 'server-only';
import { createHash } from 'node:crypto';
import { supabaseServeur } from '@/lib/supabase/serveur';

const TIROIR = 'pieces';

/** Le PDF rangé ne correspond plus à son empreinte : on ne le sert pas, on le signale. */
export class PdfAltere extends Error {}

export const empreinte = (pdf: Buffer) => createHash('sha256').update(pdf).digest('hex');
/** Un nom de fichier sans accents ni espaces : « Facture-F-2026-001-SDIS-77.pdf ». */
export const pourFichier = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

/**
 * Le PDF d'une pièce (devis, facture). Déjà rangée : relue dans le tiroir privé, puis comparée à
 * son empreinte. Validée mais pas encore rangée : fabriquée, déposée une fois (si un essai précédent
 * l'a déjà déposée, on garde celle-là), puis son chemin et son empreinte sont notés par la base.
 * Brouillon : fabriquée à la demande, jamais rangée.
 */
export async function pdfDeLaPiece(p: {
  range: { chemin: string; empreinte: string } | null;
  /** Chemin où ranger la pièce validée (« devis/D-2026-001.pdf ») ; null pour un brouillon. */
  aRanger: string | null;
  fabriquer: () => Promise<Buffer>;
  noter: (chemin: string, empreinte: string) => Promise<void>;
}): Promise<{ pdf: Buffer; empreinte: string | null }> {
  const supabase = await supabaseServeur();
  if (p.range) {
    const { data, error } = await supabase.storage.from(TIROIR).download(p.range.chemin);
    if (error || !data) throw new Error(`Lecture du PDF archivé : ${error?.message ?? 'vide'}`);
    const pdf = Buffer.from(await data.arrayBuffer());
    if (empreinte(pdf) !== p.range.empreinte) throw new PdfAltere(`Empreinte du PDF ${p.range.chemin} différente`);
    return { pdf, empreinte: p.range.empreinte };
  }
  let pdf = await p.fabriquer();
  if (!p.aRanger) return { pdf, empreinte: null };
  const depot = await supabase.storage.from(TIROIR).upload(p.aRanger, pdf, { contentType: 'application/pdf', upsert: false });
  if (depot.error) {
    const existant = await supabase.storage.from(TIROIR).download(p.aRanger);
    if (existant.error || !existant.data) throw new Error(`Rangement du PDF : ${depot.error.message}`);
    pdf = Buffer.from(await existant.data.arrayBuffer());
  }
  const somme = empreinte(pdf);
  await p.noter(p.aRanger, somme);
  return { pdf, empreinte: somme };
}
