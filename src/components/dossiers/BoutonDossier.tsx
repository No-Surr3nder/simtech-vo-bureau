'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { useAnnonce } from '@/components/Annonces';
import { creerDevisAction } from '@/lib/devis/actions';
import { creerFactureAction } from '@/lib/factures/actions';
import { changerEtapeAction, cloreDossierAction, prendreDossierAction, rouvrirDossierAction } from '@/lib/dossiers/actions';
import type { BoutonDossier as Bouton } from '@/lib/dossiers/format';
import { LIBELLES_ETAPE } from '@/lib/dossiers/types';

/** Le seul bouton noir d'un dossier, avec « Annuler » quand on peut revenir en arrière. */
export function BoutonDossier({ id, bouton, petit = false }: { id: string; bouton: Bouton; petit?: boolean }) {
  const annoncer = useAnnonce();
  const [enCours, demarrer] = useTransition();
  if (bouton.sorte === 'tache') {
    return <Link href={`/taches/nouvelle?dossier=${id}`} className="bouton bouton-principal">{bouton.libelle}</Link>;
  }
  if (bouton.sorte === 'facture' && bouton.facture) {
    return <Link href={`/factures/${bouton.facture}`} className={`bouton bouton-principal ${petit ? 'bouton-petit' : ''}`}>{bouton.libelle}</Link>;
  }
  if (bouton.sorte === 'devis' && bouton.devis) {
    return <Link href={`/devis/${bouton.devis}`} className={`bouton bouton-principal ${petit ? 'bouton-petit' : ''}`}>{bouton.libelle}</Link>;
  }
  const agir = () => demarrer(async () => {
    if (bouton.sorte === 'facture') {
      const { erreur } = bouton.devis ? await creerFactureAction(bouton.devis) : { erreur: 'Aucun devis accepté pour cette facture.' };
      if (erreur) annoncer({ texte: erreur, erreur: true });
    } else if (bouton.sorte === 'devis') {
      // Ouvre le brouillon neuf (redirection) ; on ne revient ici qu'en cas d'erreur.
      const { erreur } = await creerDevisAction(id);
      if (erreur) annoncer({ texte: erreur, erreur: true });
    } else if (bouton.sorte === 'prendre') {
      const { erreur } = await prendreDossierAction(id);
      annoncer(erreur ? { texte: erreur, erreur: true } : { texte: 'Le dossier est pour toi.' });
    } else if (bouton.sorte === 'etape') {
      const { erreur, avant } = await changerEtapeAction(id, bouton.etape);
      if (erreur) annoncer({ texte: erreur, erreur: true });
      else annoncer({ texte: `Étape ${LIBELLES_ETAPE[bouton.etape]}.`, annuler: avant ? async () => { await changerEtapeAction(id, avant); } : undefined });
    } else if (bouton.sorte === 'clore') {
      const { erreur } = await cloreDossierAction(id, 'termine');
      if (erreur) annoncer({ texte: erreur, erreur: true });
      else annoncer({ texte: 'Dossier clos.', annuler: async () => { await rouvrirDossierAction(id); } });
    } else {
      const { erreur } = await rouvrirDossierAction(id);
      annoncer(erreur ? { texte: erreur, erreur: true } : { texte: 'Dossier rouvert.' });
    }
  });
  return (
    <button type="button" onClick={agir} disabled={enCours} className={`bouton ${bouton.sorte === 'rouvrir' ? 'bouton-secondaire' : 'bouton-principal'} ${petit ? 'bouton-petit' : ''}`}>
      {enCours ? 'Un instant…' : bouton.libelle}
    </button>
  );
}
