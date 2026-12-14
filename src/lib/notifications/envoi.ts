import { contenuPush } from './format';

/** Une ligne de la file d'envoi : une notification, pour un appareil. */
export interface LigneFile {
  notification: string;
  titre: string;
  texte: string | null;
  lien: string;
  nombre: number;
  regroupement: string | null;
  endpoint: string;
  p256dh: string;
  auth: string;
  /** Heures calmes : on n'envoie pas, la notification reste dans l'appli. */
  calme: boolean;
}

export interface Abonnement { endpoint: string; keys: { p256dh: string; auth: string } }

export interface ServicesEnvoi {
  lireFile(): Promise<LigneFile[]>;
  envoyer(abonnement: Abonnement, contenu: string): Promise<void>;
  marquer(notifications: string[]): Promise<void>;
  supprimer(endpoint: string): Promise<void>;
}

export interface BilanEnvoi { envoyees: number; calmes: number; appareilsPartis: number; echecs: number }

/** 404 ou 410 : l'appareil s'est désabonné (appli supprimée, notifications coupées). */
const estAppareilParti = (erreur: unknown) => {
  const code = (erreur as { statusCode?: number } | null)?.statusCode;
  return code === 404 || code === 410;
};

/**
 * Envoie la file : chaque notification à chaque appareil de la personne. Une notification est
 * notée « envoyée » quand tous ses appareils ont été servis (ou sont partis). Si un service de
 * notification ne répond pas, elle reste dans la file et repart au prochain passage.
 */
export async function envoyerLaFile(services: ServicesEnvoi): Promise<BilanEnvoi> {
  const file = await services.lireFile();
  const bilan: BilanEnvoi = { envoyees: 0, calmes: 0, appareilsPartis: 0, echecs: 0 };
  const enEchec = new Set<string>();
  const partis = new Set<string>();

  await Promise.all(file.map(async (ligne) => {
    if (ligne.calme) {
      bilan.calmes += 1;
      return;
    }
    try {
      await services.envoyer(
        { endpoint: ligne.endpoint, keys: { p256dh: ligne.p256dh, auth: ligne.auth } },
        JSON.stringify(contenuPush(ligne)),
      );
      bilan.envoyees += 1;
    } catch (erreur) {
      if (estAppareilParti(erreur)) {
        partis.add(ligne.endpoint);
      } else {
        bilan.echecs += 1;
        enEchec.add(ligne.notification);
        console.error('Envoi d’une notification', (erreur as { statusCode?: number })?.statusCode ?? erreur);
      }
    }
  }));

  for (const endpoint of partis) await services.supprimer(endpoint);
  bilan.appareilsPartis = partis.size;
  const servies = [...new Set(file.map((l) => l.notification))].filter((id) => !enEchec.has(id));
  if (servies.length > 0) await services.marquer(servies);
  return bilan;
}
