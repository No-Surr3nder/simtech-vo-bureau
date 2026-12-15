import { lienInvitation, type Invitation } from './types';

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
