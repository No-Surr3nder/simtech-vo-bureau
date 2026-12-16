'use client';

import { Icone, type NomTrace } from '@/components/Icone';
import { blocsDeReponse, sourcesCitees, type Morceau } from '@/lib/assistant/rendu';
import type { Source } from '@/lib/assistant/types';

export interface Tour {
  question: string;
  reponse: string;
  sources: Source[];
  /** « Je regarde le dossier… » pendant qu'il cherche. */
  etape: string | null;
  etat: 'en_cours' | 'fini' | 'erreur';
  erreur?: string;
}

const ICONES: Partial<Record<Source['sorte'], NomTrace>> = {
  dossier: 'dossier', devis: 'document', facture: 'euro', avoir: 'euro', mail: 'enveloppe', client: 'client', contact: 'repertoire',
  tache: 'tache', evenement: 'agenda', message: 'message', discussion: 'message', membre: 'membres', session: 'formation', point: 'cloche', argent: 'euro',
};

/** La conversation avec l'assistant, dans la recherche : questions, réponses en direct, sources cliquables. */
export function ConversationAssistant({ tours, ouvrir }: { tours: Tour[]; ouvrir: (lien: string) => void }) {
  return (
    <div className="fil-ia" aria-live="polite">
      {tours.map((t, i) => {
        const citees = sourcesCitees(t.reponse, t.sources);
        return (
          <section key={i} className="tour-ia" aria-label={`Question : ${t.question}`}>
            <p className="bulle-question">{t.question}</p>
            {t.reponse && (
              <div className="reponse-ia">
                {blocsDeReponse(t.reponse, t.sources).map((b, j) => b.sorte === 'liste'
                  ? <ul key={j}>{b.elements.map((e, k) => <li key={k}><Ligne morceaux={e} ouvrir={ouvrir} /></li>)}</ul>
                  : <p key={j}><Ligne morceaux={b.morceaux} ouvrir={ouvrir} /></p>)}
              </div>
            )}
            {t.etat === 'en_cours' && (
              <p className="etape-ia" role="status"><span className="recherche-roue" aria-hidden="true" />{t.etape ?? 'Je réfléchis…'}</p>
            )}
            {t.etat === 'erreur' && <p className="erreur-ia" role="alert">{t.erreur}</p>}
            {t.etat === 'fini' && citees.length > 0 && (
              <div className="sources-ia">
                {citees.map((s, k) => (
                  <button key={s.id} type="button" className="source-ia" onClick={() => ouvrir(s.lien)}>
                    <span className="renvoi">{k + 1}</span>
                    <Icone nom={ICONES[s.sorte] ?? 'fleche'} className="size-4 flex-none text-doux" />
                    <span className="min-w-0 flex-1 truncate text-left">{s.titre}</span>
                    {s.detail && <small className="hidden truncate sm:inline">{s.detail}</small>}
                  </button>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

const PONCTUATION = /^[.,;:!?)»…]+/;

/** Une ligne de réponse. La ponctuation qui suit un renvoi reste collée à lui, jamais seule en début de ligne. */
function Ligne({ morceaux, ouvrir }: { morceaux: Morceau[]; ouvrir: (lien: string) => void }) {
  return (
    <>
      {morceaux.map((m, i) => {
        if (m.sorte === 'renvoi') {
          const suivant = morceaux[i + 1];
          const colle = suivant?.sorte === 'texte' ? PONCTUATION.exec(suivant.texte)?.[0] ?? '' : '';
          return (
            <span key={i} className="whitespace-nowrap">
              <button type="button" className="renvoi" title={m.source.titre} aria-label={`Source ${m.numero} : ${m.source.titre}`} onClick={() => ouvrir(m.source.lien)}>{m.numero}</button>
              {colle}
            </span>
          );
        }
        const precedent = morceaux[i - 1];
        const texte = precedent?.sorte === 'renvoi' ? m.texte.replace(PONCTUATION, '') : m.texte;
        if (!texte) return null;
        return m.gras ? <b key={i}>{texte}</b> : <span key={i}>{texte}</span>;
      })}
    </>
  );
}
