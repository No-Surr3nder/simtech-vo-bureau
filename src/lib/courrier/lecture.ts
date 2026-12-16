import 'server-only';
import { supabaseServeur } from '@/lib/supabase/serveur';
import type { Personne } from '@/lib/taches/types';
import type { EtatMail, Mail, PieceMail } from './types';

const CHAMPS = 'id, message_id, fil, sortant, de_nom, de_adresse, a, cc, cci, objet, recu_le, texte, pieces, publicite, reference, dossier, client, etat, pris_par, traite_par, traite_le, tache, envoye_par, boite';

interface Ligne {
  id: string; message_id: string; fil: string; sortant: boolean; de_nom: string | null; de_adresse: string; a: string[]; cc: string[] | null; cci: string[] | null; objet: string;
  recu_le: string; texte: string; pieces: PieceMail[]; publicite: boolean; reference: string | null; dossier: string | null; client: string | null;
  etat: EtatMail; pris_par: string | null; traite_par: string | null; traite_le: string | null; tache: string | null; envoye_par: string | null; boite: string | null;
}

/** Les noms des membres, des dossiers et des clients des mails lus (une requête par table). */
async function assembler(lignes: Ligne[], { texteCourt = false } = {}): Promise<Mail[]> {
  if (lignes.length === 0) return [];
  const supabase = await supabaseServeur();
  const dossiers = [...new Set(lignes.map((l) => l.dossier).filter((d): d is string => !!d))];
  const clients = [...new Set(lignes.map((l) => l.client).filter((c): c is string => !!c))];
  const [membres, d, c] = await Promise.all([
    supabase.from('membres').select('id, prenom'),
    dossiers.length ? supabase.from('dossiers').select('id, titre').in('id', dossiers) : Promise.resolve({ data: [] as { id: string; titre: string }[] }),
    clients.length ? supabase.from('clients').select('id, nom').in('id', clients) : Promise.resolve({ data: [] as { id: string; nom: string }[] }),
  ]);
  const prenoms = new Map((membres.data ?? []).map((m) => [m.id as string, m.prenom as string]));
  const titres = new Map(((d.data ?? []) as { id: string; titre: string }[]).map((x) => [x.id, x.titre]));
  const noms = new Map(((c.data ?? []) as { id: string; nom: string }[]).map((x) => [x.id, x.nom]));
  const personne = (id: string | null): Personne | null => (id ? { id, prenom: prenoms.get(id) ?? 'Un ancien membre' } : null);
  return lignes.map((l) => ({
    id: l.id, messageId: l.message_id, fil: l.fil, sortant: l.sortant, deNom: l.de_nom, deAdresse: l.de_adresse, a: l.a ?? [], cc: l.cc ?? [], cci: l.cci ?? [], objet: l.objet,
    recuLe: l.recu_le, texte: texteCourt ? l.texte.slice(0, 300) : l.texte, pieces: Array.isArray(l.pieces) ? l.pieces : [], publicite: l.publicite,
    reference: l.reference, dossier: l.dossier && titres.has(l.dossier) ? { id: l.dossier, titre: titres.get(l.dossier)! } : null,
    client: l.client && noms.has(l.client) ? { id: l.client, nom: noms.get(l.client)! } : null,
    etat: l.etat, prisPar: personne(l.pris_par), traitePar: personne(l.traite_par), traiteLe: l.traite_le, tache: l.tache,
    envoyePar: personne(l.envoye_par), boite: personne(l.boite),
  }));
}

/**
 * Le courrier pour la liste : tout ce qui attend, et les 300 derniers mails. `boite` : vide pour
 * contact@, sinon ma boîte (la base ne montre une boîte perso qu'à son propriétaire). Un formateur
 * ne reçoit rien.
 */
export async function lireCourrier(boite: string | null = null): Promise<Mail[]> {
  const supabase = await supabaseServeur();
  const deLaBoite = () => {
    const q = supabase.from('mails').select(CHAMPS);
    return boite ? q.eq('boite', boite) : q.is('boite', null);
  };
  const [ouverts, recents] = await Promise.all([
    deLaBoite().in('etat', ['a_traiter', 'en_cours']).order('recu_le', { ascending: false }).limit(300),
    deLaBoite().order('recu_le', { ascending: false }).limit(300),
  ]);
  if (ouverts.error) throw new Error(`Lecture du courrier : ${ouverts.error.message}`);
  if (recents.error) throw new Error(`Lecture du courrier : ${recents.error.message}`);
  // Les fils des mails qui attendent, en entier : la conversation dit si on a déjà répondu.
  const fils = [...new Set(((ouverts.data ?? []) as unknown as Ligne[]).map((l) => l.fil))];
  const suite = fils.length ? await deLaBoite().in('fil', fils.slice(0, 200)).limit(600) : { data: [] };
  const parId = new Map<string, Ligne>();
  for (const l of [...(recents.data ?? []), ...(ouverts.data ?? []), ...(suite.data ?? [])] as unknown as Ligne[]) parId.set(l.id, l);
  return assembler([...parId.values()], { texteCourt: true });
}

/** Seulement ce qui attend (pour l'accueil) : les mails à traiter ou en cours, de contact@ ou de ma boîte. */
export async function lireCourrierEnCours(boite: string | null = null): Promise<Mail[]> {
  const supabase = await supabaseServeur();
  const requete = supabase.from('mails').select(CHAMPS).in('etat', ['a_traiter', 'en_cours']);
  const ouverts = await (boite ? requete.eq('boite', boite) : requete.is('boite', null)).order('recu_le', { ascending: false }).limit(200);
  if (ouverts.error) throw new Error(`Lecture du courrier : ${ouverts.error.message}`);
  return assembler((ouverts.data ?? []) as unknown as Ligne[], { texteCourt: true });
}

/** Un mail et toute sa conversation, du plus ancien au plus récent. */
export async function lireConversation(id: string): Promise<{ mail: Mail; fil: Mail[] } | null> {
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.from('mails').select(CHAMPS).eq('id', id).maybeSingle();
  if (error) throw new Error(`Lecture d’un mail : ${error.message}`);
  if (!data) return null;
  const ligne = data as unknown as Ligne;
  const memeBoite = supabase.from('mails').select(CHAMPS).eq('fil', ligne.fil);
  const { data: fil } = await (ligne.boite ? memeBoite.eq('boite', ligne.boite) : memeBoite.is('boite', null)).order('recu_le').limit(100);
  const mails = await assembler(((fil ?? []) as unknown as Ligne[]).length ? (fil as unknown as Ligne[]) : [ligne]);
  return { mail: mails.find((m) => m.id === id) ?? mails[mails.length - 1]!, fil: mails };
}

/** Les mails d'un dossier, pour son fil. */
export async function lireMailsDuDossier(dossier: string): Promise<Mail[]> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('mails').select(CHAMPS).eq('dossier', dossier).order('recu_le').limit(200);
  return assembler((data ?? []) as unknown as Ligne[], { texteCourt: true });
}

/** « Relevé il y a 3 min », ou ce qui ne va pas. Rien tant que le relevé n'a jamais tourné. */
export async function lireDernierReleve(): Promise<{ releveLe: string | null; erreur: string | null } | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.rpc('dernier_releve');
  const ligne = (data as { releve_le: string | null; erreur: string | null }[] | null)?.[0];
  return ligne ? { releveLe: ligne.releve_le, erreur: ligne.erreur } : null;
}

/** Les dossiers ouverts où ranger un mail. */
export async function lireDossiersOuverts(): Promise<{ id: string; titre: string; client: string | null }[]> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('dossiers').select('id, titre, client').is('clos_le', null).order('maj_le', { ascending: false }).limit(100);
  const lignes = (data ?? []) as { id: string; titre: string; client: string | null }[];
  const ids = [...new Set(lignes.map((l) => l.client).filter((c): c is string => !!c))];
  const { data: clients } = ids.length ? await supabase.from('clients').select('id, nom').in('id', ids) : { data: [] };
  const noms = new Map(((clients ?? []) as { id: string; nom: string }[]).map((c) => [c.id, c.nom]));
  return lignes.map((l) => ({ id: l.id, titre: l.titre, client: l.client ? noms.get(l.client) ?? null : null }));
}

/** Combien de conversations attendent (onglets « L'asso » et « Ma boîte »). */
export async function compterATraiter(boite: string | null = null): Promise<number> {
  const supabase = await supabaseServeur();
  const requete = supabase.from('mails').select('fil').eq('etat', 'a_traiter');
  const { data } = await (boite ? requete.eq('boite', boite) : requete.is('boite', null)).limit(500);
  return new Set(((data ?? []) as { fil: string }[]).map((m) => m.fil)).size;
}

/** Ma boîte branchée (l'adresse, pas le mot de passe), où en est son relevé, combien de mails repris. */
export async function lireMaBoite(moi: string): Promise<{ adresse: string; releveLe: string | null; erreur: string | null; mails: number } | null> {
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('boites').select('adresse').eq('membre', moi).maybeSingle();
  if (!data) return null;
  const [releve, mails] = await Promise.all([
    supabase.rpc('releve_de_ma_boite'),
    supabase.from('mails').select('id', { count: 'exact', head: true }).eq('boite', moi),
  ]);
  const r = (releve.data as { releve_le: string | null; erreur: string | null }[] | null)?.[0];
  return { adresse: data.adresse as string, releveLe: r?.releve_le ?? null, erreur: r?.erreur ?? null, mails: mails.count ?? 0 };
}
