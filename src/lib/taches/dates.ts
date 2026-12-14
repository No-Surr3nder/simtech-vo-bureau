/**
 * Dates des tâches, à l'heure de Paris. Une échéance est un jour (« 2026-12-18 »), sans heure :
 * on calcule en jours entiers, à midi UTC, pour ne jamais glisser d'un jour à l'autre.
 */
const ISO_PARIS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const JOUR_SEMAINE = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'UTC' });
const JOUR_MOIS = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const JOUR_MOIS_AN = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const JOUR_MS = 86_400_000;

const midi = (iso: string) => new Date(`${iso}T12:00:00Z`);
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Le jour d'aujourd'hui à Paris, au format « 2026-12-14 ». */
export function aujourdhuiParis(maintenant = new Date()): string {
  return ISO_PARIS.format(maintenant);
}

export function ajouterJours(iso: string, jours: number): string {
  return new Date(midi(iso).getTime() + jours * JOUR_MS).toISOString().slice(0, 10);
}

/** Nombre de jours de `de` à `a` (négatif si `a` est avant). */
export function ecartJours(de: string, a: string): number {
  return Math.round((midi(a).getTime() - midi(de).getTime()) / JOUR_MS);
}

/** « 18 décembre », ou « 18 décembre 2027 » si ce n'est pas l'année en cours. */
export function jourEtMois(iso: string, aujourdhui: string): string {
  return (iso.slice(0, 4) === aujourdhui.slice(0, 4) ? JOUR_MOIS : JOUR_MOIS_AN).format(midi(iso));
}

export interface LibelleEcheance { texte: string; retard: boolean }

/** L'échéance dite comme au bureau : « Aujourd'hui », « Demain », « Vendredi », « Le 18 janvier ». */
export function libelleEcheance(echeance: string, aujourdhui: string): LibelleEcheance {
  const ecart = ecartJours(aujourdhui, echeance);
  if (ecart < 0) return { texte: ecart === -1 ? 'En retard depuis hier' : `En retard de ${-ecart} jours`, retard: true };
  if (ecart === 0) return { texte: 'Aujourd’hui', retard: false };
  if (ecart === 1) return { texte: 'Demain', retard: false };
  if (ecart < 7) return { texte: majuscule(JOUR_SEMAINE.format(midi(echeance))), retard: false };
  return { texte: `Le ${jourEtMois(echeance, aujourdhui)}`, retard: false };
}

export interface DateRapide { cle: string; libelle: string; valeur: string }

/** Les choix rapides du formulaire : aujourd'hui, demain, et le prochain vendredi. */
export function datesRapides(aujourdhui: string): DateRapide[] {
  const jourSemaine = midi(aujourdhui).getUTCDay();
  let versVendredi = (5 - jourSemaine + 7) % 7;
  if (versVendredi < 2) versVendredi += 7;
  const vendredi = ajouterJours(aujourdhui, versVendredi);
  return [
    { cle: 'aujourdhui', libelle: 'Aujourd’hui', valeur: aujourdhui },
    { cle: 'demain', libelle: 'Demain', valeur: ajouterJours(aujourdhui, 1) },
    { cle: 'vendredi', libelle: versVendredi < 7 ? 'Vendredi' : `Vendredi ${Number(vendredi.slice(8))}`, valeur: vendredi },
  ];
}

const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;
export function estDateIso(texte: string): boolean {
  return DATE_ISO.test(texte) && !Number.isNaN(midi(texte).getTime()) && midi(texte).toISOString().startsWith(texte);
}
