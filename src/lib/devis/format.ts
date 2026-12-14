import type { PointARegler } from '@/lib/accueil/phrase';
import { ecartJours } from '@/lib/taches/dates';
import type { Devis, DevisEnCours } from './types';

const JOUR_PARIS = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Au-delà, un devis envoyé sans réponse mérite une relance. */
export const RELANCE_JOURS = 14;

/**
 * Pour l'accueil : un devis qui attend un second avis est « à prendre » pour le reste du bureau ;
 * un devis validé est « pour toi » (l'envoyer) si tu es responsable du dossier ; un devis envoyé
 * depuis deux semaines sans réponse aussi (relancer). Celui qui a donné le premier avis attend.
 */
export function pointsDesDevis(devis: DevisEnCours[], moi: string, aujourdhui: string): PointARegler[] {
  const points: PointARegler[] = [];
  for (const d of devis) {
    const lien = `/devis/${d.id}`;
    if (d.statut === 'premier_avis') {
      if (d.avis1Par === moi) {
        points.push({ id: `devis:${d.id}`, titre: `Ton devis ${d.client} attend un 2ᵉ avis`, detail: d.objet, pour: 'autres', lien });
      } else {
        points.push({ id: `devis:${d.id}`, titre: `Donner ton avis sur le devis ${d.client}`, detail: `${d.avis1Prenom ?? 'Un membre'} attend un 2ᵉ avis · ${d.objet}`, pour: 'a_prendre', lien });
      }
    } else if (d.statut === 'valide' && (d.responsable === moi || d.binome === moi)) {
      points.push({ id: `devis:${d.id}`, titre: `Envoyer le devis ${d.numero} à ${d.client}`, detail: d.objet, pour: 'moi', lien });
    } else if (d.statut === 'envoye' && (d.responsable === moi || d.binome === moi) && d.envoyeLe) {
      const jours = ecartJours(JOUR_PARIS.format(new Date(d.envoyeLe)), aujourdhui);
      if (jours >= RELANCE_JOURS) {
        points.push({ id: `devis:${d.id}`, titre: `Relancer ${d.client}`, detail: `Devis ${d.numero} envoyé il y a ${jours} jours, sans réponse`, pour: 'moi', lien });
      }
    }
  }
  return points;
}

/** Le mail qui accompagne le devis : court, au vouvoiement, signé par celui qui l'envoie. */
export function messageEnvoi(p: { numero: string; objet: string; annexe: boolean; signataire: string }): string {
  return [
    'Bonjour,',
    `Vous trouverez ci-joint notre devis ${p.numero} pour : ${p.objet}.`,
    ...(p.annexe ? ['La décharge de responsabilité pour les exercices est jointe en page 2 : merci de nous la retourner signée avec le devis.'] : []),
    'Nous restons à votre disposition pour toute question.',
    `Bien cordialement,\n${p.signataire}\nSimTech-VO`,
  ].join('\n\n');
}

export interface EtapeHistorique { cle: string; titre: string; detail?: string; le: string }

/** L'histoire d'un devis, en phrases : préparé, premier avis, second avis (le numéro), envoyé, réponse. */
export function historiqueDevis(
  d: Pick<Devis, 'creePar' | 'creeLe' | 'avis1' | 'avis2' | 'numero' | 'envoyeLe' | 'envoyeA' | 'decideLe' | 'statut'>,
  moi: string,
): EtapeHistorique[] {
  const qui = (p: { id: string; prenom: string } | null) => (!p ? 'un ancien membre' : p.id === moi ? 'toi' : p.prenom);
  const etapes: EtapeHistorique[] = [{ cle: 'cree', titre: `Préparé par ${qui(d.creePar)}`, le: d.creeLe }];
  if (d.avis1) etapes.push({ cle: 'avis1', titre: `Premier avis : ${qui(d.avis1)}`, detail: 'Responsable du dossier', le: d.avis1.le });
  if (d.avis2) etapes.push({ cle: 'avis2', titre: `Second avis : ${qui(d.avis2)}`, detail: d.numero ? `Validé, numéro ${d.numero}` : undefined, le: d.avis2.le });
  if (d.envoyeLe) etapes.push({ cle: 'envoi', titre: d.envoyeA ? `Envoyé à ${d.envoyeA}` : 'Envoyé (par un autre chemin)', detail: d.envoyeA ? 'Depuis l’adresse de l’asso, PDF joint' : undefined, le: d.envoyeLe });
  if (d.decideLe) {
    const issue = d.statut === 'accepte' ? 'Accepté par le client' : d.statut === 'refuse' ? 'Refusé par le client' : 'Devis annulé';
    etapes.push({ cle: 'issue', titre: issue, detail: d.statut === 'annule' ? 'Il garde son numéro' : undefined, le: d.decideLe });
  }
  return etapes;
}
