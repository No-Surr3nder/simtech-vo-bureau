import type { LigneSaisie, Prestation } from './types';

/** Ce que la vérification sait de l'asso et du client : des oui ou non, jamais les valeurs. */
export interface ContexteDevis {
  asso: { siret: boolean; mentionTva: boolean; assurance: boolean; dechargeValidee: boolean };
  client: { id: string; adresse: boolean; personnePublique: boolean; siret: boolean; voEnPlace: boolean | null };
}

export interface PointVerifie {
  cle: 'prestations' | 'prix' | 'siret' | 'tva' | 'assurance' | 'decharge' | 'client';
  titre: string;
  detail?: string;
  ok: boolean;
  /** Où le régler. */
  lien?: string;
}

/**
 * Avant de l'envoyer : tout ce qui sortirait en « [à compléter] » sur le PDF. Le devis reste en
 * brouillon tant qu'un point est rouge (principe : rien d'inventé).
 */
export function verifierDevis(
  lignes: (Pick<LigneSaisie, 'code' | 'libelle' | 'prixSaisi'> & { prix: number | null })[],
  annexeDecharge: boolean,
  catalogue: Map<string, Prestation>,
  ctx: ContexteDevis,
): PointVerifie[] {
  const points: PointVerifie[] = [];
  const ficheClient = `/clients/${ctx.client.id}/modifier`;

  if (lignes.length === 0) {
    points.push({ cle: 'prestations', titre: 'Au moins une prestation', detail: 'Ajoute ce que le client achète.', ok: false });
  } else {
    const sansPrix = lignes.filter((l) => l.prix === null);
    const duCatalogue = sansPrix.filter((l) => l.code && !l.prixSaisi);
    const nonVotees = duCatalogue.filter((l) => catalogue.get(l.code as string)?.prix === null);
    let detail: string | undefined;
    let lien: string | undefined;
    if (duCatalogue.length > 0 && ctx.client.voEnPlace === null) {
      detail = 'La grille votée ne vaut que si le client a déjà la VO en place. Réponds sur sa fiche.';
      lien = ficheClient;
    } else if (nonVotees.length > 0 && ctx.client.voEnPlace === true) {
      detail = `${nonVotees.length > 1 ? 'Des prix ne sont' : 'Un prix n’est'} pas encore voté${nonVotees.length > 1 ? 's' : ''} : à voter en réunion.`;
      lien = '/reglages/catalogue';
    } else if (sansPrix.length > 0) {
      detail = ctx.client.voEnPlace === false ? 'Pas de VO chez ce client : tout est sur devis, tape le prix de chaque ligne.' : 'Tape le prix des lignes qui n’en ont pas.';
    }
    points.push({ cle: 'prix', titre: sansPrix.length === 0 ? 'Un prix sur chaque ligne' : 'Des lignes sans prix', detail, ok: sansPrix.length === 0, lien });
  }

  points.push({ cle: 'siret', titre: 'SIRET de l’asso', ok: ctx.asso.siret, lien: ctx.asso.siret ? undefined : '/reglages/asso' });
  points.push({
    cle: 'tva', titre: 'Mention TVA', ok: ctx.asso.mentionTva,
    detail: ctx.asso.mentionTva ? undefined : 'Asso non soumise à la TVA : la phrase est à faire valider par un comptable.',
    lien: ctx.asso.mentionTva ? undefined : '/reglages/asso',
  });
  if (annexeDecharge) {
    points.push({
      cle: 'assurance', titre: 'Attestation d’assurance', ok: ctx.asso.assurance,
      detail: ctx.asso.assurance ? undefined : 'Assureur et numéro de contrat, cités dans la décharge.',
      lien: ctx.asso.assurance ? undefined : '/reglages/asso',
    });
    points.push({
      cle: 'decharge', titre: ctx.asso.dechargeValidee ? 'Décharge jointe' : 'Décharge à valider', ok: ctx.asso.dechargeValidee,
      detail: ctx.asso.dechargeValidee ? undefined : 'Le texte est encore un projet : à faire relire par l’assureur, puis valider.',
      lien: ctx.asso.dechargeValidee ? undefined : '/reglages/asso#decharge',
    });
  }
  const manque = [
    !ctx.client.adresse && 'l’adresse',
    ctx.client.personnePublique && !ctx.client.siret && 'le SIRET (pour Chorus Pro)',
  ].filter(Boolean) as string[];
  points.push({
    cle: 'client', titre: 'Client complet', ok: manque.length === 0,
    detail: manque.length ? `Il manque ${manque.join(' et ')}.` : undefined, lien: manque.length ? ficheClient : undefined,
  });
  return points;
}
