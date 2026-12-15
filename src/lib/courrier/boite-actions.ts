'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { envServeur } from '@/lib/env';
import { adresseAsso, transportSmtp } from '@/lib/mail';
import { membreCourant } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { testerConnexion } from './imap';

export interface EtatBoite { erreur?: string; branchee?: boolean }

const adresseValide = z.email();

/**
 * Brancher ma boîte prénom@ : l'appli essaie d'abord de lire (IMAP) et d'envoyer (SMTP) avec ce mot de
 * passe ; seulement si les deux marchent, la base le range dans son coffre. Le mot de passe ne
 * revient jamais à l'écran.
 */
export async function brancherBoiteAction(_: EtatBoite, form: FormData): Promise<EtatBoite> {
  const moi = await membreCourant();
  if (!moi || !estDuBureau(moi.role)) return { erreur: 'Ma boîte est réservée au bureau.' };
  const adresse = String(form.get('adresse') ?? '').trim().toLowerCase();
  const motDePasse = String(form.get('mot_de_passe') ?? '');
  if (!adresseValide.safeParse(adresse).success) return { erreur: 'Donne ton adresse complète (…@simtech-vo.fr).' };
  if (!motDePasse || motDePasse.length > 200) return { erreur: 'Donne le mot de passe de cette boîte.' };
  const asso = adresseAsso();
  const domaine = asso?.split('@')[1];
  if (asso && adresse === asso.toLowerCase()) return { erreur: 'C’est l’adresse de l’asso : ses mails sont déjà dans « L’asso ».' };
  if (domaine && !adresse.endsWith(`@${domaine.toLowerCase()}`)) return { erreur: `Branche ton adresse de l’asso (…@${domaine}).` };

  const env = envServeur();
  try {
    await testerConnexion({ hote: env.imapHote, port: env.imapPort, utilisateur: adresse, motDePasse });
  } catch {
    return { erreur: 'Infomaniak refuse cette adresse ou ce mot de passe. Vérifie-les, ou crée un mot de passe pour un appareil dans Infomaniak Mail.' };
  }
  try {
    await transportSmtp({ utilisateur: adresse, motDePasse }).verify();
  } catch {
    return { erreur: 'La boîte se lit, mais l’envoi est refusé. Vérifie le mot de passe dans Infomaniak Mail.' };
  }
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('brancher_boite', { p_adresse: adresse, p_mot_de_passe: motDePasse });
  if (error) {
    if (error.code === 'BT001') return { erreur: 'Cette adresse est déjà branchée par un autre membre.' };
    console.error('Brancher une boîte', error.code);
    return { erreur: 'La boîte n’a pas pu être branchée. Réessaie dans un instant.' };
  }
  refresh();
  return { branchee: true };
}

/** Débrancher : la boîte quitte l'appli (les mails partagés dans un dossier y restent), le mot de passe est effacé. */
export async function debrancherBoiteAction(): Promise<{ erreur?: string }> {
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('debrancher_boite');
  refresh();
  if (error) {
    console.error('Débrancher une boîte', error.code);
    return { erreur: 'La boîte n’a pas pu être débranchée. Réessaie dans un instant.' };
  }
  return {};
}
