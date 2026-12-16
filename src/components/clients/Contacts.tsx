'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAnnonce } from '@/components/Annonces';
import { useFormulaire } from '@/components/useFormulaire';
import { restaurerFicheAction } from '@/lib/repertoire/actions';
import { enregistrerContactAction, retirerContactAction, type EtatFormulaire } from '@/lib/dossiers/actions';
import type { Contact } from '@/lib/dossiers/types';
import { Icone } from '@/components/Icone';

/** Les personnes à qui on écrit chez le client : ajouter, corriger, retirer, sur place. */
export function Contacts({ client, contacts }: { client: string; contacts: Contact[] }) {
  const [edition, setEdition] = useState<string | null>(null);
  return (
    <>
      <ul className="liste">
        {contacts.length === 0 && edition !== 'nouveau' && <li className="ligne text-doux">Personne pour l’instant.</li>}
        {contacts.map((c) => edition === c.id ? (
          <li key={c.id} className="p-4"><FormulaireContact client={client} contact={c} fermer={() => setEdition(null)} /></li>
        ) : (
          <li key={c.id} className="ligne items-start">
            <span className="min-w-0 flex-1">
              <Link href={`/repertoire/${c.id}`} className="block font-semibold">{[c.grade, c.prenom, c.nom].filter(Boolean).join(' ')}</Link>
              {c.fonction && <span className="block text-sm text-doux">{c.fonction}</span>}
              <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
                {c.email && <Link href={`/courrier/nouveau?a=${encodeURIComponent(c.email)}`} className="lien-detail" title="Lui écrire depuis l’appli">{c.email}</Link>}
                {c.telephone && <a href={`tel:${c.telephone.replace(/[^0-9+]/g, '')}`} className="lien-detail">{c.telephone}</a>}
              </span>
            </span>
            <button type="button" className="lien-discret" onClick={() => setEdition(c.id)}>Modifier</button>
          </li>
        ))}
        {edition === 'nouveau' && <li className="p-4"><FormulaireContact client={client} fermer={() => setEdition(null)} /></li>}
      </ul>
      {edition !== 'nouveau' && <button type="button" className="bouton bouton-secondaire bouton-petit mt-3" onClick={() => setEdition('nouveau')}><Icone nom="ajouter" className="size-4" />Ajouter une personne</button>}
    </>
  );
}

/** Les grades les plus courants, proposés à la saisie (on peut taper autre chose). */
const GRADES = ['Sapeur', 'Caporal', 'Caporal-chef', 'Sergent', 'Sergent-chef', 'Adjudant', 'Adjudant-chef', 'Lieutenant', 'Capitaine', 'Commandant', 'Lieutenant-colonel', 'Colonel', 'Contrôleur général'];
export function ListeGrades() {
  return <datalist id="grades-pompiers">{GRADES.map((g) => <option key={g} value={g} />)}</datalist>;
}

function FormulaireContact({ client, contact, fermer }: { client: string; contact?: Contact; fermer: () => void }) {
  const annoncer = useAnnonce();
  // Retirer d'un geste : « Annuler » remet la personne telle quelle.
  const retirer = async (c: Contact) => {
    const r = await retirerContactAction(c.id);
    if (r.erreur || !r.fiche) {
      annoncer({ texte: r.erreur ?? 'Ça n’a pas marché. Réessaie dans un instant.', erreur: true });
      return;
    }
    const fiche = r.fiche;
    fermer();
    annoncer({
      texte: `Fiche de ${[c.prenom, c.nom].filter(Boolean).join(' ') || 'la personne'} retirée.`,
      annuler: async () => {
        const remise = await restaurerFicheAction(fiche);
        if (remise.erreur) annoncer({ texte: remise.erreur, erreur: true });
      },
    });
  };
  const [etat, envoyer, enCours] = useFormulaire<EtatFormulaire>(async (avant, form) => {
    const resultat = await enregistrerContactAction(avant, form);
    if (!resultat.erreur) fermer();
    return resultat;
  }, {}, { vider: true });
  return (
    <form onSubmit={envoyer} className="grid gap-3">
      <input type="hidden" name="client" value={client} />
      {contact && <input type="hidden" name="id" value={contact.id} />}
      <div className="deux-champs">
        <input name="prenom" maxLength={60} defaultValue={contact?.prenom ?? ''} placeholder="Prénom" aria-label="Prénom" className="champ" autoComplete="off" autoFocus />
        <input name="nom" required maxLength={80} defaultValue={contact?.nom ?? ''} placeholder="Nom" aria-label="Nom" className="champ" autoComplete="off" />
      </div>
      <input name="grade" maxLength={60} defaultValue={contact?.grade ?? ''} placeholder="Grade, facultatif (Capitaine, Commandant…)" aria-label="Grade" className="champ" autoComplete="off" list="grades-pompiers" />
      <ListeGrades />
      <input name="fonction" maxLength={120} defaultValue={contact?.fonction ?? ''} placeholder="Fonction (chef de groupement, CTD…)" aria-label="Fonction" className="champ" autoComplete="off" />
      <div className="deux-champs">
        <input name="email" type="email" maxLength={200} defaultValue={contact?.email ?? ''} placeholder="Adresse e-mail" aria-label="Adresse e-mail" className="champ" autoComplete="off" />
        <input name="telephone" type="tel" maxLength={30} defaultValue={contact?.telephone ?? ''} placeholder="Téléphone" aria-label="Téléphone" className="champ" autoComplete="off" />
      </div>
      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="bouton bouton-principal bouton-petit" disabled={enCours}>{enCours ? '…' : contact ? 'Enregistrer' : 'Ajouter'}</button>
        <button type="button" className="lien-discret" onClick={fermer}>Annuler</button>
        {contact && (
          <button type="button" className="lien-discret ml-auto text-[var(--rouge)]" onClick={() => retirer(contact)}>
            Retirer cette personne
          </button>
        )}
      </div>
    </form>
  );
}
