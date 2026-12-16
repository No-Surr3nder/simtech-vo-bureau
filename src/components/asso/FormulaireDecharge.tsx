'use client';

import { useState } from 'react';
import { useFormulaire } from '@/components/useFormulaire';
import Link from 'next/link';
import { Icone } from '@/components/Icone';
import { modifierDechargeAction, type EtatFormulaire } from '@/lib/asso/actions';

let suivant = 0;
const cle = () => `article-${++suivant}`;

/** Corriger le texte de la décharge : articles (titre et texte) et encadré. */
export function FormulaireDecharge({ articles, encadre }: { articles: [string, string][]; encadre: string }) {
  const [etat, envoyer, enCours] = useFormulaire<EtatFormulaire>(modifierDechargeAction, {});
  const [liste, setListe] = useState(() => articles.map(([titre, texte]) => ({ cle: cle(), titre, texte })));
  return (
    <form onSubmit={envoyer} className="formulaire-tache">
      <p className="aide">
        Les mots entre accolades, comme {'{assureur}'} et {'{police}'}, se remplacent par les réglages de l’asso. Enregistrer repasse le texte en projet : il faudra le revalider. Les devis déjà validés gardent leur version.
      </p>
      <ol className="grid gap-4">
        {liste.map((a, i) => (
          <li key={a.cle} className="carte grid gap-2 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[13px] font-bold text-or">{String(i + 1).padStart(2, '0')}</span>
              {liste.length > 1 && (
                <button type="button" className="ls-retirer" aria-label={`Retirer l’article ${i + 1}`} onClick={() => setListe((l) => l.filter((x) => x.cle !== a.cle))}>
                  <Icone nom="croix" className="size-3.5" />
                </button>
              )}
            </div>
            <input name="titre" defaultValue={a.titre} maxLength={80} required className="champ font-semibold" aria-label={`Titre de l’article ${i + 1}`} />
            <textarea name="texte" defaultValue={a.texte} maxLength={900} required rows={4} className="champ" aria-label={`Texte de l’article ${i + 1}`} />
          </li>
        ))}
      </ol>
      {liste.length < 12 && (
        <button type="button" className="bouton bouton-secondaire justify-self-start" onClick={() => setListe((l) => [...l, { cle: cle(), titre: '', texte: '' }])}>+ Ajouter un article</button>
      )}
      <label className="grid gap-1.5">
        <span className="etiquette">Encadré, en bas de la décharge</span>
        <textarea name="encadre" defaultValue={encadre} maxLength={400} rows={3} className="champ" />
      </label>
      {etat.erreur && <p role="alert" className="erreur">{etat.erreur}</p>}
      <div className="actions-formulaire">
        <button type="submit" className="bouton bouton-principal" disabled={enCours}>{enCours ? 'Un instant…' : 'Enregistrer le texte'}</button>
        <Link href="/reglages/asso#decharge" className="bouton bouton-secondaire">Annuler</Link>
      </div>
    </form>
  );
}
