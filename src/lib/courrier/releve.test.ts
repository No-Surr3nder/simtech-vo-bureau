import { describe, expect, it } from 'vitest';
import type { MailDecode, MailRecu } from './analyse';
import { releverCourrier, type Boite, type Depot } from './releve';

const MAINTENANT = new Date('2027-01-20T12:00:00Z');
const mail = (uid: number): MailDecode => ({
  messageId: `<m${uid}@exemple.fr>`, from: { value: [{ address: `p${uid}@sdis.exemple.fr` }] }, subject: `Mail ${uid}`,
  date: new Date('2027-01-19T08:00:00Z'), text: 'Bonjour', attachments: [], headers: new Map(),
});

function boite(uids: number[], uidValidite = 5): Boite & { criteres: unknown[]; fermee: boolean } {
  const b = {
    criteres: [] as unknown[], fermee: false,
    ouvrir: async () => ({ uidValidite, uidSuivant: Math.max(0, ...uids) + 1 }),
    chercher: async (c: { depuisUid: number } | { depuisDate: Date }) => {
      b.criteres.push(c);
      // Comme IMAP, « n:* » rend toujours le dernier mail.
      return 'depuisUid' in c ? uids.filter((u) => u >= c.depuisUid).concat(uids.length ? [Math.max(...uids)] : []) : uids;
    },
    async *lire(liste: number[]) { for (const uid of liste) yield { uid, source: Buffer.from(String(uid)), dateInterne: null }; },
    fermer: async () => { b.fermee = true; },
  };
  return b;
}
function depot(etat: { uidValidite: number; dernierUid: number } | null): Depot & { ranges: MailRecu[]; notes: unknown[] } {
  const d = {
    ranges: [] as MailRecu[], notes: [] as unknown[],
    etat: async () => etat,
    ranger: async (m: MailRecu[]) => { d.ranges.push(...m); return { ajoutes: m.length, ranges: 0 }; },
    noter: async (e: unknown, erreur: string | null) => { d.notes.push({ e, erreur }); },
  };
  return d;
}
const decoder = async (source: Buffer) => {
  const uid = Number(source.toString());
  if (uid === 13) throw new Error('mail abîmé');
  return mail(uid);
};

describe('relevé du courrier', () => {
  it('premier relevé : reprend la période, par lots, du plus ancien au plus récent', async () => {
    const b = boite([10, 11, 12, 13, 14]);
    const d = depot(null);
    const bilan = await releverCourrier({ boite: b, depot: d, adresseAsso: 'contact@exemple.fr', decoder, maintenant: MAINTENANT, lot: 3 });
    expect(b.criteres[0]).toEqual({ depuisDate: new Date('2026-01-20T12:00:00Z') });
    expect(d.ranges.map((m) => m.uid)).toEqual([10, 11, 12]);
    expect(bilan).toEqual({ lus: 3, ajoutes: 3, ranges: 0, restants: 2, illisibles: 0 });
    expect(d.notes.at(-1)).toEqual({ e: { uidValidite: 5, dernierUid: 12 }, erreur: null });
    expect(b.fermee).toBe(true);
  });

  it('relevé suivant : seulement les nouveaux ; un mail illisible ne bloque pas les autres', async () => {
    const b = boite([10, 11, 12, 13, 14]);
    const d = depot({ uidValidite: 5, dernierUid: 12 });
    const bilan = await releverCourrier({ boite: b, depot: d, adresseAsso: 'contact@exemple.fr', decoder, maintenant: MAINTENANT });
    expect(b.criteres[0]).toEqual({ depuisUid: 13 });
    expect(d.ranges.map((m) => m.uid)).toEqual([14]);
    expect(bilan).toMatchObject({ lus: 2, illisibles: 1, restants: 0 });
    expect(d.notes.at(-1)).toEqual({ e: { uidValidite: 5, dernierUid: 14 }, erreur: null });
  });

  it('un mail que la base refuse est passé : le relevé avance quand même', async () => {
    const b = boite([20, 21, 22]);
    const d = depot({ uidValidite: 5, dernierUid: 19 });
    const ranger = d.ranger;
    d.ranger = async (m: MailRecu[]) => {
      if (m.some((x) => x.uid === 21)) throw new Error('caractère refusé');
      return ranger(m);
    };
    const bilan = await releverCourrier({ boite: b, depot: d, adresseAsso: 'contact@exemple.fr', decoder, maintenant: MAINTENANT });
    expect(d.ranges.map((m) => m.uid)).toEqual([20, 22]);
    expect(bilan).toMatchObject({ lus: 3, illisibles: 1 });
    expect(d.notes.at(-1)).toEqual({ e: { uidValidite: 5, dernierUid: 22 }, erreur: null });
  });

  it('rien de neuf : aucun mail relu (le dernier rendu par « n:* » est écarté)', async () => {
    const d = depot({ uidValidite: 5, dernierUid: 14 });
    const bilan = await releverCourrier({ boite: boite([10, 14]), depot: d, adresseAsso: 'contact@exemple.fr', decoder, maintenant: MAINTENANT });
    expect(bilan.lus).toBe(0);
    expect(d.notes.at(-1)).toEqual({ e: { uidValidite: 5, dernierUid: 14 }, erreur: null });
  });

  it('boîte recréée (UIDVALIDITY) : on repart de la période de reprise ; boîte vide : on part du bout', async () => {
    const b = boite([], 9);
    const d = depot({ uidValidite: 5, dernierUid: 14 });
    await releverCourrier({ boite: b, depot: d, adresseAsso: 'contact@exemple.fr', decoder, maintenant: MAINTENANT });
    expect(b.criteres[0]).toHaveProperty('depuisDate');
    expect(d.notes.at(-1)).toEqual({ e: { uidValidite: 9, dernierUid: 0 }, erreur: null });
  });

  it('une panne est notée pour l’écran, et la boîte est refermée', async () => {
    const b = boite([1]);
    b.ouvrir = async () => { throw new Error('connexion refusée'); };
    const d = depot(null);
    await expect(releverCourrier({ boite: b, depot: d, adresseAsso: 'contact@exemple.fr', decoder })).rejects.toThrow('connexion refusée');
    expect(d.notes.at(-1)).toEqual({ e: null, erreur: 'Relevé impossible : connexion refusée' });
    expect(b.fermee).toBe(true);
  });
});
