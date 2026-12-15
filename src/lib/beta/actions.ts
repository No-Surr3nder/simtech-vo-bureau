'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { exigerBureau } from '@/lib/membres/courant';
import { finProlongee, preparerInvitation } from './format';
import { BetaNonBranchee, sourceBeta } from './source';
import { PROLONGATION_JOURS, type Invitation } from './types';

export interface ResultatInvitation { erreur?: string; invitation?: Invitation }

const message = (e: unknown) => (e instanceof BetaNonBranchee ? 'La Bêta n’est pas branchée : il manque la clé de SimFlow dans Vercel.' : 'SimFlow ne répond pas. Réessaie dans un instant.');
const id = z.uuid();

/** Inviter un testeur : un lien personnel, valable pour son adresse. */
export async function inviterTesteurAction(_: ResultatInvitation, form: FormData): Promise<ResultatInvitation> {
  const moi = await exigerBureau();
  const d = preparerInvitation({ label: String(form.get('label') ?? ''), email: String(form.get('email') ?? ''), duree: String(form.get('duree') ?? '15') });
  if (!d) return { erreur: 'Il faut un nom (120 signes au plus) et une adresse e-mail valide.' };
  try {
    const invitation = await sourceBeta().inviter(d, `${moi.prenom} (Bureau)`);
    refresh();
    return { invitation };
  } catch (e) {
    console.error('Bêta : invitation', e instanceof Error ? e.message : e);
    return { erreur: message(e) };
  }
}

export async function supprimerInvitationAction(invitation: string): Promise<{ erreur?: string }> {
  await exigerBureau();
  if (!id.safeParse(invitation).success) return { erreur: 'Invitation introuvable.' };
  try {
    await sourceBeta().supprimerInvitation(invitation);
    refresh();
    return {};
  } catch (e) {
    return { erreur: message(e) };
  }
}

/** « Prolonger 15 jours » (à partir d'aujourd'hui si la bêta est finie) ou « Arrêter » (fin maintenant). Le compte reste. */
export async function changerBetaAction(testeur: string, geste: 'prolonger' | 'arreter'): Promise<{ erreur?: string }> {
  await exigerBureau();
  if (!id.safeParse(testeur).success) return { erreur: 'Testeur introuvable.' };
  try {
    const source = sourceBeta();
    const t = (await source.testeurs()).find((x) => x.id === testeur);
    if (!t) return { erreur: 'Testeur introuvable.' };
    await source.changerFin(testeur, geste === 'prolonger' ? finProlongee(t.beta_until, PROLONGATION_JOURS) : new Date());
    refresh();
    return {};
  } catch (e) {
    return { erreur: message(e) };
  }
}
