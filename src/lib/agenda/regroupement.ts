import type { PointARegler } from '@/lib/accueil/phrase';
import { ajouterJours, ecartJours, jourEtMois } from '@/lib/taches/dates';
import type { Tache } from '@/lib/taches/types';
import { horaire, jourLong, lundiDe, moisEtAnnee } from './format';
import type { Evenement, Presence, SorteEvenement } from './types';

/** Une ligne de l'agenda : un événement, ou l'échéance d'une tâche. */
export interface ElementAgenda {
  cle: string;
  sorte: SorteEvenement | 'echeance';
  jour: string;
  jourFin: string | null;
  titre: string;
  sous: string;
  href: string;
  annule: boolean;
  aConfirmer: boolean;
  /** Pour ranger dans la journée : les événements à l'heure, puis ceux de la journée, puis les échéances. */
  heure: string | null;
}

export interface Periode { titre: string; sous?: string; elements: ElementAgenda[] }

function sousEvenement(e: Evenement, presences: Presence[], moi: string, aujourdhui: string): string {
  const morceaux: string[] = [];
  if (e.annule) morceaux.push('Annulé');
  if (e.sorte === 'absence') {
    morceaux.push(e.jourFin ? `Jusqu’au ${jourEtMois(e.jourFin, aujourdhui)}` : 'Toute la journée');
    return morceaux.join(' · ');
  }
  const h = horaire(e);
  if (h) morceaux.push(h);
  if (e.lieu) morceaux.push(/^https?:\/\//i.test(e.lieu) ? 'en visio' : e.lieu);
  if (e.sorte === 'formation' && e.trajet) morceaux.push(`${Math.round(e.trajet.km)} km`);
  if (e.aConfirmer) morceaux.push('à confirmer');
  const reponses = presences.filter((p) => p.evenement === e.id);
  const mienne = reponses.find((p) => p.membre === moi);
  if (!e.annule) {
    if (mienne) morceaux.push(mienne.vient ? 'tu viens' : 'tu ne viens pas');
    else if (e.sorte === 'reunion') morceaux.push('tu viens ?');
  }
  return morceaux.join(' · ');
}

/** Les événements et les échéances à venir (ou en cours), du plus proche au plus lointain. */
export function elementsAVenir(evenements: Evenement[], taches: Tache[], presences: Presence[], moi: string, aujourdhui: string): ElementAgenda[] {
  const venir = (fin: string) => ecartJours(aujourdhui, fin) >= 0;
  const elements: ElementAgenda[] = [
    ...evenements.filter((e) => venir(e.jourFin ?? e.jour)).map((e) => ({
      cle: `e${e.id}`, sorte: e.sorte, jour: e.jour, jourFin: e.jourFin, titre: e.titre,
      sous: sousEvenement(e, presences, moi, aujourdhui), href: `/agenda/${e.id}`, annule: e.annule, aConfirmer: e.aConfirmer, heure: e.heureDebut,
    })),
    ...taches.filter((t) => t.etat !== 'fini' && t.echeance && venir(t.echeance)).map((t) => ({
      cle: `t${t.id}`, sorte: 'echeance' as const, jour: t.echeance!, jourFin: null, titre: t.titre,
      sous: !t.responsable ? 'Tâche à prendre' : t.responsable.id === moi ? 'Ta tâche' : `Tâche de ${t.responsable.prenom}`,
      href: `/taches/${t.id}`, annule: false, aConfirmer: false, heure: null,
    })),
  ];
  // Un événement commencé avant aujourd'hui (une absence) se range à aujourd'hui.
  const jourDeRangement = (e: ElementAgenda) => (ecartJours(aujourdhui, e.jour) < 0 ? aujourdhui : e.jour);
  const rang = (e: ElementAgenda) => (e.sorte === 'echeance' ? 'z' : e.heure ?? 'y');
  return elements.sort((a, b) => jourDeRangement(a).localeCompare(jourDeRangement(b)) || rang(a).localeCompare(rang(b)));
}

/** Cette semaine, la semaine prochaine, puis mois par mois. */
export function parPeriode(elements: ElementAgenda[], aujourdhui: string): Periode[] {
  const lundi = lundiDe(aujourdhui);
  const lundiSuivant = ajouterJours(lundi, 7);
  const lundiApres = ajouterJours(lundi, 14);
  const plage = (debut: string) => `${Number(debut.slice(8))} – ${jourEtMois(ajouterJours(debut, 6), aujourdhui)}`;
  const periodes: Periode[] = [];
  const ajouter = (titre: string, element: ElementAgenda, sous?: string) => {
    const derniere = periodes.at(-1);
    if (derniere?.titre === titre) derniere.elements.push(element);
    else periodes.push({ titre, sous, elements: [element] });
  };
  for (const e of elements) {
    const jour = ecartJours(aujourdhui, e.jour) < 0 ? aujourdhui : e.jour;
    if (jour < lundiSuivant) ajouter('Cette semaine', e, plage(lundi));
    else if (jour < lundiApres) ajouter('Semaine prochaine', e, plage(lundiSuivant));
    else ajouter(moisEtAnnee(jour), e);
  }
  return periodes;
}

/** Les réunions des deux prochaines semaines où tu n'as pas dit si tu viens. */
export function reponsesAttendues(evenements: Evenement[], presences: Presence[], moi: string, aujourdhui: string): Evenement[] {
  return evenements.filter((e) => e.sorte === 'reunion' && !e.annule
    && ecartJours(aujourdhui, e.jour) >= 0 && ecartJours(aujourdhui, e.jour) <= 14
    && !presences.some((p) => p.evenement === e.id && p.membre === moi));
}

export function pointsDeLAgenda(attendues: Evenement[], aujourdhui: string): PointARegler[] {
  return attendues.map((e) => ({ id: `presence:${e.id}`, titre: `Dire si tu viens : ${e.titre}`, detail: jourLong(e.jour, aujourdhui), pour: 'moi', echeance: e.jour }));
}
