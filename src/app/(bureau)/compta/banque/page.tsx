import type { Metadata } from 'next';
import { VueBanque } from '@/components/compta/VueBanque';
import { lireBanqueEnCompta, lireMouvementsGardes, lireReleve } from '@/lib/banque/garde';
import { lireBanque, lireFacturesAEncaisser } from '@/lib/banque/lecture';
import { candidats, etatRapprochement } from '@/lib/banque/pointage';
import { rapprocher } from '@/lib/banque/rapprochement';
import { contexteCompta } from '@/lib/compta/contexte';
import { lireDebutCompta } from '@/lib/compta/lecture';
import { traiteLesFrais } from '@/lib/frais/lecture';

export const metadata: Metadata = { title: 'Banque · Compta' };

/**
 * La banque face à la compta : les mouvements Qonto gardés (relevés chaque soir), rapprochés des écritures de banque.
 * Ce qui reste : à relier, à passer en compta, ou à attendre. L'état de rapprochement dit si tout tombe juste.
 */
export default async function BanqueCompta({ searchParams }: PageProps<'/compta/banque'>) {
  const { annee } = await searchParams;
  const [{ exercices, exercice }, debut, traite, mouvements, releve, qonto, factures] = await Promise.all([
    contexteCompta(annee), lireDebutCompta(), traiteLesFrais(), lireMouvementsGardes(), lireReleve(), lireBanque(), lireFacturesAEncaisser(),
  ]);
  const { solde, libres } = await lireBanqueEnCompta(new Set(mouvements.flatMap((m) => (m.ligne ? [m.ligne] : []))));
  const suivis = mouvements.filter((m) => m.le >= debut);
  const sansEcriture = suivis.filter((m) => !m.ligne);
  const soldeQonto = qonto.etat === 'ok' ? qonto.comptes.reduce((t, c) => t + c.solde, 0) : null;
  const propositions = new Map(rapprocher(sansEcriture.map((m) => ({ ...m, note: null })), factures).map((r) => [r.mouvement.id, r.facture]));
  const facturePour = (id: string) => {
    const f = factures.find((x) => x.id === propositions.get(id));
    return f ? { id: f.id, numero: f.numero, client: f.client } : null;
  };
  return (
    <VueBanque exercice={exercice} exercices={exercices} branchee={qonto.etat !== 'non_branchee'} traite={traite}
               etat={etatRapprochement(soldeQonto, solde, suivis, libres)} releve={releve} suivis={suivis.length}
               aRapprocher={sansEcriture.map((m) => ({ mouvement: m, candidats: candidats(m, libres), facture: facturePour(m.id) }))}
               libres={libres} rapproches={suivis.filter((m) => m.ligne).slice(0, 30)} />
  );
}
