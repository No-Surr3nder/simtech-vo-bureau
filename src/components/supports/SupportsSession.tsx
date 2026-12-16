'use client';

import { useState, useSyncExternalStore, useTransition } from 'react';
import { BoutonTelecharger } from '@/components/BoutonTelecharger';
import { Icone } from '@/components/Icone';
import { sorteFichier, tailleLisible } from '@/lib/supports/format';
import { abonner, cleHorsLigne, garder, oublier, versionGardee } from '@/lib/supports/hors-ligne';
import type { Support } from '@/lib/supports/types';

/** Les supports d'une session, pour l'équipe : les ouvrir, et les garder sur ce téléphone pour le terrain. */
export function SupportsSession({ supports }: { supports: Support[] }) {
  const versions = useSyncExternalStore(abonner, () => supports.map((s) => versionGardee(s.id)).join('|'), () => '');
  const morceaux = versions.split('|');
  const gardees = supports.map((_, i) => morceaux[i] ?? '');
  const aJour = (i: number) => gardees[i] === supports[i].majLe;
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const manquants = supports.filter((_, i) => !aJour(i));
  const toutGarder = () => demarrer(async () => {
    setErreur(null);
    try {
      for (const s of manquants) await garder(s);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Ça n’a pas marché. Réessaie avec du réseau.');
    }
  });

  return (
    <>
      <ul className="liste">
        {supports.map((s, i) => (
          <LigneSupport key={s.id} support={s} garde={gardees[i] !== ''} aJour={aJour(i)} />
        ))}
      </ul>
      {manquants.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" className="bouton bouton-principal" onClick={toutGarder} disabled={enCours}>
            {enCours ? 'Téléchargement…' : manquants.length === supports.length ? 'Tout garder sur ce téléphone' : `Garder les ${manquants.length} autres`}
          </button>
          <span className="text-sm text-doux">Pour les ouvrir sur place, même sans réseau.</span>
        </div>
      )}
      {manquants.length === 0 && supports.length > 0 && <p className="mt-2 text-sm text-doux">Tout est sur ce téléphone, même sans réseau.</p>}
      {erreur && <p role="alert" className="erreur mt-2">{erreur}</p>}
    </>
  );
}

function LigneSupport({ support: s, garde, aJour }: { support: Support; garde: boolean; aJour: boolean }) {
  const [enCours, demarrer] = useTransition();
  return (
    <li className="ligne">
      <span className="icone-support" aria-hidden="true"><Icone nom="document" /></span>
      <a href={garde ? cleHorsLigne(s.id) : `/supports/${s.id}`} className="min-w-0 flex-1" target="_blank" rel="noopener">
        <span className="block truncate font-semibold">{s.titre}</span>
        <span className="block text-sm text-doux">
          {sorteFichier(s.nomFichier, s.typeMime)} · {tailleLisible(s.taille)}
          {garde && aJour && <span className="sur-telephone"> · sur ce téléphone</span>}
          {garde && !aJour && <span> · nouvelle version disponible</span>}
        </span>
      </a>
      {garde && aJour && (
        <button type="button" className="lien-discret" disabled={enCours} onClick={() => demarrer(() => oublier(s.id))}>Retirer du téléphone</button>
      )}
      {!garde && <BoutonTelecharger href={`/supports/${s.id}?telecharger`} nom={s.titre} />}
      {garde && !aJour && (
        <button type="button" className="lien-discret" disabled={enCours} onClick={() => demarrer(async () => { try { await garder(s); } catch { /* sans réseau : on réessaiera */ } })}>{enCours ? '…' : 'Mettre à jour'}</button>
      )}
    </li>
  );
}
