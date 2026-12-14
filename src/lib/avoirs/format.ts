import type { PointARegler } from '@/lib/accueil/phrase';
import type { Avoir, AvoirEnCours } from './types';

/** Pour l'accueil : second avis à donner (les autres), avoir validé à envoyer (le responsable). */
export function pointsDesAvoirs(avoirs: AvoirEnCours[], moi: string): PointARegler[] {
  const points: PointARegler[] = [];
  for (const a of avoirs) {
    const lien = `/avoirs/${a.id}`;
    const facture = a.factureNumero ? `la facture ${a.factureNumero}` : 'une facture';
    if (a.statut === 'premier_avis') {
      points.push(a.avis1Par === moi
        ? { id: `avoir:${a.id}`, titre: `Ton avoir ${a.client} attend un 2ᵉ avis`, detail: `Annule ${facture} · ${a.motif}`, pour: 'autres', lien }
        : { id: `avoir:${a.id}`, titre: `Donner ton avis sur l’avoir ${a.client}`, detail: `${a.avis1Prenom ?? 'Un membre'} veut annuler ${facture} · ${a.motif}`, pour: 'a_prendre', lien });
    } else if (a.statut === 'valide' && (a.responsable === moi || a.binome === moi)) {
      points.push({ id: `avoir:${a.id}`, titre: `Envoyer l’avoir ${a.numero} à ${a.client}`, detail: `Il annule ${facture}`, pour: 'moi', lien });
    }
  }
  return points;
}

/** Le mail qui accompagne l'avoir : court, au vouvoiement. */
export function messageAvoir(p: { numero: string; facture: string; motif: string; signataire: string }): string {
  return [
    'Bonjour,',
    `Vous trouverez ci-joint notre avoir ${p.numero}. Il annule en entier la facture ${p.facture}, qui n’est plus à payer.`,
    `Motif : ${p.motif}`,
    'Si cette facture a déjà été réglée, nous vous remboursons ce montant.',
    `Bien cordialement,\n${p.signataire}\nSimTech-VO`,
  ].join('\n\n');
}

export interface EtapeHistorique { cle: string; titre: string; detail?: string; le: string }

const ENVOI: Record<string, string> = { mail: 'Envoyé par mail', chorus: 'Déposé sur Chorus Pro', autre: 'Envoyé (autre chemin)' };

/** L'histoire d'un avoir : préparé (premier avis), second avis (le numéro, la facture annulée), envoyé. */
export function historiqueAvoir(a: Pick<Avoir, 'avis1' | 'avis2' | 'numero' | 'factureNumero' | 'motif' | 'envoyeLe' | 'envoyePar' | 'envoyeA'>, moi: string): EtapeHistorique[] {
  const qui = (p: { id: string; prenom: string }) => (p.id === moi ? 'toi' : p.prenom);
  const etapes: EtapeHistorique[] = [{ cle: 'avis1', titre: `Préparé par ${qui(a.avis1)} (premier avis)`, detail: a.motif, le: a.avis1.le }];
  if (a.avis2) {
    etapes.push({ cle: 'avis2', titre: `Second avis : ${qui(a.avis2)}`, detail: a.numero ? `Validé, numéro ${a.numero} · la facture ${a.factureNumero ?? ''} est annulée` : undefined, le: a.avis2.le });
  }
  if (a.envoyeLe && a.envoyePar) etapes.push({ cle: 'envoi', titre: a.envoyeA ? `${ENVOI[a.envoyePar]} à ${a.envoyeA}` : ENVOI[a.envoyePar], le: a.envoyeLe });
  return etapes;
}
