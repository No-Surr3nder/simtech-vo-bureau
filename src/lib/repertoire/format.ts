import { sansAccent } from '@/lib/recherche/texte';
import { CATEGORIES, type Categorie, type Personne } from './types';

/** « Capitaine Paul Martin ». */
export function nomComplet(p: Pick<Personne, 'grade' | 'prenom' | 'nom'>): string {
  return [p.grade, p.prenom, p.nom].filter(Boolean).join(' ');
}

/** Où elle travaille : son client, sinon sa structure. */
export function structure(p: Pick<Personne, 'client' | 'organisme'>): string | null {
  return p.client?.nom ?? p.organisme ?? null;
}

/** « Responsable formation · Marque » : ce qu'on lit sous le nom. */
export function sousTitre(p: Pick<Personne, 'fonction' | 'client' | 'organisme'>): string {
  return [p.fonction, structure(p)].filter(Boolean).join(' · ');
}

/** Deux lettres pour la pastille : « PM » ; une seule si pas de prénom. */
export function initiales(p: Pick<Personne, 'prenom' | 'nom'>): string {
  const lettre = (t: string | null) => (t?.trim().match(/\p{L}|\d/u)?.[0] ?? '').toUpperCase();
  return (lettre(p.prenom) + lettre(p.nom)) || '?';
}

/** La lettre de rangement, par le nom de famille : « É » range en « E », le reste en « # ». */
export function lettreDeRangement(p: Pick<Personne, 'nom'>): string {
  const l = sansAccent(p.nom.trim()).charAt(0).toUpperCase();
  return /[A-Z]/.test(l) ? l : '#';
}

/** Le texte où l'on cherche : nom, grade, fonction, structure, adresse. */
function texteCherche(p: Personne): string {
  return sansAccent([p.grade, p.prenom, p.nom, p.fonction, structure(p), p.email].filter(Boolean).join(' '));
}

/** Les personnes qui répondent à la saisie (tous les mots) et à la catégorie choisie. */
export function filtrer(personnes: Personne[], q: string, categorie: Categorie | 'toutes'): Personne[] {
  const mots = sansAccent(q).split(/\s+/).filter(Boolean);
  return personnes.filter((p) => (categorie === 'toutes' || p.categorie === categorie) && mots.every((m) => texteCherche(p).includes(m)));
}

/** Combien dans chaque catégorie (celles à zéro ne s'affichent pas). */
export function compterParCategorie(personnes: Personne[]): Record<Categorie, number> {
  const n = Object.fromEntries(CATEGORIES.map((c) => [c, 0])) as Record<Categorie, number>;
  for (const p of personnes) n[p.categorie] += 1;
  return n;
}

/** Rangées par lettre, dans l'ordre : nom, puis prénom ; « # » à la fin. */
export function rangerParLettre(personnes: Personne[]): { lettre: string; personnes: Personne[] }[] {
  const tri = new Intl.Collator('fr', { sensitivity: 'base' });
  const triees = [...personnes].sort((a, b) => tri.compare(a.nom, b.nom) || tri.compare(a.prenom ?? '', b.prenom ?? ''));
  const groupes = new Map<string, Personne[]>();
  for (const p of triees) {
    const l = lettreDeRangement(p);
    groupes.set(l, [...(groupes.get(l) ?? []), p]);
  }
  return [...groupes.entries()]
    .sort(([a], [b]) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)))
    .map(([lettre, liste]) => ({ lettre, personnes: liste }));
}

/** Une valeur de fiche vCard : on échappe \ , ; et les retours à la ligne. */
function echapperVcard(texte: string): string {
  return texte.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\;');
}

/**
 * La fiche à enregistrer dans les contacts du téléphone (vCard 3.0, lignes en CRLF). Sans la note :
 * elle reste au bureau.
 */
export function vcard(p: Personne): string {
  const lignes = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${echapperVcard(p.nom)};${echapperVcard(p.prenom ?? '')};;${echapperVcard(p.grade ?? '')};`,
    `FN:${echapperVcard(nomComplet(p))}`,
  ];
  const org = structure(p);
  if (org) lignes.push(`ORG:${echapperVcard(org)}`);
  if (p.fonction) lignes.push(`TITLE:${echapperVcard(p.fonction)}`);
  if (p.email) lignes.push(`EMAIL;TYPE=INTERNET,WORK:${echapperVcard(p.email)}`);
  if (p.telephone) lignes.push(`TEL;TYPE=WORK,VOICE:${echapperVcard(p.telephone)}`);
  lignes.push('END:VCARD');
  return `${lignes.join('\r\n')}\r\n`;
}

/** « paul-martin.vcf » : lettres simples, sans accent. */
export function nomFichierVcard(p: Pick<Personne, 'prenom' | 'nom'>): string {
  const base = sansAccent([p.prenom, p.nom].filter(Boolean).join(' ')).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${base || 'contact'}.vcf`;
}
