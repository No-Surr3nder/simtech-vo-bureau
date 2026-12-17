import type { Ecriture, LigneCompta, Poste, SoldeCompte } from './types';

/** Arrondi au centime (les sommes de nombres à virgule dérivent). */
export const centimes = (n: number) => Math.round(n * 100) / 100 + 0;
const classe = (compte: string) => compte.charAt(0);
const tri = (a: string, b: string) => a.localeCompare(b, 'fr', { numeric: false });

/** La balance : débit, crédit et solde (débit − crédit) de chaque compte mouvementé, par numéro. */
export function balance(lignes: LigneCompta[], libelles: Map<string, string>): SoldeCompte[] {
  const parCompte = new Map<string, { debit: number; credit: number }>();
  for (const l of lignes) {
    const s = parCompte.get(l.compte) ?? { debit: 0, credit: 0 };
    s.debit += l.debit;
    s.credit += l.credit;
    parCompte.set(l.compte, s);
  }
  return [...parCompte.entries()]
    .map(([compte, s]) => ({ compte, libelle: libelles.get(compte) ?? compte, debit: centimes(s.debit), credit: centimes(s.credit), solde: centimes(s.debit - s.credit) }))
    .sort((a, b) => tri(a.compte, b.compte));
}

export interface Resultat { charges: Poste[]; produits: Poste[]; totalCharges: number; totalProduits: number; resultat: number }

/** Le compte de résultat : les charges (classe 6) et les produits (classe 7) ; résultat = produits − charges. */
export function compteDeResultat(soldes: SoldeCompte[]): Resultat {
  const charges = soldes.filter((s) => classe(s.compte) === '6' && s.solde !== 0).map((s) => ({ compte: s.compte, libelle: s.libelle, montant: s.solde }));
  const produits = soldes.filter((s) => classe(s.compte) === '7' && s.solde !== 0).map((s) => ({ compte: s.compte, libelle: s.libelle, montant: centimes(-s.solde) }));
  const totalCharges = centimes(charges.reduce((t, p) => t + p.montant, 0));
  const totalProduits = centimes(produits.reduce((t, p) => t + p.montant, 0));
  return { charges, produits, totalCharges, totalProduits, resultat: centimes(totalProduits - totalCharges) };
}

export interface Bilan { actif: Poste[]; passif: Poste[]; totalActif: number; totalPassif: number }

/**
 * Le bilan simplifié : chaque compte de bilan (classes 1 à 5) va à l'actif s'il est débiteur, au passif s'il est
 * créditeur ; le résultat de l'exercice rejoint les fonds propres. `anterieur` : les soldes des exercices
 * précédents pas encore reportés (aucun à-nouveau), avec leur résultat cumulé.
 */
export function bilan(soldes: SoldeCompte[], resultat: number, anterieur?: { soldes: SoldeCompte[]; resultat: number }): Bilan {
  const parCompte = new Map<string, SoldeCompte>();
  for (const s of [...(anterieur?.soldes ?? []), ...soldes]) {
    if (!['1', '2', '3', '4', '5'].includes(classe(s.compte))) continue;
    const deja = parCompte.get(s.compte);
    parCompte.set(s.compte, deja ? { ...deja, solde: centimes(deja.solde + s.solde) } : s);
  }
  const comptes = [...parCompte.values()].filter((s) => s.solde !== 0).sort((a, b) => tri(a.compte, b.compte));
  const actif = comptes.filter((s) => s.solde > 0).map((s) => ({ compte: s.compte, libelle: s.libelle, montant: s.solde }));
  const passif = comptes.filter((s) => s.solde < 0).map((s) => ({ compte: s.compte, libelle: s.libelle, montant: centimes(-s.solde) }));
  const fondsPropres: Poste[] = [];
  if (anterieur && anterieur.resultat !== 0) {
    fondsPropres.push({ compte: anterieur.resultat > 0 ? '110' : '119', libelle: 'Résultats des exercices précédents (non reportés)', montant: anterieur.resultat });
  }
  fondsPropres.push({ compte: resultat >= 0 ? '120' : '129', libelle: resultat >= 0 ? 'Résultat de l’exercice (excédent)' : 'Résultat de l’exercice (déficit)', montant: resultat });
  // Les fonds propres (classe 1) en tête du passif, le résultat juste après eux.
  const capitaux = passif.filter((p) => classe(p.compte) === '1');
  const dettes = passif.filter((p) => classe(p.compte) !== '1');
  const passifComplet = [...capitaux, ...fondsPropres, ...dettes];
  return {
    actif, passif: passifComplet,
    totalActif: centimes(actif.reduce((t, p) => t + p.montant, 0)),
    totalPassif: centimes(passifComplet.reduce((t, p) => t + p.montant, 0)),
  };
}

const soldeDe = (soldes: SoldeCompte[], prefixe: string) => centimes(soldes.filter((s) => s.compte.startsWith(prefixe)).reduce((t, s) => t + s.solde, 0));

/** L'essentiel de l'exercice, en phrases courtes. */
export function resume(soldes: SoldeCompte[], r: Resultat) {
  const clients = soldeDe(soldes, '411');
  const membres = soldeDe(soldes, '467');
  return {
    produits: r.totalProduits, charges: r.totalCharges, resultat: r.resultat,
    banque: soldeDe(soldes, '512'),
    aEncaisser: Math.max(0, clients),
    duAuxMembres: Math.max(0, centimes(-membres)),
    dons: centimes(-soldeDe(soldes, '754')),
  };
}

/** Les écritures et leurs lignes, par numéro ; seulement d'un journal si on le donne. */
export function ecritures(lignes: LigneCompta[], journal?: string): Ecriture[] {
  const parId = new Map<string, Ecriture>();
  for (const l of lignes) {
    if (journal && l.journal !== journal) continue;
    const e = parId.get(l.ecriture) ?? {
      id: l.ecriture, numero: l.numero, journal: l.journal, le: l.le, libelle: l.libelleEcriture, pieceRef: l.pieceRef,
      annulee: l.annulee, contrepassation: l.contrepassation, lignes: [],
    };
    e.lignes.push(l);
    parId.set(l.ecriture, e);
  }
  const liste = [...parId.values()].sort((a, b) => a.numero - b.numero);
  for (const e of liste) e.lignes.sort((a, b) => a.ordre - b.ordre);
  return liste;
}

/** Le grand livre d'un compte : ses lignes dans l'ordre, avec le solde qui court. */
export function grandLivre(lignes: LigneCompta[], compte: string): (LigneCompta & { cumul: number })[] {
  let cumul = 0;
  return lignes
    .filter((l) => l.compte === compte)
    .sort((a, b) => a.le.localeCompare(b.le) || a.numero - b.numero || a.ordre - b.ordre)
    .map((l) => {
      cumul = centimes(cumul + l.debit - l.credit);
      return { ...l, cumul };
    });
}

/** Les contrôles d'un logiciel de compta : tout est équilibré, la numérotation n'a pas de trou. */
export function controles(lignes: LigneCompta[], dernierNumero: number) {
  const debit = centimes(lignes.reduce((t, l) => t + l.debit, 0));
  const credit = centimes(lignes.reduce((t, l) => t + l.credit, 0));
  const numeros = new Set(lignes.map((l) => l.numero));
  const manquants: number[] = [];
  for (let n = 1; n <= dernierNumero; n++) if (!numeros.has(n)) manquants.push(n);
  return { debit, credit, equilibre: debit === credit, sansTrou: manquants.length === 0, manquants: manquants.slice(0, 10), ecritures: numeros.size };
}
