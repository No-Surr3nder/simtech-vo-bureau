import type { PointARegler } from '@/lib/accueil/phrase';
import type { PointVerifie } from '@/lib/devis/verification';
import { ecartJours } from '@/lib/taches/dates';
import type { Facture, FactureEnCours } from './types';

/** Avant le premier avis : tout ce qui sortirait en « [à compléter] » sur la facture. */
export function verifierFacture(
  lignes: { prix: number | null }[],
  datesPrestation: boolean,
  ctx: { asso: { siret: boolean; mentionTva: boolean; iban: boolean }; client: { id: string; adresse: boolean; personnePublique: boolean; siret: boolean } },
): (Omit<PointVerifie, 'cle'> & { cle: string })[] {
  const manque = [!ctx.client.adresse && 'l’adresse', ctx.client.personnePublique && !ctx.client.siret && 'le SIRET (pour Chorus Pro)'].filter(Boolean) as string[];
  const sansPrix = lignes.filter((l) => l.prix === null).length;
  return [
    lignes.length === 0
      ? { cle: 'lignes', titre: 'Au moins une ligne', ok: false }
      : { cle: 'prix', titre: sansPrix ? 'Des lignes sans prix' : 'Un prix sur chaque ligne', ok: sansPrix === 0, detail: sansPrix ? 'Tape le prix des lignes qui n’en ont pas.' : undefined },
    { cle: 'dates', titre: 'Dates de la prestation', ok: datesPrestation, detail: datesPrestation ? undefined : 'Les jours où la formation a eu lieu : mention obligatoire.' },
    { cle: 'siret', titre: 'SIRET de l’asso', ok: ctx.asso.siret, lien: ctx.asso.siret ? undefined : '/reglages/asso' },
    { cle: 'tva', titre: 'Mention TVA', ok: ctx.asso.mentionTva, lien: ctx.asso.mentionTva ? undefined : '/reglages/asso',
      detail: ctx.asso.mentionTva ? undefined : 'Asso non soumise à la TVA : la phrase est à faire valider par un comptable.' },
    { cle: 'iban', titre: 'IBAN et BIC de l’asso', ok: ctx.asso.iban, lien: ctx.asso.iban ? undefined : '/reglages/asso',
      detail: ctx.asso.iban ? undefined : 'Pour que le client puisse payer par virement.' },
    { cle: 'client', titre: 'Client complet', ok: manque.length === 0, detail: manque.length ? `Il manque ${manque.join(' et ')}.` : undefined,
      lien: manque.length ? `/clients/${ctx.client.id}/modifier` : undefined },
  ];
}

/**
 * Pour l'accueil : second avis à prendre, facture à envoyer (le responsable), facture échue sans
 * paiement (le responsable, à relancer).
 */
export function pointsDesFactures(factures: FactureEnCours[], moi: string, aujourdhui: string): PointARegler[] {
  const points: PointARegler[] = [];
  for (const f of factures) {
    const lien = `/factures/${f.id}`;
    if (f.statut === 'premier_avis') {
      points.push(f.avis1Par === moi
        ? { id: `facture:${f.id}`, titre: `Ta facture ${f.client} attend un 2ᵉ avis`, detail: f.objet, pour: 'autres', lien }
        : { id: `facture:${f.id}`, titre: `Donner ton avis sur la facture ${f.client}`, detail: `${f.avis1Prenom ?? 'Un membre'} attend un 2ᵉ avis · ${f.objet}`, pour: 'a_prendre', lien });
    } else if (f.statut === 'validee' && (f.responsable === moi || f.binome === moi)) {
      points.push({ id: `facture:${f.id}`, titre: `Envoyer la facture ${f.numero} à ${f.client}`, detail: f.objet, pour: 'moi', lien });
    } else if (f.statut === 'envoyee' && (f.responsable === moi || f.binome === moi) && f.echeance && f.echeance < aujourdhui) {
      const jours = ecartJours(f.echeance, aujourdhui);
      points.push({ id: `facture:${f.id}`, titre: `Relancer ${f.client} : paiement en retard`, detail: `Facture ${f.numero} échue depuis ${jours} jour${jours > 1 ? 's' : ''}`, pour: 'moi', lien });
    }
  }
  return points;
}

/** Le mail qui accompagne la facture : court, au vouvoiement. */
export function messageFacture(p: { numero: string; objet: string; echeance: string | null; signataire: string }): string {
  const echeance = p.echeance ? new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${p.echeance}T12:00:00Z`)) : null;
  return [
    'Bonjour,',
    `Vous trouverez ci-jointe notre facture ${p.numero} pour : ${p.objet}.`,
    `${echeance ? `Elle est à régler au plus tard le ${echeance}, ` : 'Elle est à régler '}par virement : nos coordonnées bancaires figurent sur la facture.`,
    'Merci pour votre confiance.',
    `Bien cordialement,\n${p.signataire}\nSimTech-VO`,
  ].join('\n\n');
}

export interface EtapeHistorique { cle: string; titre: string; detail?: string; le: string }

const ENVOI: Record<string, string> = { mail: 'Envoyée par mail', chorus: 'Déposée sur Chorus Pro', autre: 'Envoyée (autre chemin)' };

/** L'histoire d'une facture : préparée, deux avis (le numéro), envoyée, payée. */
export function historiqueFacture(
  f: Pick<Facture, 'creePar' | 'creeLe' | 'avis1' | 'avis2' | 'numero' | 'envoyeeLe' | 'envoyeePar' | 'envoyeeA' | 'payeeLe' | 'paiement' | 'devisNumero'>,
  moi: string,
): EtapeHistorique[] {
  const qui = (p: { id: string; prenom: string } | null) => (!p ? 'un ancien membre' : p.id === moi ? 'toi' : p.prenom);
  const etapes: EtapeHistorique[] = [{ cle: 'cree', titre: `Préparée par ${qui(f.creePar)}`, detail: f.devisNumero ? `D’après le devis ${f.devisNumero}` : undefined, le: f.creeLe }];
  if (f.avis1) etapes.push({ cle: 'avis1', titre: `Premier avis : ${qui(f.avis1)}`, detail: 'Responsable du dossier', le: f.avis1.le });
  if (f.avis2) etapes.push({ cle: 'avis2', titre: `Second avis : ${qui(f.avis2)}`, detail: f.numero ? `Validée, numéro ${f.numero}` : undefined, le: f.avis2.le });
  if (f.envoyeeLe && f.envoyeePar) etapes.push({ cle: 'envoi', titre: f.envoyeeA ? `${ENVOI[f.envoyeePar]} à ${f.envoyeeA}` : ENVOI[f.envoyeePar], le: f.envoyeeLe });
  if (f.payeeLe) etapes.push({ cle: 'paiement', titre: 'Payée', detail: f.paiement ?? undefined, le: `${f.payeeLe}T12:00:00Z` });
  return etapes;
}
