import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { Icone } from '@/components/Icone';
import { EnteteCompta } from '@/components/compta/EnteteCompta';
import { ExportsRegistre } from '@/components/compta/ExportsRegistre';
import { jourCourt } from '@/lib/compta/format';
import type { Exercice } from '@/lib/compta/types';
import { euros } from '@/lib/devis/calcul';
import { NOMS_SORTE, numeroDe, pageDe, totauxRegistre, type ControleSerie, type PieceRegistre, type SortePiece } from '@/lib/pieces/registre';

const ORDRE: SortePiece[] = ['facture', 'avoir', 'devis'];

/** Le registre des pièces d'une année : les totaux, la numérotation contrôlée, les fichiers, puis chaque pièce. */
export function VueRegistre({ annee, exercice, exercices, pieces, controles }: {
  annee: number; exercice: Exercice | null; exercices: Exercice[]; pieces: PieceRegistre[]; controles: ControleSerie[];
}) {
  const t = totauxRegistre(pieces);
  return (
    <div className="contenu contenu-etroit">
      <EnteteCompta vue="pieces" exercice={exercice} exercices={exercices} />

      <div className="carte chiffres-compta mt-5">
        <div><span>Facturé</span><b>{euros(t.facture)}</b></div>
        <div><span>Avoirs</span><b>{euros(t.avoirs)}</b></div>
        <div><span>Net</span><b>{euros(t.net)}</b></div>
      </div>

      <TitreSection>Numérotation {annee}</TitreSection>
      <ul className="liste">
        {ORDRE.map((sorte) => {
          const c = controles.find((x) => x.sorte === sorte);
          if (!c) return null;
          const juste = c.manquants.length === 0;
          return (
            <li key={sorte} className="rang-compta">
              <Icone nom={juste ? 'coche' : 'croix'} className={`size-4 ${juste ? 'text-[var(--vert)]' : 'text-[var(--rouge)]'}`} />
              <span className="min-w-0 flex-1">
                {NOMS_SORTE[sorte].dossier} <span className="text-doux">· {c.dernier === 0 ? 'aucune pièce' : c.dernier === 1 ? numeroDe(c.serie, annee, 1) : `${numeroDe(c.serie, annee, 1)} à ${numeroDe(c.serie, annee, c.dernier)}`}</span>
                {!juste && <span className="block text-sm text-[var(--rouge)]">Manque {c.manquants.join(', ')} : préviens un administrateur.</span>}
              </span>
              <span className="text-sm text-doux">{c.nombre}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-sm text-doux">Le numéro vient de la base, à la validation : jamais de trou, jamais de doublon. Une pièce validée se garde 10 ans.</p>

      <TitreSection>Fichiers</TitreSection>
      <ExportsRegistre annee={annee} pieces={pieces} />
      <p className="mt-2 text-sm text-doux">L’archive réunit tous les PDF de l’année, vérifiés un par un, et le registre. Elle se fabrique sur ton appareil.</p>

      {ORDRE.map((sorte) => {
        const liste = pieces.filter((p) => p.sorte === sorte);
        if (liste.length === 0) return null;
        return (
          <section key={sorte}>
            <TitreSection>{NOMS_SORTE[sorte].dossier} <span className="sous-titre">{liste.length}</span></TitreSection>
            <ul className="liste">
              {liste.map((p) => (
                <li key={p.id}>
                  <Link href={pageDe(p)} className="rang-compta">
                    <span className="numero-ecriture">{p.numero}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{p.client}</span>
                      <span className="block truncate text-sm text-doux">{p.emisLe ? `${jourCourt(p.emisLe)} · ` : ''}{p.objet}</span>
                    </span>
                    <span className="flex flex-none flex-col items-end gap-0.5">
                      <b className="montant">{euros(p.montant)}</b>
                      <span className="text-xs text-doux">{p.etat}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {pieces.length === 0 && <p className="carte mt-6 p-4 text-doux">Aucune pièce numérotée en {annee}. Le premier devis validé ouvrira le registre.</p>}
    </div>
  );
}
