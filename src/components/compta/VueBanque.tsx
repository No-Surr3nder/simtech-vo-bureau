import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { Icone } from '@/components/Icone';
import { EnteteCompta } from '@/components/compta/EnteteCompta';
import { MouvementARapprocher, MouvementRapproche, ReleverMaintenant } from '@/components/compta/Rapprochement';
import type { EtatRapprochement } from '@/lib/banque/pointage';
import type { EtatReleve, LigneBanque, MouvementGarde } from '@/lib/banque/types';
import { jourCourt } from '@/lib/compta/format';
import type { Exercice } from '@/lib/compta/types';
import { euros } from '@/lib/devis/calcul';

const HEURE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' });

export interface DonneesVueBanque {
  exercice: Exercice | null; exercices: Exercice[]; branchee: boolean; traite: boolean;
  etat: EtatRapprochement; releve: EtatReleve | null; suivis: number;
  aRapprocher: { mouvement: MouvementGarde; candidats: LigneBanque[]; facture: { id: string; numero: string; client: string } | null }[];
  libres: LigneBanque[]; rapproches: MouvementGarde[];
}

/** La banque face à la compta : l'état de rapprochement, puis ce qui reste à rapprocher, ce qui attend, ce qui est fait. */
export function VueBanque({ exercice, exercices, branchee, traite, etat, releve, suivis, aRapprocher, libres, rapproches }: DonneesVueBanque) {
  const juste = etat.ecart === 0;
  const soldeQonto = etat.banque;
  return (
    <div className="contenu contenu-etroit">
      <EnteteCompta vue="banque" exercice={exercice} exercices={exercices} />

      {!branchee ? (
        <div className="carte mt-5 p-4">
          <p className="font-semibold">La banque n’est pas encore branchée.</p>
          <p className="mt-1 text-sm text-doux">Une fois la clé Qonto rangée dans Vercel, les mouvements seront relevés chaque soir et rapprochés de la compta.</p>
        </div>
      ) : (
        <>
          <div className="carte chiffres-compta mt-5">
            <div><span>À la banque</span><b>{soldeQonto === null ? '—' : euros(soldeQonto)}</b></div>
            <div><span>En compta</span><b>{euros(etat.compta)}</b></div>
            <div><span>Écart</span><b className={juste ? 'text-[var(--vert)]' : etat.ecart === null ? '' : 'text-[var(--rouge)]'}>{etat.ecart === null ? '—' : euros(etat.ecart)}</b></div>
          </div>
          <ul className="liste mt-3">
            <li className="rang-compta"><span className="min-w-0 flex-1">Mouvements pas encore en compta <span className="text-doux">· {etat.mouvementsLibres.nombre}</span></span><span className="montant">{euros(etat.mouvementsLibres.total)}</span></li>
            <li className="rang-compta"><span className="min-w-0 flex-1">Écritures pas encore à la banque <span className="text-doux">· {etat.ecrituresLibres.nombre}</span></span><span className="montant">{euros(etat.ecrituresLibres.total)}</span></li>
            <li className="rang-compta">
              <Icone nom={juste ? 'coche' : 'croix'} className={`size-4 ${juste ? 'text-[var(--vert)]' : 'text-[var(--rouge)]'}`} />
              <span className="min-w-0 flex-1">{etat.ecart === null ? 'La banque n’a pas pu être lue : réessaie dans un instant.'
                : juste ? 'Tout tombe juste : banque = compta + en attente.'
                : 'Écart inexpliqué : vérifie le solde de départ dans le Résumé, ou relève la banque.'}</span>
            </li>
          </ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-doux">
              {releve?.releveLe ? `Relevé le ${HEURE.format(new Date(releve.releveLe))}` : 'Pas encore relevée'}
              {releve?.erreur ? <span className="block text-[var(--rouge)]">Dernier essai : {releve.erreur}</span> : null}
            </p>
            <ReleverMaintenant />
          </div>
        </>
      )}

      <TitreSection>À rapprocher {aRapprocher.length > 0 && <span className="sous-titre">{aRapprocher.length} · {traite ? 'à toi de voir' : 'le trésorier ou un administrateur rapproche'}</span>}</TitreSection>
      {aRapprocher.length > 0
        ? <ul className="liste">{aRapprocher.map((a) => (
            <MouvementARapprocher key={a.mouvement.id} mouvement={a.mouvement} candidats={a.candidats} facture={a.facture} traite={traite} />
          ))}</ul>
        : <p className="carte p-4 text-doux">{suivis ? 'Chaque mouvement de la banque a son écriture.' : 'Aucun mouvement relevé depuis le départ de la compta.'}</p>}

      {libres.length > 0 && (
        <>
          <TitreSection>En compta, pas encore à la banque</TitreSection>
          <ul className="liste">
            {libres.slice(0, 30).map((l) => (
              <li key={l.id}>
                <Link href={`/compta/journal?annee=${l.exercice}#e${l.numero}`} className="rang-compta">
                  <span className="numero-ecriture">N° {l.numero}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{l.libelle}</span>
                    <span className="block text-sm text-doux">{jourCourt(l.le)}{l.pieceRef ? ` · ${l.pieceRef}` : ''}</span>
                  </span>
                  <b className={`montant ${l.montant > 0 ? 'entree' : ''}`}>{l.montant > 0 ? '+' : ''}{euros(l.montant)}</b>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm text-doux">Un paiement noté, un remboursement fait : le mouvement arrive à la banque en un à trois jours, puis se rapproche tout seul.</p>
        </>
      )}

      {rapproches.length > 0 && (
        <>
          <TitreSection>Rapprochés récemment</TitreSection>
          <ul className="liste">{rapproches.map((m) => <MouvementRapproche key={m.id} mouvement={m} traite={traite} />)}</ul>
        </>
      )}
    </div>
  );
}
