import { describe, expect, it, vi } from 'vitest';
import { envoyerLaFile, type LigneFile, type ServicesEnvoi } from './envoi';

const ligne = (n: string, endpoint: string, autre: Partial<LigneFile> = {}): LigneFile => ({
  notification: n, titre: 'Général', texte: 'Loïc : salut', lien: '/messages/abc', nombre: 1, regroupement: 'fil:abc',
  endpoint, p256dh: 'p', auth: 'a', calme: false, ...autre,
});

function services(file: LigneFile[], envoyer: ServicesEnvoi['envoyer'] = async () => {}) {
  return { lireFile: async () => file, envoyer: vi.fn(envoyer), marquer: vi.fn(async () => {}), supprimer: vi.fn(async () => {}) };
}

describe('envoyerLaFile', () => {
  it('envoie à chaque appareil et note la notification une fois', async () => {
    const s = services([ligne('n1', 'https://push.exemple.fr/iphone'), ligne('n1', 'https://push.exemple.fr/mac')]);
    const bilan = await envoyerLaFile(s);
    expect(bilan).toEqual({ envoyees: 2, calmes: 0, appareilsPartis: 0, echecs: 0 });
    expect(s.marquer).toHaveBeenCalledWith(['n1']);
    const contenu = JSON.parse(s.envoyer.mock.calls[0][1] as string);
    expect(contenu).toMatchObject({ titre: 'Général', lien: '/messages/abc', etiquette: 'fil:abc', categorie: 'messages' });
  });

  it('pendant les heures calmes, ne sonne pas mais note la notification', async () => {
    const s = services([ligne('n1', 'https://push.exemple.fr/iphone', { calme: true })]);
    expect(await envoyerLaFile(s)).toMatchObject({ envoyees: 0, calmes: 1 });
    expect(s.envoyer).not.toHaveBeenCalled();
    expect(s.marquer).toHaveBeenCalledWith(['n1']);
  });

  it('retire un appareil parti (410) et garde la notification servie', async () => {
    const s = services([ligne('n1', 'https://push.exemple.fr/vieux')], async () => { throw Object.assign(new Error('Gone'), { statusCode: 410 }); });
    expect(await envoyerLaFile(s)).toMatchObject({ appareilsPartis: 1, echecs: 0 });
    expect(s.supprimer).toHaveBeenCalledWith('https://push.exemple.fr/vieux');
    expect(s.marquer).toHaveBeenCalledWith(['n1']);
  });

  it('garde dans la file une notification que le service n’a pas prise (500)', async () => {
    const erreur = vi.spyOn(console, 'error').mockImplementation(() => {});
    const s = services([ligne('n1', 'https://push.exemple.fr/a'), ligne('n2', 'https://push.exemple.fr/b', { regroupement: null })],
      async (abonnement) => { if (abonnement.endpoint.endsWith('/a')) throw Object.assign(new Error('Indisponible'), { statusCode: 500 }); });
    expect(await envoyerLaFile(s)).toMatchObject({ envoyees: 1, echecs: 1 });
    expect(s.marquer).toHaveBeenCalledWith(['n2']);
    erreur.mockRestore();
  });

  it('file vide : ne touche à rien', async () => {
    const s = services([]);
    expect(await envoyerLaFile(s)).toEqual({ envoyees: 0, calmes: 0, appareilsPartis: 0, echecs: 0 });
    expect(s.marquer).not.toHaveBeenCalled();
  });
});
