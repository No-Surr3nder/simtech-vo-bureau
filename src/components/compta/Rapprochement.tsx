'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { MarquerPayee } from '@/components/argent/MarquerPayee';
import { passerMouvementAction, rapprocherAction, releverMaintenantAction, separerAction } from '@/lib/banque/actions';
import { LIBELLES_NATURE, NATURES_ENTREE, type LigneBanque, type MouvementGarde, type NatureMouvement } from '@/lib/banque/types';
import { jourCourt } from '@/lib/compta/format';
import { euros } from '@/lib/devis/calcul';

const signe = (n: number) => `${n > 0 ? '+' : ''}${euros(n)}`;

/** « Relever maintenant » : relit Qonto tout de suite (le relevé se fait aussi chaque soir). */
export function ReleverMaintenant() {
  const [enCours, demarrer] = useTransition();
  const annoncer = useAnnonce();
  return (
    <button type="button" className="bouton bouton-secondaire bouton-petit" disabled={enCours}
            onClick={() => demarrer(async () => {
              const r = await releverMaintenantAction();
              annoncer(r.erreur ? { texte: r.erreur, erreur: true } : { texte: r.ok ?? 'Relevé.' });
            })}>
      {enCours ? 'Relevé en cours…' : 'Relever maintenant'}
    </button>
  );
}

interface FactureProposee { id: string; numero: string; client: string }

/**
 * Un mouvement de la banque sans écriture. Le trésorier ou un administrateur choisit : le relier à une écriture du
 * même montant, noter payée la facture qu'il semble payer, le passer en compta (don, cotisation, frais bancaires…),
 * ou saisir la dépense qu'il paie.
 */
export function MouvementARapprocher({ mouvement: m, candidats, facture, traite }: {
  mouvement: MouvementGarde; candidats: LigneBanque[]; facture: FactureProposee | null; traite: boolean;
}) {
  const [nature, setNature] = useState<NatureMouvement>(m.montant > 0 ? 'don' : 'frais_bancaires');
  const [precision, setPrecision] = useState('');
  const [enCours, demarrer] = useTransition();
  const annoncer = useAnnonce();
  const agir = (geste: () => Promise<{ erreur?: string; ok?: string }>, annulable: boolean) => demarrer(async () => {
    const r = await geste();
    if (r.erreur) annoncer({ texte: r.erreur, erreur: true });
    else annoncer({ texte: r.ok ?? 'C’est fait.', annuler: annulable ? async () => { await separerAction(m.id); } : undefined });
  });
  const depense = `/depenses/nouvelle?${new URLSearchParams({ objet: m.libelle, montant: String(-m.montant), le: m.le })}`;

  return (
    <li className="mouvement-banque">
      <div className="rang-compta">
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{m.libelle}</span>
          <span className="block text-sm text-doux">{jourCourt(m.le)}{m.reference ? ` · ${m.reference}` : ''}</span>
        </span>
        <b className={`montant ${m.montant > 0 ? 'entree' : ''}`}>{signe(m.montant)}</b>
      </div>
      {traite && (
        <details className="rapprocher">
          <summary>Rapprocher</summary>
          <div className="grid gap-3 px-4 pb-4">
            {facture && (
              <div className="choix-rapprochement">
                <span className="min-w-0 flex-1">Semble payer <b>{facture.numero}</b> · {facture.client}</span>
                <MarquerPayee facture={facture.id} le={m.le} libelle={m.libelle} />
              </div>
            )}
            {candidats.map((l) => (
              <div key={l.id} className="choix-rapprochement">
                <span className="min-w-0 flex-1">
                  <span className="numero-ecriture">N° {l.numero}</span> {l.libelle}
                  <span className="block text-sm text-doux">{jourCourt(l.le)}{l.pieceRef ? ` · ${l.pieceRef}` : ''}</span>
                </span>
                <button type="button" className="bouton bouton-secondaire bouton-petit" disabled={enCours}
                        onClick={() => agir(() => rapprocherAction(m.id, l.id), true)}>Relier</button>
              </div>
            ))}
            <div className="choix-rapprochement flex-wrap">
              <span className="w-full text-sm text-doux">{candidats.length || facture ? 'Rien de tout ça ? ' : ''}C’est…</span>
              <select className="champ w-auto" value={nature} onChange={(e) => setNature(e.target.value as NatureMouvement)} aria-label="Ce que c’est">
                {m.montant > 0
                  ? NATURES_ENTREE.map((n) => <option key={n} value={n}>{LIBELLES_NATURE[n]}</option>)
                  : <option value="frais_bancaires">{LIBELLES_NATURE.frais_bancaires}</option>}
              </select>
              <input className="champ champ-precision" value={precision} onChange={(e) => setPrecision(e.target.value)} maxLength={150}
                     placeholder={m.montant > 0 ? 'De qui, pour quoi (facultatif)' : 'Précision (facultatif)'} aria-label="Précision" />
              <button type="button" className="bouton bouton-secondaire bouton-petit" disabled={enCours}
                      onClick={() => agir(() => passerMouvementAction(m.id, nature, precision), true)}>Passer en compta</button>
            </div>
            {m.montant < 0 && (
              <p className="text-sm text-doux">Une facture à payer (assurance, matériel…) ? <Link href={depense} className="lien-detail">Saisis la dépense</Link> : elle se rapprochera toute seule.</p>
            )}
          </div>
        </details>
      )}
    </li>
  );
}

/** Un mouvement rapproché : son écriture (n°, libellé), « auto » s'il s'est fait tout seul ; le séparer s'il est faux. */
export function MouvementRapproche({ mouvement: m, traite }: { mouvement: MouvementGarde; traite: boolean }) {
  const [enCours, demarrer] = useTransition();
  const annoncer = useAnnonce();
  const e = m.ecriture;
  return (
    <li className="rang-compta">
      <span className="min-w-0 flex-1">
        <span className="block truncate">{m.libelle}</span>
        <span className="block truncate text-sm text-doux">
          {jourCourt(m.le)} · {e ? <Link href={`/compta/journal?annee=${e.exercice}#e${e.numero}`} className="lien-detail">N° {e.numero} · {e.libelle}</Link> : 'Écriture'}
          {m.auto ? ' · tout seul' : ''}
        </span>
      </span>
      <span className="flex flex-none flex-col items-end gap-0.5">
        <b className={`montant ${m.montant > 0 ? 'entree' : ''}`}>{signe(m.montant)}</b>
        {traite && (
          <button type="button" className="lien-discret" disabled={enCours}
                  onClick={() => demarrer(async () => {
                    const r = await separerAction(m.id);
                    annoncer(r.erreur ? { texte: r.erreur, erreur: true } : { texte: e?.source === 'banque' ? 'Séparé : l’écriture est contre-passée.' : 'Séparé.' });
                  })}>Séparer</button>
        )}
      </span>
    </li>
  );
}
