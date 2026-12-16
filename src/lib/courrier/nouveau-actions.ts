'use server';

import { randomUUID } from 'node:crypto';
import { refresh } from 'next/cache';
import { z } from 'zod';
import { adresseAsso } from '@/lib/mail';
import { membreCourant } from '@/lib/membres/courant';
import { estDuBureau } from '@/lib/roles';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { envoyerNouveau } from './envoi';
import { htmlNouveau, preparerNouveauMail, texteNouveau } from './nouveau';
import { lirePiecesJointes, type PieceJointe } from './pieces';
import { avecPieces, identifiantMessage } from './reponse';

export interface ResultatNouveau { erreur?: string; message?: string; avertissement?: string; lien?: string }

const id = z.uuid();

/**
 * Écrire un nouveau mail depuis l'appli : de contact@ (avec ton nom) ou de ta boîte, avec copie et copie
 * cachée, ta signature et les pièces du dossier. Il part par le serveur de mail de l'asso, se range dans
 * les envoyés de la boîte, et ouvre une conversation : la réponse y arrivera.
 */
export async function envoyerNouveauMailAction(d: {
  depuis: 'asso' | 'boite'; a: string[]; cc: string[]; cci: string[]; objet: string; texte: string;
  dossier: string | null; cles: string[]; signature: boolean;
}): Promise<ResultatNouveau> {
  const moi = await membreCourant();
  if (!moi || !estDuBureau(moi.role)) return { erreur: 'Le courrier est réservé au bureau.' };
  const n = preparerNouveauMail(d);
  if ('erreur' in n) return { erreur: n.erreur };
  const dossier = d.dossier && id.safeParse(d.dossier).success ? d.dossier : null;
  if (d.dossier && !dossier) return { erreur: 'Ce dossier n’existe plus.' };
  const perso = d.depuis === 'boite';

  let compte: { utilisateur: string; motDePasse: string } | undefined;
  if (perso) {
    const { data } = await supabaseAdmin().rpc('acces_boite', { p_membre: moi.id });
    const acces = (data as { adresse: string; mot_de_passe: string }[] | null)?.[0];
    if (!acces) return { erreur: 'Ta boîte n’est pas branchée : branche-la dans Réglages, ou écris depuis contact@.' };
    compte = { utilisateur: acces.adresse, motDePasse: acces.mot_de_passe };
  }
  const adresse = compte?.utilisateur ?? adresseAsso();
  if (!adresse) return { erreur: 'La boîte de l’asso n’est pas réglée : le mail ne peut pas partir.' };

  let pieces: PieceJointe[] = [];
  try {
    const lues = await lirePiecesJointes(Array.isArray(d.cles) ? d.cles.map(String) : [], dossier);
    if (!Array.isArray(lues)) return lues;
    pieces = lues;
  } catch (erreur) {
    console.error('Pièces d’un nouveau mail', erreur);
    return { erreur: 'Les pièces jointes n’ont pas pu être préparées. Rien n’est parti : réessaie dans un instant.' };
  }

  const supabase = await supabaseServeur();
  const signature = d.signature ? ((await supabase.rpc('ma_signature')).data as string | null) : null;
  const messageId = identifiantMessage(adresse, randomUUID());
  let rangee: boolean;
  try {
    ({ rangee } = await envoyerNouveau({
      nomExpediteur: `${moi.prenom} ${moi.nom} · SimTech-VO`, adresse, a: n.a, cc: n.cc, cci: n.cci, objet: n.objet,
      texte: texteNouveau(n.texte, signature), html: htmlNouveau(n.texte, signature), messageId,
      pieces: pieces.map((p) => ({ nom: p.nom, contenu: p.contenu, type: 'application/pdf' })), compte,
    }));
  } catch (erreur) {
    console.error('Nouveau mail non envoyé', erreur);
    return { erreur: 'Le mail n’est pas parti (serveur de mail). Ton texte est gardé : réessaie dans un instant.' };
  }

  // Une pièce jointe pour la première fois est envoyée : on le note, comme un envoi par le devis.
  const nonNotees: string[] = [];
  for (const p of pieces.filter((x) => x.premierEnvoi)) {
    const { error } = p.sorte === 'devis'
      ? await supabase.rpc('marquer_devis_envoye', { p_id: p.id, p_a: n.a[0] })
      : await supabase.rpc('marquer_facture_envoyee', { p_id: p.id, p_par: 'mail', p_a: n.a[0] });
    if (error) { console.error('Pièce jointe, envoi pas noté', error); nonNotees.push(p.libelle); }
  }
  const { data: idMail, error } = await supabase.rpc('noter_nouveau_mail', {
    p_perso: perso, p_message_id: messageId, p_de: adresse, p_a: n.a, p_cc: n.cc, p_cci: n.cci, p_objet: n.objet,
    p_texte: texteNouveau(n.texte, signature), p_pieces: pieces.map((p) => ({ nom: p.nom, type: 'application/pdf', taille: p.contenu.length })), p_dossier: dossier,
  });
  refresh();
  const avec = avecPieces(pieces.map((p) => p.libelle));
  const total = n.a.length + n.cc.length + n.cci.length;
  const message = `Mail envoyé${total > 1 ? ` à ${total} personnes` : ''}${avec ? ` ${avec}` : ''}. La réponse arrivera dans cette conversation.`;
  const lien = typeof idMail === 'string' ? `/${perso ? 'boite' : 'courrier'}/${idMail}` : undefined;
  if (nonNotees.length) return { message, lien, avertissement: `Mail parti, mais ${nonNotees.join(', ')} n’est pas noté envoyé : fais-le depuis la pièce.` };
  if (error) {
    console.error('Nouveau mail parti, pas noté', error);
    return { message, avertissement: 'Mail parti. Il apparaîtra dans le courrier dans quelques minutes.' };
  }
  return rangee ? { message, lien } : { message, lien, avertissement: 'Mail parti, mais pas rangé dans les envoyés de la boîte.' };
}

/** Ma signature : l'enregistrer (vide : l'effacer). La base vérifie qu'elle est sûre et que c'est bien la mienne. */
export async function enregistrerSignatureAction(html: string): Promise<{ erreur?: string }> {
  const moi = await membreCourant();
  if (!moi || !estDuBureau(moi.role)) return { erreur: 'Réservé au bureau.' };
  const { corpsDeSignature } = await import('./nouveau');
  const net = corpsDeSignature(String(html ?? ''));
  if (net.length > 20000) return { erreur: 'Signature trop longue (20 000 signes au plus).' };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('enregistrer_signature', { p_html: net });
  if (error) return { erreur: error.code === '22023' ? 'Signature refusée : du HTML simple seulement (texte, liens, image), sans script.' : 'Ça n’a pas marché. Réessaie dans un instant.' };
  refresh();
  return {};
}
