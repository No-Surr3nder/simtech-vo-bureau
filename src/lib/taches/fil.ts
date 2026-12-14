import { jourEtMois } from './dates';
import { LIBELLES_ETAT, type EtatTache } from './types';

/** Une ligne du journal d'audit pour une tâche (colonnes de la table, avant et après). */
export interface LigneJournal {
  id: number;
  le: string;
  auteur: string | null;
  action: 'insert' | 'update' | 'delete';
  avant: Record<string, unknown> | null;
  apres: Record<string, unknown> | null;
}

export interface MotTache { id: string; le: string; auteur: string; texte: string }

export interface EvenementFil {
  cle: string;
  le: string;
  auteur: string | null;
  titre: string;
  texte?: string;
  mot: boolean;
  /** Où l'ouvrir (un mail du dossier, par exemple). */
  lien?: string;
}

/**
 * Le fil d'une tâche, en phrases : qui l'a créée, prise, passée, finie, et les mots laissés.
 * Tout vient du journal d'audit : rien n'est écrit deux fois.
 */
export function filDeTache(journal: LigneJournal[], mots: MotTache[], prenoms: Map<string, string>, moi: string, aujourdhui: string): EvenementFil[] {
  const nom = (id: unknown) => (typeof id === 'string' ? (id === moi ? 'toi' : prenoms.get(id) ?? 'un ancien membre') : '');
  const evenements: EvenementFil[] = [];

  for (const ligne of journal) {
    const estMoi = ligne.auteur === moi;
    const qui = estMoi ? 'Tu' : ligne.auteur ? prenoms.get(ligne.auteur) ?? 'Un ancien membre' : 'Quelqu’un';
    const a = estMoi ? 'as' : 'a';
    const ajouter = (titre: string, texte?: string, suffixe = '') =>
      evenements.push({ cle: `j${ligne.id}${suffixe}`, le: ligne.le, auteur: ligne.auteur, titre, texte, mot: false });

    if (ligne.action === 'insert') {
      const pour = ligne.apres?.responsable;
      ajouter(`${qui} ${a} créé la tâche`, pour ? `Pour ${nom(pour)}.` : 'À prendre.');
      continue;
    }
    if (ligne.action !== 'update' || !ligne.avant || !ligne.apres) continue;
    const { avant, apres } = ligne;

    if (avant.responsable !== apres.responsable) {
      if (!apres.responsable) ajouter(`${qui} l’${a} remise à prendre`, undefined, 'r');
      else if (!avant.responsable && apres.responsable === ligne.auteur) ajouter(`${qui} l’${a} prise`, undefined, 'r');
      else if (!avant.responsable) ajouter(`${qui} l’${a} confiée à ${nom(apres.responsable)}`, undefined, 'r');
      else ajouter(`${qui} l’${a} passée à ${nom(apres.responsable)}`, undefined, 'r');
    }
    if (avant.etat !== apres.etat) {
      const etat = apres.etat as EtatTache;
      if (etat === 'fini') ajouter(`${qui} l’${a} finie`, undefined, 'e');
      else if (avant.etat === 'fini') ajouter(`${qui} l’${a} rouverte`, `${LIBELLES_ETAT[etat]}.`, 'e');
      else if (etat === 'en_cours') ajouter(`${qui} l’${a} passée en cours`, undefined, 'e');
      else if (apres.responsable) ajouter(`${qui} l’${a} remise à faire`, undefined, 'e');
    }
    if (avant.echeance !== apres.echeance) {
      const date = typeof apres.echeance === 'string' ? `Pour le ${jourEtMois(apres.echeance, aujourdhui)}.` : 'Plus de date.';
      ajouter(`${qui} ${a} changé la date`, date, 'd');
    }
    if (avant.titre !== apres.titre) ajouter(`${qui} l’${a} renommée`, `« ${String(apres.titre)} »`, 't');
    if (avant.note !== apres.note) ajouter(`${qui} ${a} changé la note`, undefined, 'n');
  }

  for (const m of mots) {
    evenements.push({ cle: `m${m.id}`, le: m.le, auteur: m.auteur, titre: m.auteur === moi ? 'Toi' : prenoms.get(m.auteur) ?? 'Un ancien membre', texte: m.texte, mot: true });
  }
  return evenements.sort((x, y) => (x.le < y.le ? -1 : x.le > y.le ? 1 : 0));
}
