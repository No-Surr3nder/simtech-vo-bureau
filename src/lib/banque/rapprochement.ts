import type { FactureAEncaisser, Mouvement, Rapprochement } from './types';

const sansSigne = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * Les virements reçus qui semblent payer une facture envoyée. D'abord ceux qui citent le numéro
 * (« F-2026-003 », même écrit sans tirets), puis, s'il n'y a pas de doute, ceux qui n'ont que le
 * bon montant. Une facture et un virement ne servent qu'une fois. C'est une proposition : un membre
 * confirme d'un geste.
 */
export function rapprocher(mouvements: Mouvement[], factures: FactureAEncaisser[]): Rapprochement[] {
  const credits = mouvements.filter((m) => m.montant > 0);
  const resultat: Rapprochement[] = [];
  const facturesPrises = new Set<string>();
  const mouvementsPris = new Set<string>();
  const memeMontant = (f: FactureAEncaisser, m: Mouvement) => Math.abs(f.total - m.montant) < 0.005;
  const apresEnvoi = (f: FactureAEncaisser, m: Mouvement) => !f.envoyeeLe || m.le >= f.envoyeeLe.slice(0, 10);

  for (const f of factures) {
    const numero = sansSigne(f.numero);
    const m = credits.find((c) => !mouvementsPris.has(c.id) && memeMontant(f, c)
      && sansSigne(`${c.libelle} ${c.reference ?? ''} ${c.note ?? ''}`).includes(numero));
    if (m) {
      resultat.push({ facture: f.id, mouvement: m, certitude: 'reference' });
      facturesPrises.add(f.id);
      mouvementsPris.add(m.id);
    }
  }
  for (const f of factures) {
    if (facturesPrises.has(f.id)) continue;
    const candidats = credits.filter((c) => !mouvementsPris.has(c.id) && memeMontant(f, c) && apresEnvoi(f, c));
    // Deux factures du même montant, ou deux virements : on ne devine pas.
    const rivales = factures.filter((g) => !facturesPrises.has(g.id) && Math.abs(g.total - f.total) < 0.005);
    if (candidats.length === 1 && rivales.length === 1) {
      resultat.push({ facture: f.id, mouvement: candidats[0], certitude: 'montant' });
      mouvementsPris.add(candidats[0].id);
    }
  }
  return resultat;
}

/** En retard : l'échéance est passée. */
export const enRetard = (f: Pick<FactureAEncaisser, 'echeance'>, aujourdhui: string) => Boolean(f.echeance && f.echeance < aujourdhui);

/** « FR76 •••• 4321 » : l'IBAN sans le montrer en entier. */
export const ibanMasque = (iban: string) => {
  const propre = iban.replace(/\s/g, '');
  return propre.length > 8 ? `${propre.slice(0, 4)} •••• ${propre.slice(-4)}` : propre;
};
