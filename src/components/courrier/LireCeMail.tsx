'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { Icone } from '@/components/Icone';
import { gestesDeLecture } from '@/lib/assistant/lecture-liens';
import type { LectureAffichee } from '@/lib/assistant/lecture-schema';

const cle = (id: string) => `lecture:${id}`;
const lire = (id: string): string | null => { try { return sessionStorage.getItem(cle(id)); } catch { return null; } };
const garder = (id: string, valeur: LectureAffichee | null) => {
  try {
    if (valeur) sessionStorage.setItem(cle(id), JSON.stringify(valeur));
    else sessionStorage.removeItem(cle(id));
  } catch { /* navigation privée : la lecture vit le temps de la page */ }
};
const rien = () => () => {};

const NATURES: Record<LectureAffichee['lecture']['nature'], string> = {
  demande_formation: 'Demande de formation', demande_tarif: 'Demande de tarif', question: 'Question', administratif: 'Administratif', partenariat: 'Partenariat', autre: 'Autre',
};

/**
 * « Lire ce mail » : à la demande seulement (un appel, compté dans le plafond), l'assistant tire du
 * mail la personne, la demande et la suite à donner, et propose des formulaires préremplis. Rien
 * n'est créé sans un clic. La lecture reste sur cet onglet : la rouvrir ne coûte rien.
 */
export function LireCeMail({ id }: { id: string }) {
  const garde = useSyncExternalStore(rien, () => lire(id), () => null);
  const [lu, setLu] = useState<LectureAffichee | null>(null);
  const [etat, setEtat] = useState<'rien' | 'lecture' | 'erreur'>('rien');
  const [erreur, setErreur] = useState<string | null>(null);
  const lecture = lu ?? (garde ? (JSON.parse(garde) as LectureAffichee) : null);

  const lancer = async () => {
    setEtat('lecture');
    setErreur(null);
    try {
      const r = await fetch('/assistant/lecture', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mail: id }) });
      const corps = (await r.json()) as { resultat?: LectureAffichee; erreur?: string };
      if (!corps.resultat) throw new Error(corps.erreur ?? 'L’assistant ne répond pas pour l’instant.');
      garder(id, corps.resultat);
      setLu(corps.resultat);
      setEtat('rien');
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'L’assistant ne répond pas pour l’instant.');
      setEtat('erreur');
    }
  };

  if (!lecture) {
    return (
      <div className="mb-5">
        <button type="button" className="bouton-ia w-full justify-center" onClick={lancer} disabled={etat === 'lecture'} aria-busy={etat === 'lecture'}>
          {etat === 'lecture' ? <><span className="recherche-roue" aria-hidden="true" /> L’assistant lit le mail…</> : <><span className="ia">IA</span> Lire ce mail</>}
        </button>
        {etat === 'erreur'
          ? <p className="erreur-ia mt-2" role="alert">{erreur}</p>
          : <p className="aide mt-1.5">Il propose la fiche, le dossier, la date, la tâche. Rien n’est créé sans toi.</p>}
      </div>
    );
  }

  const x = lecture.lecture;
  const gestes = gestesDeLecture(lecture);
  const demande = [x.demande.formation, x.demande.stagiaires ? `${x.demande.stagiaires} stagiaire${x.demande.stagiaires > 1 ? 's' : ''}` : null, x.demande.periode, x.demande.lieu].filter(Boolean);
  return (
    <section className="carte lecture-ia mb-5" aria-label="Ce que l’assistant a lu">
      <p className="lecture-ia-titre"><span className="ia">IA</span> {NATURES[x.nature]}</p>
      <p className="lecture-ia-resume">{x.resume}</p>
      {demande.length > 0 && <p className="lecture-ia-demande">{demande.join(' · ')}</p>}
      {gestes.length > 0 && (
        <ul className="lecture-ia-gestes">
          {gestes.map((g) => (
            <li key={g.cle}>
              <Link href={g.lien} className={`geste-ia${g.existe ? ' geste-ia-existe' : ''}`}>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{g.libelle}</span>
                  {g.detail && <span className="line-clamp-2 block text-[13px] text-doux">{g.detail}</span>}
                </span>
                <Icone nom="fleche" className="size-4 flex-none text-doux" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="aide mt-2">Chaque formulaire s’ouvre rempli : relis avant d’enregistrer. <button type="button" className="lien-discret" onClick={() => { garder(id, null); setLu(null); void lancer(); }}>Relire</button></p>
    </section>
  );
}
