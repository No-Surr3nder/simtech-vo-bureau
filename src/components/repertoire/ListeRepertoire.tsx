'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Icone } from '@/components/Icone';
import { compterParCategorie, filtrer, initiales, nomComplet, rangerParLettre, sousTitre } from '@/lib/repertoire/format';
import { CATEGORIES, LIBELLES_CATEGORIE, type Categorie, type Personne } from '@/lib/repertoire/types';

/** Le répertoire : chercher, filtrer par catégorie, et la liste rangée par lettre. */
export function ListeRepertoire({ personnes }: { personnes: Personne[] }) {
  const [q, setQ] = useState('');
  const [categorie, setCategorie] = useState<Categorie | 'toutes'>('toutes');
  const chemin = usePathname();
  const nombres = compterParCategorie(personnes);
  const groupes = rangerParLettre(filtrer(personnes, q, categorie));

  if (personnes.length === 0) {
    return (
      <p className="carte mt-5 p-4 text-doux">
        Ton répertoire est vide. Ajoute une personne : un collègue d’un autre SDIS, une marque, un partenaire, un journaliste…
        Les contacts des clients y arrivent tout seuls.
      </p>
    );
  }
  return (
    <>
      <label className="champ-recherche mt-4">
        <Icone nom="chercher" className="size-4 text-doux" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, structure, fonction…" aria-label="Chercher dans le répertoire" autoComplete="off" enterKeyHint="search" />
      </label>
      <div className="segment segment-defilant mt-3" role="group" aria-label="Quelle catégorie">
        <button type="button" aria-pressed={categorie === 'toutes'} onClick={() => setCategorie('toutes')}>
          Tous<span className="compte">{personnes.length}</span>
        </button>
        {CATEGORIES.filter((c) => nombres[c] > 0).map((c) => (
          <button key={c} type="button" aria-pressed={categorie === c} onClick={() => setCategorie(c)}>
            {LIBELLES_CATEGORIE[c].groupe}<span className="compte">{nombres[c]}</span>
          </button>
        ))}
      </div>
      {groupes.length === 0 ? (
        <p className="carte mt-4 p-4 text-doux">{q ? `Personne ne correspond à « ${q} ».` : 'Personne dans cette catégorie.'}</p>
      ) : (
        groupes.map((g) => (
          <section key={g.lettre} aria-label={g.lettre === '#' ? 'Autres' : `Lettre ${g.lettre}`}>
            <h2 className="lettre-repertoire">{g.lettre}</h2>
            <ul className="liste">
              {g.personnes.map((p) => (
                <li key={p.id}>
                  <Link href={`/repertoire/${p.id}`} className={`ligne ligne-personne ${chemin === `/repertoire/${p.id}` ? 'selectionnee' : ''}`}
                        aria-current={chemin === `/repertoire/${p.id}` ? 'page' : undefined}>
                    <span aria-hidden="true" className={`pastille-personne categorie-${p.categorie}`}>{initiales(p)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{nomComplet(p)}</span>
                      <span className="block truncate text-sm text-doux">{sousTitre(p) || LIBELLES_CATEGORIE[p.categorie].une}</span>
                    </span>
                    <Icone nom="chevron" className="size-4 text-[var(--chevron)]" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
