/**
 * Le fichier de calendrier (iCalendar, RFC 5545) que lit le téléphone : heures de Paris,
 * lignes en CRLF, coupées à 75 octets, textes échappés.
 */
export interface LigneFlux {
  uid: string;
  sorte: string;
  titre: string;
  jour: string;
  jour_fin: string | null;
  heure_debut: string | null;
  heure_fin: string | null;
  lieu: string | null;
  note: string | null;
  a_confirmer: boolean;
  annule: boolean;
  maj_le: string;
}

const FUSEAU_PARIS = [
  'BEGIN:VTIMEZONE', 'TZID:Europe/Paris',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE',
];

export function echapper(texte: string): string {
  return texte.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Coupe une ligne à 75 octets (UTF-8), sans casser un caractère ; la suite commence par une espace. */
export function plier(ligne: string): string {
  const octets = new TextEncoder();
  if (octets.encode(ligne).length <= 75) return ligne;
  const morceaux: string[] = [];
  let courant = '';
  let taille = 0;
  for (const caractere of ligne) {
    const t = octets.encode(caractere).length;
    const limite = morceaux.length === 0 ? 75 : 74;
    if (taille + t > limite) {
      morceaux.push(courant);
      courant = '';
      taille = 0;
    }
    courant += caractere;
    taille += t;
  }
  morceaux.push(courant);
  return morceaux.join('\r\n ');
}

const jourIcs = (iso: string) => iso.replaceAll('-', '');
const heureIcs = (h: string) => h.slice(0, 5).replace(':', '') + '00';
const instantIcs = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const lendemain = (iso: string) => new Date(new Date(`${iso}T12:00:00Z`).getTime() + 86_400_000).toISOString().slice(0, 10);

function evenement(l: LigneFlux, base: string): string[] {
  const id = l.uid.replace(/^(evenement|tache)-/, '');
  const lien = l.uid.startsWith('tache-') ? `${base}/taches/${id}` : `${base}/agenda/${id}`;
  const lignes = ['BEGIN:VEVENT', `UID:${l.uid}@bureau.simtech-vo.fr`, `DTSTAMP:${instantIcs(new Date(l.maj_le))}`, `LAST-MODIFIED:${instantIcs(new Date(l.maj_le))}`];
  const titre = `${l.annule ? 'Annulé : ' : ''}${l.titre}${l.a_confirmer ? ' (à confirmer)' : ''}`;
  lignes.push(`SUMMARY:${echapper(titre)}`);
  if (l.heure_debut) {
    lignes.push(`DTSTART;TZID=Europe/Paris:${jourIcs(l.jour)}T${heureIcs(l.heure_debut)}`);
    if (l.heure_fin) lignes.push(`DTEND;TZID=Europe/Paris:${jourIcs(l.jour_fin ?? l.jour)}T${heureIcs(l.heure_fin)}`);
    else if (l.jour_fin) lignes.push(`DTEND;TZID=Europe/Paris:${jourIcs(l.jour_fin)}T235900`);
    else lignes.push('DURATION:PT1H');
  } else {
    lignes.push(`DTSTART;VALUE=DATE:${jourIcs(l.jour)}`, `DTEND;VALUE=DATE:${jourIcs(lendemain(l.jour_fin ?? l.jour))}`);
  }
  if (l.lieu) lignes.push(`LOCATION:${echapper(l.lieu)}`);
  const description = [l.note, `Dans le Bureau : ${lien}`].filter(Boolean).join('\n\n');
  lignes.push(`DESCRIPTION:${echapper(description)}`, `URL:${lien}`);
  lignes.push(`STATUS:${l.annule ? 'CANCELLED' : l.a_confirmer ? 'TENTATIVE' : 'CONFIRMED'}`);
  // Une absence ou une échéance ne bloque pas l'agenda de la personne.
  lignes.push(`TRANSP:${l.sorte === 'absence' || l.sorte === 'echeance' ? 'TRANSPARENT' : 'OPAQUE'}`);
  lignes.push('END:VEVENT');
  return lignes;
}

export function genererIcs(lignes: LigneFlux[], base = 'https://bureau.simtech-vo.fr'): string {
  const tout = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SimTech-VO//Bureau//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Bureau SimTech-VO', 'X-WR-TIMEZONE:Europe/Paris', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
    ...FUSEAU_PARIS,
    ...lignes.flatMap((l) => evenement(l, base)),
    'END:VCALENDAR',
  ];
  return tout.map(plier).join('\r\n') + '\r\n';
}
