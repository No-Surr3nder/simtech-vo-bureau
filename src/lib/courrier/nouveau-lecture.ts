import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { lireDossiers } from '@/lib/dossiers/lecture';
import { piecesAJoindre, type PieceAJoindre } from './reponse';

/** Une adresse à proposer en tapant : une personne du répertoire, ou un membre. */
export interface Suggestion { email: string; nom: string; detail: string }

/** Tout ce que la page « Nouveau mail » propose : adresses, dossiers ouverts et leurs pièces, ma signature. */
export async function lireDePourNouveauMail(moi: { id: string; email: string }) {
  const supabase = await supabaseServeur();
  const [contacts, membres, dossiers, devis, factures, signature] = await Promise.all([
    supabase.from('contacts').select('prenom, nom, grade, email, organisme, clients(nom)').not('email', 'is', null).order('nom').limit(1000),
    supabase.from('membres').select('id, prenom, nom, email').eq('actif', true).order('prenom'),
    lireDossiers(),
    supabase.from('devis').select('id, numero, statut, dossier').not('numero', 'is', null),
    supabase.from('factures').select('id, numero, statut, dossier').not('numero', 'is', null),
    supabase.rpc('ma_signature'),
  ]);
  const suggestions: Suggestion[] = [
    ...((contacts.data ?? []) as unknown as { prenom: string | null; nom: string; grade: string | null; email: string; organisme: string | null; clients: { nom: string } | null }[])
      .map((c) => ({ email: c.email, nom: [c.grade, c.prenom, c.nom].filter(Boolean).join(' '), detail: c.clients?.nom ?? c.organisme ?? '' })),
    ...((membres.data ?? []) as { id: string; prenom: string; nom: string; email: string }[])
      .filter((m) => m.id !== moi.id)
      .map((m) => ({ email: m.email, nom: `${m.prenom} ${m.nom}`, detail: 'Bureau' })),
  ];
  const ouverts = dossiers.filter((d) => !d.closLe);
  const pieces: Record<string, PieceAJoindre[]> = {};
  for (const d of ouverts) {
    const p = piecesAJoindre(
      ((devis.data ?? []) as { id: string; numero: string; statut: string; dossier: string }[]).filter((x) => x.dossier === d.id) as never,
      ((factures.data ?? []) as { id: string; numero: string; statut: string; dossier: string }[]).filter((x) => x.dossier === d.id) as never,
    );
    if (p.length) pieces[d.id] = p;
  }
  return {
    suggestions,
    dossiers: ouverts.map((d) => ({ id: d.id, titre: d.titre, client: d.client?.nom ?? null })),
    pieces,
    signature: (signature.data as string | null) ?? null,
  };
}
