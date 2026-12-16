import { lienInvitation, type Invitation, type LigneUsage, type UsageTesteur } from './types';

/** « SDIS_33 » → « SDIS 33 », comme l'affiche SimFlow. */
export const nomSdis = (id: string | null | undefined) => (id ?? '').replace(/_/g, ' ').trim();

/** Le message prêt à partager (WhatsApp, SMS, mail), avec l'adresse que le lien attend. */
export function messageInvitation(i: Pick<Invitation, 'label' | 'email' | 'token' | 'duration_days'>) {
  const prenom = i.label.trim().split(/\s+/)[0] || '';
  return `${prenom ? `Salut ${prenom} !` : 'Salut !'} Je t'invite à tester SimFlow, le simulateur de ventilation opérationnelle de SimTech-VO, pendant ${i.duration_days} jours. Crée ton compte (avec ton adresse ${i.email}) avec ce lien, l'accès s'ouvre tout de suite : ${lienInvitation(i.token)}`;
}

export type EtatInvitation = 'attente' | 'utilisee' | 'expiree';
export const etatInvitation = (i: Pick<Invitation, 'used_at' | 'expires_at'>, maintenant = new Date()): EtatInvitation =>
  i.used_at ? 'utilisee' : new Date(i.expires_at) < maintenant ? 'expiree' : 'attente';

/** Jours restants (arrondis au-dessus) ; zéro ou moins quand la bêta est finie. */
export const joursRestants = (finBeta: string, maintenant = new Date()) => Math.ceil((new Date(finBeta).getTime() - maintenant.getTime()) / 86_400_000);

/** Nouvelle fin : la plus tardive de (fin actuelle, maintenant), plus des jours. */
export const finProlongee = (actuelle: string | null, jours: number, maintenant = new Date()) =>
  new Date(Math.max(actuelle ? new Date(actuelle).getTime() : 0, maintenant.getTime()) + jours * 86_400_000);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function preparerInvitation(d: { label?: string; email?: string; duree?: string }): { label: string; email: string; duration_days: number } | null {
  const label = (d.label ?? '').trim();
  const email = (d.email ?? '').trim().toLowerCase().replace(/\s+/g, '');
  const duree = Number(d.duree ?? 15);
  if (!label || label.length > 120 || !EMAIL.test(email) || email.length > 200) return null;
  if (!Number.isInteger(duree) || duree < 1 || duree > 60) return null;
  return { label, email, duration_days: duree };
}

/** Par testeur : temps total, écran le plus utilisé, dernier jour d'activité. */
export function calculerUsage(lignes: LigneUsage[]): Record<string, UsageTesteur> {
  const r: Record<string, { minutes: number; ecrans: Map<string, number>; dernierJour: string | null }> = {};
  for (const l of lignes) {
    const t = (r[l.user_id] ??= { minutes: 0, ecrans: new Map(), dernierJour: null });
    t.minutes += l.minutes || 0;
    t.ecrans.set(l.screen, (t.ecrans.get(l.screen) ?? 0) + (l.minutes || 0));
    if (l.minutes > 0 && (!t.dernierJour || l.day > t.dernierJour)) t.dernierJour = l.day;
  }
  return Object.fromEntries(Object.entries(r).map(([id, t]) => [id, {
    minutes: t.minutes,
    ecran: [...t.ecrans].filter(([, m]) => m > 0).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    dernierJour: t.dernierJour,
  }]));
}

const ECRANS: Record<string, string> = {
  accueil: 'Accueil', bibliotheque: 'Bibliothèques', atelier: 'Atelier', simulation: 'Missions et défis',
  labo: 'Laboratoire', session: 'Élèves en cours', admin: 'Administration',
};
const JOUR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** « 2 h 10 sur SimFlow, surtout Laboratoire, hier » ; « Pas encore ouvert SimFlow ». */
export function texteUsage(u: UsageTesteur | undefined, aujourdhui: string): string {
  if (!u || u.minutes <= 0) return 'Pas encore utilisé SimFlow';
  const m = Math.round(u.minutes);
  const duree = m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
  const quand = u.dernierJour ? (() => {
    const ecart = Math.round((Date.parse(`${aujourdhui}T12:00:00Z`) - Date.parse(`${u.dernierJour}T12:00:00Z`)) / 86_400_000);
    return ecart <= 0 ? 'aujourd’hui' : ecart === 1 ? 'hier' : ecart < 7 ? `il y a ${ecart} jours` : `le ${JOUR.format(new Date(`${u.dernierJour}T12:00:00Z`))}`;
  })() : null;
  return [`${duree} sur SimFlow`, u.ecran ? `surtout ${ECRANS[u.ecran] ?? u.ecran}` : null, quand ? `dernière fois ${quand}` : null].filter(Boolean).join(' · ');
}
