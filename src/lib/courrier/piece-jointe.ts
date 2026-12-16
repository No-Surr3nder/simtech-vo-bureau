import 'server-only';
import { simpleParser } from 'mailparser';
import { envServeur } from '@/lib/env';
import type { Membre } from '@/lib/membres/courant';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { lireMailEntier } from './imap';
import { lireConversation } from './lecture';
import { nomDeFichierSur, piecesVisibles, TAILLE_MAX_DIRECTE, TAILLE_MAX_PIECE, type PieceDecodee } from './piece-format';
import type { Mail } from './types';

export interface PieceLue { mail: Mail; nom: string; type: string; contenu: Buffer }

/**
 * Une pièce jointe d'un mail, lue dans la boîte à la demande (rien n'est gardé ni touché dans la
 * boîte). Le mail est lu avec la connexion de la personne : la base refuse ce qu'elle ne peut pas
 * voir. Une boîte perso ne s'ouvre que pour son propriétaire.
 */
/** La pièce, si elle est déjà rangée dans un dossier (lu avec la connexion de la personne). */
export async function fichierRange(mailId: string, index: number): Promise<{ fichier: string; dossier: string } | null> {
  const lu = await lireConversation(mailId);
  const mail = lu?.fil.find((m) => m.id === mailId) ?? lu?.mail;
  const piece = mail?.pieces[index];
  if (!mail || !piece) return null;
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('fichiers_dossier').select('id, dossier, piece, nom_fichier').eq('mail', mailId);
  const fichiers = (data ?? []) as { id: string; dossier: string; piece: number | null; nom_fichier: string }[];
  const trouve = fichiers.find((f) => f.piece === index) ?? fichiers.find((f) => f.piece === null && f.nom_fichier === nomDeFichierSur(piece.nom));
  return trouve ? { fichier: trouve.id, dossier: trouve.dossier } : null;
}

export async function lirePieceJointe(moi: Membre, mailId: string, index: number, pour: 'ouvrir' | 'ranger' = 'ranger'): Promise<PieceLue | { erreur: string; statut: number }> {
  const lu = await lireConversation(mailId);
  if (!lu) return { erreur: 'Ce mail n’existe plus, ou tu n’y as pas accès.', statut: 404 };
  const mail = lu.fil.find((m) => m.id === mailId) ?? lu.mail;
  const piece = mail.pieces[index];
  if (!piece) return { erreur: 'Cette pièce jointe n’existe pas.', statut: 404 };
  if (piece.taille > TAILLE_MAX_PIECE) return { erreur: 'Pièce trop lourde pour l’appli (25 Mo au plus) : ouvre-la dans la boîte mail.', statut: 413 };
  if (pour === 'ouvrir' && piece.taille > TAILLE_MAX_DIRECTE) return { erreur: 'Pièce lourde : range-la dans le dossier pour l’ouvrir.', statut: 413 };

  // Un mail arrivé sans identifiant (rare) ne se retrouve pas dans la boîte : le relevé lui en a donné un.
  if (mail.messageId.startsWith('<releve-')) return { erreur: 'Ce mail n’a pas d’identifiant : ouvre la pièce dans la boîte mail.', statut: 409 };

  const env = envServeur();
  let compte: { utilisateur: string; motDePasse: string } | null = null;
  if (mail.boite) {
    if (mail.boite.id !== moi.id) return { erreur: `La pièce est dans la boîte de ${mail.boite.prenom} : demande-lui de la ranger dans le dossier.`, statut: 403 };
    const { data } = await supabaseAdmin().rpc('acces_boite', { p_membre: moi.id });
    const acces = (data as { adresse: string; mot_de_passe: string }[] | null)?.[0];
    if (!acces) return { erreur: 'Ta boîte n’est plus branchée : rebranche-la dans Réglages.', statut: 409 };
    compte = { utilisateur: acces.adresse, motDePasse: acces.mot_de_passe };
  } else if (env.smtpUtilisateur && env.smtpMotDePasse) {
    compte = { utilisateur: env.smtpUtilisateur, motDePasse: env.smtpMotDePasse };
  }
  if (!compte) return { erreur: 'La boîte de l’asso n’est pas réglée.', statut: 503 };

  const source = await lireMailEntier({ hote: env.imapHote, port: env.imapPort, ...compte }, mail.messageId, mail.sortant);
  if (!source) return { erreur: 'Le mail n’est plus dans la boîte : il a peut-être été supprimé.', statut: 404 };
  const decode = await simpleParser(source, { skipTextToHtml: true, skipImageLinks: true });
  // La pièce à ce rang, si son nom concorde ; sinon celle qui porte ce nom (un mail lu en partie au relevé).
  const visibles = piecesVisibles(decode.attachments as unknown as PieceDecodee[]);
  const memeNom = (p?: PieceDecodee) => !!p && nomDeFichierSur(p.filename) === nomDeFichierSur(piece.nom);
  const trouvee = memeNom(visibles[index]) ? visibles[index] : visibles.find(memeNom) ?? visibles[index];
  if (!trouvee) return { erreur: 'Cette pièce jointe n’est plus dans le mail.', statut: 404 };
  return { mail, nom: piece.nom, type: trouvee.contentType || piece.type || 'application/octet-stream', contenu: trouvee.content };
}
