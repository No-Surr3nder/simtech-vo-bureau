'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { membreCourant } from '@/lib/membres/courant';
import { pousserApres } from '@/lib/notifications/pousser';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { ETAPES, type Etape } from './types';

export interface EtatFormulaire { erreur?: string }
export interface Resultat { erreur?: string; avant?: Etape }

const MESSAGES: Record<string, string> = {
  '42501': 'Seuls les membres qui suivent le dossier (ou un administrateur) peuvent faire ça.',
  BT001: 'Quelqu’un l’a pris juste avant toi.',
  P0002: 'Ce dossier n’existe plus.',
  '22023': 'Un dossier se confie à un membre du bureau qui a accès.',
  '23514': 'Vérifie les champs : un nom manque, ou un SIRET n’a pas 14 chiffres.',
  BT007: 'Il y a une pièce numérotée (devis, facture) : elle se garde 10 ans. Clos le dossier plutôt.',
};
const messageErreur = (code?: string) => (code && MESSAGES[code]) || 'Ça n’a pas marché. Réessaie dans un instant.';

const id = z.uuid();
const texte = (max: number) => z.string().trim().max(max);
const optionnel = (form: FormData, nom: string) => String(form.get(nom) ?? '').trim();

const schemaClient = z.object({
  nom: z.string().trim().min(1, 'Donne le nom du client (par exemple « SDIS 77 »).').max(160),
  service: texte(160), adresse: texte(300), code_postal: texte(10), ville: texte(120),
  siret: z.string().trim().refine((s) => s === '' || /^\d{14}$/.test(s.replace(/\s/g, '')), 'Un SIRET a 14 chiffres.'),
  note: texte(2000),
});

function lireClient(form: FormData, prefixe = '') {
  return schemaClient.safeParse({
    nom: optionnel(form, `${prefixe}nom`), service: optionnel(form, `${prefixe}service`), adresse: optionnel(form, `${prefixe}adresse`),
    code_postal: optionnel(form, `${prefixe}code_postal`), ville: optionnel(form, `${prefixe}ville`), siret: optionnel(form, `${prefixe}siret`),
    note: optionnel(form, `${prefixe}note`),
  });
}
const voEnPlace = (v: FormDataEntryValue | null) => (v === 'oui' ? true : v === 'non' ? false : null);

/** Nouveau dossier : une affaire (client existant ou nouveau) ou un projet du bureau. */
export async function creerDossierAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const moi = await membreCourant();
  if (!moi) return { erreur: 'Ta session a expiré. Reconnecte-toi.' };
  const sorte = form.get('sorte') === 'projet' ? 'projet' : 'affaire';
  const titre = z.string().trim().min(1, 'Dis en quelques mots de quoi il s’agit.').max(160).safeParse(optionnel(form, 'titre'));
  if (!titre.success) return { erreur: titre.error.issues[0]?.message };
  const note = texte(4000).safeParse(optionnel(form, 'note'));
  if (!note.success) return { erreur: 'La description fait 4 000 caractères au plus.' };
  const pour = String(form.get('pour') ?? 'moi');
  const membre = optionnel(form, 'membre');
  const responsable = pour === 'moi' ? moi.id : pour === 'membre' && id.safeParse(membre).success ? membre : null;
  if (pour === 'membre' && !responsable) return { erreur: 'Choisis le membre qui s’en occupe.' };

  const supabase = await supabaseServeur();
  let client: string | null = null;
  if (sorte === 'affaire') {
    const choisi = optionnel(form, 'client');
    if (choisi && choisi !== 'nouveau') {
      if (!id.safeParse(choisi).success) return { erreur: 'Ce client n’existe plus.' };
      client = choisi;
    } else {
      const lu = lireClient(form, 'client_');
      if (!lu.success) return { erreur: lu.error.issues[0]?.message };
      const { data, error } = await supabase.rpc('enregistrer_client', {
        p_id: null, p_nom: lu.data.nom, p_service: lu.data.service, p_adresse: lu.data.adresse, p_code_postal: lu.data.code_postal,
        p_ville: lu.data.ville, p_siret: lu.data.siret, p_personne_publique: form.get('client_prive') !== 'on',
        p_vo_en_place: voEnPlace(form.get('client_vo')), p_note: '',
      });
      if (error) {
        console.error('Nouveau client', error);
        return { erreur: messageErreur(error.code) };
      }
      client = data as string;
    }
  }
  const { data, error } = await supabase.rpc('creer_dossier', {
    p_sorte: sorte, p_titre: titre.data, p_client: client, p_responsable: responsable, p_note: note.data,
  });
  if (error) {
    console.error('Nouveau dossier', error);
    return { erreur: messageErreur(error.code) };
  }
  pousserApres();
  redirect(`/dossiers/${data as string}`);
}

export async function modifierDossierAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const dossier = id.safeParse(form.get('id'));
  if (!dossier.success) return { erreur: messageErreur('P0002') };
  const titre = z.string().trim().min(1, 'Le titre ne peut pas être vide.').max(160).safeParse(optionnel(form, 'titre'));
  if (!titre.success) return { erreur: titre.error.issues[0]?.message };
  const client = optionnel(form, 'client');
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('modifier_dossier', {
    p_id: dossier.data, p_titre: titre.data, p_client: id.safeParse(client).success ? client : null, p_note: optionnel(form, 'note').slice(0, 4000),
  });
  if (error) {
    console.error('Modification d’un dossier', error);
    return { erreur: messageErreur(error.code) };
  }
  redirect(`/dossiers/${dossier.data}`);
}

export async function prendreDossierAction(dossier: string): Promise<Resultat> {
  if (!id.safeParse(dossier).success) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('prendre_dossier', { p_id: dossier });
  refresh();
  return error ? { erreur: messageErreur(error.code) } : {};
}

/** Passe à une étape ; rend l'étape d'avant pour « Annuler ». */
export async function changerEtapeAction(dossier: string, etape: Etape): Promise<Resultat> {
  if (!id.safeParse(dossier).success || !ETAPES.includes(etape)) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('changer_etape_dossier', { p_id: dossier, p_etape: etape });
  if (error) {
    console.error('Étape d’un dossier', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return { avant: data as Etape };
}

export async function passerDossierAction(dossier: string, form: FormData): Promise<void> {
  const membre = String(form.get('membre') ?? '');
  if (!id.safeParse(dossier).success) return;
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('passer_dossier', { p_id: dossier, p_membre: id.safeParse(membre).success ? membre : null });
  if (error) console.error('Passer un dossier', error);
  else pousserApres();
  refresh();
}

export async function cloreDossierAction(dossier: string, issue: 'termine' | 'sans_suite'): Promise<Resultat> {
  if (!id.safeParse(dossier).success || !['termine', 'sans_suite'].includes(issue)) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('clore_dossier', { p_id: dossier, p_issue: issue });
  if (error) {
    console.error('Clore un dossier', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return {};
}

export async function rouvrirDossierAction(dossier: string): Promise<Resultat> {
  if (!id.safeParse(dossier).success) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('rouvrir_dossier', { p_id: dossier });
  if (error) {
    console.error('Rouvrir un dossier', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return {};
}

export async function ajouterNoteDossierAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const dossier = id.safeParse(form.get('id'));
  const contenu = z.string().trim().min(1).max(2000).safeParse(form.get('texte') ?? '');
  if (!dossier.success) return { erreur: messageErreur('P0002') };
  if (!contenu.success) return { erreur: 'Une note fait entre 1 et 2 000 caractères.' };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('ajouter_note_dossier', { p_id: dossier.data, p_texte: contenu.data });
  if (error) {
    console.error('Note sur un dossier', error);
    return { erreur: messageErreur(error.code) };
  }
  pousserApres();
  refresh();
  return {};
}

/** Créer ou corriger un client. */
export async function enregistrerClientAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const existant = optionnel(form, 'id');
  if (existant && !id.safeParse(existant).success) return { erreur: 'Ce client n’existe plus.' };
  const lu = lireClient(form);
  if (!lu.success) return { erreur: lu.error.issues[0]?.message };
  // À la création : le contact principal, s'il est donné (facultatif).
  const avecContact = !existant && optionnel(form, 'contact_nom') !== '';
  const contact = avecContact ? lireContact(form, 'contact_') : null;
  if (contact && !contact.success) return { erreur: contact.error.issues[0]?.message };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('enregistrer_client', {
    p_id: existant || null, p_nom: lu.data.nom, p_service: lu.data.service, p_adresse: lu.data.adresse, p_code_postal: lu.data.code_postal,
    p_ville: lu.data.ville, p_siret: lu.data.siret, p_personne_publique: form.get('prive') !== 'on',
    p_vo_en_place: voEnPlace(form.get('vo')), p_note: lu.data.note,
  });
  if (error) {
    console.error('Enregistrement d’un client', error);
    return { erreur: messageErreur(error.code) };
  }
  if (contact?.success) {
    const c = contact.data;
    const ajout = await supabase.rpc('enregistrer_contact', {
      p_id: null, p_client: data as string, p_prenom: c.prenom, p_nom: c.nom, p_fonction: c.fonction, p_email: c.email, p_telephone: c.telephone, p_grade: c.grade,
    });
    if (ajout.error) console.error('Contact principal d’un nouveau client', ajout.error);
  }
  redirect(`/clients/${data as string}`);
}

const schemaContact = z.object({
  prenom: texte(60), nom: z.string().trim().min(1, 'Donne au moins le nom.').max(80), grade: texte(60), fonction: texte(120),
  email: z.string().trim().toLowerCase().refine((e) => e === '' || z.email().safeParse(e).success, 'Cette adresse ne semble pas valide.'),
  telephone: z.string().trim().refine((t) => t === '' || /^[0-9 +().-]{6,30}$/.test(t), 'Ce numéro ne semble pas valide.'),
});

function lireContact(form: FormData, prefixe = '') {
  return schemaContact.safeParse({
    prenom: optionnel(form, `${prefixe}prenom`), nom: optionnel(form, `${prefixe}nom`), grade: optionnel(form, `${prefixe}grade`),
    fonction: optionnel(form, `${prefixe}fonction`), email: optionnel(form, `${prefixe}email`), telephone: optionnel(form, `${prefixe}telephone`),
  });
}

export async function enregistrerContactAction(_: EtatFormulaire, form: FormData): Promise<EtatFormulaire> {
  const client = id.safeParse(form.get('client'));
  if (!client.success) return { erreur: 'Ce client n’existe plus.' };
  const existant = optionnel(form, 'id');
  const lu = lireContact(form);
  if (!lu.success) return { erreur: lu.error.issues[0]?.message };
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('enregistrer_contact', {
    p_id: id.safeParse(existant).success ? existant : null, p_client: client.data, p_prenom: lu.data.prenom, p_nom: lu.data.nom,
    p_fonction: lu.data.fonction, p_email: lu.data.email, p_telephone: lu.data.telephone, p_grade: lu.data.grade,
  });
  if (error) {
    console.error('Enregistrement d’un contact', error);
    return { erreur: messageErreur(error.code) };
  }
  refresh();
  return {};
}

export async function retirerContactAction(contact: string): Promise<{ erreur?: string; fiche?: Record<string, unknown> }> {
  if (!id.safeParse(contact).success) return { erreur: 'Cette personne n’est plus là.' };
  const supabase = await supabaseServeur();
  const { data, error } = await supabase.rpc('retirer_contact', { p_id: contact });
  if (error) {
    console.error('Retrait d’un contact', error);
    return { erreur: error.code === 'P0002' ? 'Cette personne n’est plus là.' : messageErreur(error.code) };
  }
  refresh();
  return { fiche: data as Record<string, unknown> };
}

/** Le second membre du dossier (ou personne) : mêmes droits que le responsable, mêmes alertes. */
export async function choisirBinomeAction(dossier: string, form: FormData): Promise<void> {
  const membre = String(form.get('binome') ?? '');
  if (!id.safeParse(dossier).success) return;
  const supabase = await supabaseServeur();
  const { error } = await supabase.rpc('choisir_binome', { p_id: dossier, p_membre: id.safeParse(membre).success ? membre : null });
  if (error) console.error('Second membre d’un dossier', error);
  else pousserApres();
  refresh();
}

/** Supprimer un dossier d'essai (administrateur ; jamais avec une pièce numérotée). */
export async function supprimerDossierAction(dossier: string): Promise<Resultat> {
  if (!id.safeParse(dossier).success) return { erreur: messageErreur('P0002') };
  const supabase = await supabaseServeur();
  const fichiers = await cheminsDesFichiers(supabase, [dossier]);
  const { error } = await supabase.rpc('supprimer_dossier', { p_id: dossier });
  if (error) {
    console.error('Suppression d’un dossier', error);
    return { erreur: error.code === '42501' ? 'Seul un administrateur supprime un dossier.' : messageErreur(error.code) };
  }
  await effacerDuTiroir(supabase, fichiers);
  redirect('/dossiers');
}

type Client = Awaited<ReturnType<typeof supabaseServeur>>;

/** Les fichiers rangés de ces dossiers, à effacer du tiroir une fois les dossiers supprimés. */
async function cheminsDesFichiers(supabase: Client, dossiers: string[]): Promise<string[]> {
  if (dossiers.length === 0) return [];
  const { data } = await supabase.from('fichiers_dossier').select('chemin').in('dossier', dossiers);
  return (data ?? []).map((f) => f.chemin as string);
}

async function effacerDuTiroir(supabase: Client, chemins: string[]) {
  if (chemins.length === 0) return;
  const { error } = await supabase.storage.from('dossiers').remove(chemins);
  if (error) console.error('Effacement des fichiers d’un dossier supprimé', error.message);
}

/** Supprimer un client d'essai, ses contacts et ses dossiers (administrateur ; jamais avec une pièce numérotée). */
export async function supprimerClientAction(client: string): Promise<Resultat> {
  if (!id.safeParse(client).success) return { erreur: 'Ce client n’existe plus.' };
  const supabase = await supabaseServeur();
  const { data: sesDossiers } = await supabase.from('dossiers').select('id').eq('client', client);
  const fichiers = await cheminsDesFichiers(supabase, (sesDossiers ?? []).map((d) => d.id as string));
  const { error } = await supabase.rpc('supprimer_client', { p_id: client });
  if (error) {
    console.error('Suppression d’un client', error);
    return { erreur: error.code === '42501' ? 'Seul un administrateur supprime un client.' : error.code === 'P0002' ? 'Ce client n’existe plus.' : messageErreur(error.code) };
  }
  await effacerDuTiroir(supabase, fichiers);
  redirect('/clients');
}
