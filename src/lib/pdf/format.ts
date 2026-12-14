const LONGUE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const LONGUE_JOUR = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const JOUR_MOIS = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const COURTE = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
const midi = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`);

/** « 14 décembre 2026 » */
export const dateLongue = (iso: string) => LONGUE.format(midi(iso));
/** « 14/12/2026 » */
export const dateCourte = (iso: string) => COURTE.format(midi(iso));

export function ajouterJours(iso: string, jours: number): string {
  const d = midi(iso);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}

/** Apostrophes typographiques : « l'exercice » → « l’exercice ». */
export const typo = (t: string) => t.replace(/'/g, '’');

/** « Le jeudi 21 janvier 2027 », « Du 21 au 23 janvier 2027 », « Du 30 janvier au 1 février 2027 ». */
export function datesFormation(jour: string, jourFin: string | null): string {
  if (!jourFin || jourFin === jour) return `Le ${LONGUE_JOUR.format(midi(jour))}`;
  const memeMois = jour.slice(0, 7) === jourFin.slice(0, 7);
  const memeAnnee = jour.slice(0, 4) === jourFin.slice(0, 4);
  const debut = memeMois ? String(Number(jour.slice(8, 10))) : memeAnnee ? JOUR_MOIS.format(midi(jour)) : LONGUE.format(midi(jour));
  return `Du ${debut} au ${LONGUE.format(midi(jourFin))}`;
}
