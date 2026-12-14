import { describe, expect, it } from 'vitest';
import { codeValide, demanderCode, LIMITE_DEMANDES, normaliserEmail, type MembreConnu, type ServicesCode } from './code';

function faux(membres: Record<string, MembreConnu>, demandesDeja = 0) {
  const journal: string[] = [];
  const envoyes: { email: string; code: string }[] = [];
  const services: ServicesCode = {
    compterDemandesRecentes: async () => demandesDeja,
    noterDemande: async (e) => { journal.push(`demande ${e}`); },
    trouverMembre: async (e) => membres[e] ?? null,
    creerCompte: async (e) => { journal.push(`compte ${e}`); return `uid-${e}`; },
    lierCompte: async (m, u) => { journal.push(`lien ${m} ${u}`); },
    fabriquerCode: async () => '482193',
    envoyerCode: async (email, _p, code) => { envoyes.push({ email, code }); },
  };
  return { services, journal, envoyes };
}

const julien: MembreConnu = { id: 'm1', userId: 'u1', prenom: 'Julien', actif: true };

describe('demanderCode', () => {
  it('refuse une adresse invalide sans rien toucher', async () => {
    const f = faux({});
    expect(await demanderCode('pas-une-adresse', () => f.services)).toEqual({ ok: false, raison: 'adresse_invalide' });
    expect(f.journal).toEqual([]);
  });

  it('envoie un code à un membre actif, adresse normalisée', async () => {
    const f = faux({ 'julien@exemple.fr': julien });
    expect(await demanderCode('  Julien@Exemple.FR ', () => f.services)).toEqual({ ok: true, email: 'julien@exemple.fr' });
    expect(f.envoyes).toEqual([{ email: 'julien@exemple.fr', code: '482193' }]);
  });

  it('répond pareil pour une adresse inconnue, sans envoyer de mail', async () => {
    const f = faux({});
    expect(await demanderCode('inconnu@exemple.fr', () => f.services)).toEqual({ ok: true, email: 'inconnu@exemple.fr' });
    expect(f.envoyes).toEqual([]);
  });

  it('n’envoie rien à un membre dont l’accès est retiré', async () => {
    const f = faux({ 'ancien@exemple.fr': { ...julien, actif: false } });
    expect((await demanderCode('ancien@exemple.fr', () => f.services)).ok).toBe(true);
    expect(f.envoyes).toEqual([]);
  });

  it('crée et lie le compte à la première connexion d’un invité', async () => {
    const f = faux({ 'loic@exemple.fr': { id: 'm2', userId: null, prenom: 'Loïc', actif: true } });
    await demanderCode('loic@exemple.fr', () => f.services);
    expect(f.journal).toEqual(['demande loic@exemple.fr', 'compte loic@exemple.fr', 'lien m2 uid-loic@exemple.fr']);
    expect(f.envoyes).toHaveLength(1);
  });

  it('limite les demandes répétées', async () => {
    const f = faux({ 'julien@exemple.fr': julien }, LIMITE_DEMANDES);
    expect(await demanderCode('julien@exemple.fr', () => f.services)).toEqual({ ok: false, raison: 'trop_de_demandes' });
    expect(f.envoyes).toEqual([]);
  });

  it('signale un mail qui ne part pas', async () => {
    const f = faux({ 'julien@exemple.fr': julien });
    f.services.envoyerCode = async () => { throw new Error('SMTP'); };
    expect(await demanderCode('julien@exemple.fr', () => f.services)).toEqual({ ok: false, raison: 'envoi_impossible' });
  });
});

describe('formats', () => {
  it('normalise les adresses', () => {
    expect(normaliserEmail(' A@B.fr ')).toBe('a@b.fr');
    expect(normaliserEmail('a@b')).toBeNull();
    expect(normaliserEmail(42)).toBeNull();
  });
  it('accepte un code avec espaces, refuse le reste', () => {
    expect(codeValide('482 193')).toBe('482193');
    expect(codeValide('48219')).toBeNull();
    expect(codeValide('abcdef')).toBeNull();
  });
});
