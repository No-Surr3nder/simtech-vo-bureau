import { LIBELLES_UNITE, type LigneSaisie, type Prestation } from './types';

const EUROS = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NOMBRE = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

/** « 6 150,00 € », avec une espace insécable classique (lisible partout, PDF compris) ; « −150,00 € » avec un vrai signe moins. */
export const euros = (n: number) => EUROS.format(n).replace(/[  ]/g, ' ').replace(/^-/, '−');
export const nombre = (n: number) => NOMBRE.format(n).replace(/[  ]/g, ' ');
const arrondi = (n: number) => Math.round(n * 100) / 100;

/** La quantité facturée : stagiaires × jours pour une formation, sinon la quantité tapée. */
export function quantite(l: Pick<LigneSaisie, 'unite' | 'stagiaires' | 'jours' | 'quantite'>): number {
  if (l.unite === 'stagiaire_jour' && l.stagiaires && l.jours) return l.stagiaires * l.jours;
  return l.quantite > 0 ? l.quantite : 1;
}

/**
 * Le prix d'une ligne, comme le calcule la base (enregistrer_devis) : saisi à la main, ou celui
 * du catalogue si la VO est en place chez le client. Sinon rien : un prix ne s'invente pas.
 */
export function prixDeLigne(l: Pick<LigneSaisie, 'code' | 'prixSaisi' | 'prix'>, catalogue: Map<string, Prestation>, voEnPlace: boolean | null): number | null {
  const presta = l.code ? catalogue.get(l.code) : undefined;
  if (l.prixSaisi || !presta) return l.prix;
  return voEnPlace === true ? presta.prix : null;
}

export const montant = (q: number, prix: number | null) => (prix === null ? null : arrondi(q * prix));

/** Le total, ou null tant qu'une ligne n'a pas de prix (ou qu'il n'y a aucune ligne). */
export function totalDevis(lignes: { quantite: number; prix: number | null }[]): number | null {
  if (lignes.length === 0 || lignes.some((l) => l.prix === null)) return null;
  return arrondi(lignes.reduce((t, l) => t + arrondi(l.quantite * (l.prix ?? 0)), 0));
}

/** « 8 stagiaires × 3 jours », « 2 nuitées », « 1 séance ». */
export function detailQuantite(l: Pick<LigneSaisie, 'unite' | 'stagiaires' | 'jours' | 'quantite'>): string {
  if (l.unite === 'stagiaire_jour' && l.stagiaires && l.jours) {
    return `${l.stagiaires} stagiaire${l.stagiaires > 1 ? 's' : ''} × ${l.jours} jour${l.jours > 1 ? 's' : ''}`;
  }
  const q = quantite(l);
  const [un, plusieurs] = LIBELLES_UNITE[l.unite];
  return `${nombre(q)} ${q > 1 ? plusieurs : un}`;
}

/** Une ligne neuve à partir du catalogue (ou une ligne libre). */
export function nouvelleLigne(presta?: Prestation): LigneSaisie {
  if (!presta) return { code: null, libelle: '', detail: '', unite: 'forfait', stagiaires: null, jours: null, quantite: 1, prixSaisi: true, prix: null };
  const formation = presta.unite === 'stagiaire_jour';
  return {
    code: presta.code, libelle: presta.libelle, detail: '', unite: presta.unite,
    stagiaires: null, jours: formation ? joursParDefaut(presta.libelle) : null,
    quantite: 1, prixSaisi: false, prix: null,
  };
}

/** « (3 jours, FOAD préalable) » → 3 : la durée écrite dans le libellé voté. */
export function joursParDefaut(libelle: string): number | null {
  const m = libelle.match(/\((\d+)\s*jours?\b/);
  return m ? Number(m[1]) : null;
}

/** Lit un prix tapé (« 1 250,50 », « 1250.5 ») ; null s'il est vide ou faux. */
export function lirePrix(texte: string): number | null {
  const net = texte.replace(/[\s  €]/g, '').replace(',', '.');
  if (net === '' || !/^\d+(\.\d{1,2})?$/.test(net)) return null;
  const n = Number(net);
  return Number.isFinite(n) && n <= 999_999 ? n : null;
}
