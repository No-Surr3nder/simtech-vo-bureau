'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icone } from '@/components/Icone';
import { apercu, attente, compteurs, conversationsDeLaVue } from '@/lib/courrier/format';
import type { Conversation, VueCourrier } from '@/lib/courrier/types';
import { quandDansLaListe } from '@/lib/messages/format';

const VUES: { cle: VueCourrier; libelle: string }[] = [
  { cle: 'a_traiter', libelle: 'À traiter' },
  { cle: 'en_cours', libelle: 'En cours' },
  { cle: 'regles', libelle: 'Réglés' },
  { cle: 'ecartes', libelle: 'Écartés' },
];

const VIDES: Record<VueCourrier, string> = {
  a_traiter: 'Rien à traiter. Les nouveaux mails de contact@ arrivent ici.',
  en_cours: 'Personne ne s’occupe d’un mail en ce moment.',
  regles: 'Aucun mail réglé pour l’instant.',
  ecartes: 'Aucune publicité ni mail écarté.',
};

const initiales = (nom: string) => nom.replace(/[<>"@.].*$/, '').split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((m) => m[0]!.toUpperCase()).join('') || '@';

/** `perso` : ma boîte (prénom@) ; personne d'autre ne s'en occupe, donc pas de vue « En cours ». */
export function ListeCourrier({ conversations, moi, aujourdhui, base = '/courrier', perso = false }: { conversations: Conversation[]; moi: string; aujourdhui: string; base?: string; perso?: boolean }) {
  const [vue, setVue] = useState<VueCourrier>('a_traiter');
  const chemin = usePathname();
  const nombres = compteurs(conversations, moi);
  const liste = conversationsDeLaVue(conversations, vue, moi);
  return (
    <>
      <div className="segment segment-defilant mt-3" role="group" aria-label="Quels mails">
        {VUES.filter((v) => !perso || v.cle !== 'en_cours').map((v) => (
          <button key={v.cle} type="button" aria-pressed={vue === v.cle} onClick={() => setVue(v.cle)}>
            {v.libelle}{(v.cle === 'a_traiter' || v.cle === 'en_cours') && nombres[v.cle] > 0 && <span className="compte">{nombres[v.cle]}</span>}
          </button>
        ))}
      </div>
      {liste.length === 0
        ? <p className="carte mt-4 p-4 text-doux">{perso && vue === 'a_traiter' ? 'Rien à traiter dans ta boîte.' : VIDES[vue]}</p>
        : (
          <ul className="liste mt-4">
            {liste.map((c) => {
              const ouvert = chemin === `${base}/${c.id}`;
              const attend = c.etat === 'a_traiter' ? attente(c.attendDepuis, aujourdhui) : null;
              const qui = c.client?.nom ?? c.correspondant;
              return (
                <li key={c.fil} className={`ligne-fil ${ouvert ? 'selectionnee' : ''} ${c.etat === 'a_traiter' ? 'non-lu' : ''}`}>
                  <Link href={`${base}/${c.id}`} className="flex min-w-0 flex-1 items-start gap-3" aria-current={ouvert ? 'page' : undefined}>
                    <span className={`pastille-fil ${c.etat === 'a_traiter' ? 'a-traiter' : ''}`} aria-hidden="true">{initiales(qui)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <b className="truncate">{qui}{c.nombre > 1 && <span className="ml-1.5 text-[12.5px] font-medium text-doux">{c.nombre}</span>}</b>
                        <time className="shrink-0 text-[12.5px] text-doux" dateTime={c.dernier.recuLe}>{quandDansLaListe(c.dernier.recuLe, aujourdhui)}</time>
                      </span>
                      <span className="block truncate text-[14.5px] text-encre">{c.objet}</span>
                      <span className="apercu">{c.dernier.sortant ? 'Toi (contact@) : ' : ''}{apercu(c.dernier.texte, 160) || 'Pas de texte'}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12.5px] text-doux">
                        {c.etat === 'en_cours' && c.prisPar && <span className="font-semibold text-encre">{c.prisPar.id === moi ? 'Tu t’en occupes' : `${c.prisPar.prenom} s’en occupe`}</span>}
                        {attend && <span className="text-ambre">{attend}</span>}
                        {c.dossier && <span className="truncate">Dossier : {c.dossier.titre}</span>}
                        {c.dernier.pieces.length > 0 && <span className="inline-flex items-center gap-0.5"><Icone nom="trombone" className="size-3.5" />{c.dernier.pieces.length}</span>}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
    </>
  );
}
