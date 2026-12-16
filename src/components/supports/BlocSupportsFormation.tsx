import { BoutonTelecharger } from '@/components/BoutonTelecharger';
import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { Icone } from '@/components/Icone';
import { delierSupportAction } from '@/lib/supports/actions';
import { sorteFichier, tailleLisible } from '@/lib/supports/format';
import type { Support } from '@/lib/supports/types';
import { ChoisirSupport } from './ChoisirSupport';
import { EnvoyerSupport } from './EnvoyerSupport';

/** Les supports d'une formation (bureau) : l'équipe les voit sur sa fiche et peut les garder sur son téléphone. */
export function BlocSupportsFormation({ evenement, choisis, bibliotheque, modifiable }: {
  evenement: string; choisis: Support[]; bibliotheque: Support[]; modifiable: boolean;
}) {
  const libres = bibliotheque.filter((s) => !choisis.some((c) => c.id === s.id));
  return (
    <>
      <TitreSection lien={{ href: '/documents', libelle: 'Bibliothèque' }}>Supports · {choisis.length}</TitreSection>
      {choisis.length > 0 ? (
        <ul className="liste">
          {choisis.map((s) => (
            <li key={s.id} className="ligne">
              <span className="icone-support" aria-hidden="true"><Icone nom="document" /></span>
              <a href={`/supports/${s.id}`} target="_blank" rel="noopener" className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{s.titre}</span>
                <span className="block text-sm text-doux">{sorteFichier(s.nomFichier, s.typeMime)} · {tailleLisible(s.taille)}</span>
              </a>
              <BoutonTelecharger href={`/supports/${s.id}?telecharger`} nom={s.titre} />
              {modifiable && (
                <form action={delierSupportAction.bind(null, evenement, s.id)}>
                  <button type="submit" className="lien-discret" aria-label={`Retirer ${s.titre} de cette formation`}>Retirer</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="carte p-4 text-doux">Aucun support pour cette formation. {libres.length === 0 && bibliotheque.length === 0 ? <>La <Link href="/documents" className="font-semibold text-encre">bibliothèque</Link> est vide : envoie le premier.</> : 'Choisis-en dans la bibliothèque.'}</p>
      )}
      {modifiable && (
        <div className="mt-3 grid gap-3">
          {libres.length > 0 && <ChoisirSupport evenement={evenement} supports={libres} />}
          <EnvoyerSupport evenement={evenement} libelle="Envoyer un nouveau fichier" />
        </div>
      )}
    </>
  );
}
