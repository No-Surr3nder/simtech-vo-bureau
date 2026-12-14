const JOUR = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });

/** « Lundi 14 décembre », à l'heure de Paris. */
export function dateDuJour(maintenant = new Date()): string {
  const texte = JOUR.format(maintenant);
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

export function initiale(prenom: string): string {
  return (prenom.trim().charAt(0) || '?').toUpperCase();
}
