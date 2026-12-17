import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { contexteCompta } from '@/lib/compta/contexte';
import { grandLivre } from '@/lib/compta/etats';
import { jourCourt, soldeSens } from '@/lib/compta/format';
import { euros } from '@/lib/devis/calcul';

export const metadata: Metadata = { title: 'Grand livre · Compta' };

/** Le grand livre d'un compte : chaque mouvement, son lettrage, le solde qui court. */
export default async function GrandLivre({ params, searchParams }: PageProps<'/compta/comptes/[numero]'>) {
  const [{ numero }, { annee }] = await Promise.all([params, searchParams]);
  if (!/^[1-7][0-9]{1,9}$/.test(numero)) notFound();
  const { exercice, plan, lignes } = await contexteCompta(annee);
  if (!exercice || !plan.has(numero)) notFound();
  const mouvements = grandLivre(lignes, numero);
  const solde = mouvements.at(-1)?.cumul ?? 0;
  return (
    <div className="contenu contenu-etroit">
      <Link href={`/compta/comptes?annee=${exercice.annee}`} className="retour">‹ Comptes {exercice.annee}</Link>
      <p className="meta mt-3 numero-compte">{numero}</p>
      <h1 className="titre-page mt-0.5">{plan.get(numero)}</h1>
      <p className="mt-1 text-[15.5px]">Solde : <b>{soldeSens(solde)}</b> · {mouvements.length} mouvement{mouvements.length > 1 ? 's' : ''}</p>
      {mouvements.length === 0
        ? <p className="carte mt-5 p-4 text-doux">Aucun mouvement sur ce compte en {exercice.annee}.</p>
        : (
          <ul className="liste mt-5">
            {mouvements.map((m) => (
              <li key={m.id} className="rang-livre">
                <span className="text-sm text-doux">{jourCourt(m.le)}</span>
                <span className="min-w-0">
                  <span className="block truncate">{m.tiersLibelle ?? m.libelle ?? m.libelleEcriture}</span>
                  <span className="block truncate text-sm text-doux">N° {m.numero}{m.pieceRef ? ` · ${m.pieceRef}` : ''}{m.lettre ? ` · lettre ${m.lettre}` : ''}</span>
                </span>
                <span className="montant">{m.debit ? euros(m.debit) : m.credit ? `−${euros(m.credit)}` : ''}</span>
                <span className="montant colonne-large text-doux">{soldeSens(m.cumul)}</span>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
