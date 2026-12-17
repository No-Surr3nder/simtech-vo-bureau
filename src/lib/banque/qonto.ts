import { z } from 'zod';
import type { Banque, Compte, Mouvement, MouvementReleve, Releve } from './types';

const API = 'https://thirdparty.qonto.com/v2';

const schemaOrganisation = z.object({
  organization: z.object({
    bank_accounts: z.array(z.object({
      id: z.string(),
      name: z.string().nullish(),
      iban: z.string().nullish(),
      status: z.string().nullish(),
      balance: z.number().nullish(),
      authorized_balance: z.number().nullish(),
      updated_at: z.string().nullish(),
    })),
  }),
});

const schemaMouvements = z.object({
  transactions: z.array(z.object({
    id: z.string().nullish(),
    transaction_id: z.string().nullish(),
    amount: z.number(),
    side: z.enum(['credit', 'debit']),
    label: z.string().nullish(),
    reference: z.string().nullish(),
    note: z.string().nullish(),
    settled_at: z.string().nullish(),
    emitted_at: z.string().nullish(),
  })),
});

const schemaPage = schemaMouvements.extend({
  meta: z.object({ next_page: z.number().nullish() }).nullish(),
});

export interface AccesQonto { identifiant: string; cle: string }

/** La clé de lecture Qonto, dans les variables de Vercel. null : la banque n'est pas branchée. */
export function accesQonto(env: Record<string, string | undefined> = process.env): AccesQonto | null {
  const identifiant = env.QONTO_LOGIN?.trim();
  const cle = env.QONTO_SECRET_KEY?.trim();
  return identifiant && cle ? { identifiant, cle } : null;
}

const jourParis = (iso: string) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date(iso));

/**
 * Le solde et les derniers mouvements, en lecture seule (la clé Qonto ne permet rien d'autre).
 * Rien n'est gardé dans la base : chaque ouverture de la page relit la banque.
 */
export async function lireQonto(acces: AccesQonto | null, chercher: typeof fetch = fetch, maintenant = new Date()): Promise<Banque> {
  if (!acces) return { etat: 'non_branchee' };
  const entetes = { Authorization: `${acces.identifiant}:${acces.cle}`, Accept: 'application/json' };
  try {
    const reponse = await chercher(`${API}/organization`, { headers: entetes, cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (reponse.status === 401 || reponse.status === 403) return { etat: 'erreur', message: 'Qonto refuse la clé : vérifie QONTO_LOGIN et QONTO_SECRET_KEY dans Vercel.' };
    if (!reponse.ok) return { etat: 'erreur', message: 'Qonto ne répond pas. Réessaie dans un instant.' };
    const organisation = schemaOrganisation.parse(await reponse.json());
    const ouverts = organisation.organization.bank_accounts.filter((c) => c.status !== 'closed');
    const comptes: Compte[] = ouverts.map((c) => ({
      id: c.id, nom: c.name || 'Compte', iban: c.iban ?? '', solde: c.balance ?? 0, soldeDisponible: c.authorized_balance ?? c.balance ?? 0, majLe: c.updated_at ?? null,
    }));
    const mouvements: Mouvement[] = [];
    for (const compte of comptes.slice(0, 3)) {
      const parametres = new URLSearchParams({ bank_account_id: compte.id, 'status[]': 'completed', sort_by: 'settled_at:desc', per_page: '50' });
      const r = await chercher(`${API}/transactions?${parametres}`, { headers: entetes, cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!r.ok) continue;
      for (const t of schemaMouvements.parse(await r.json()).transactions) {
        const le = t.settled_at ?? t.emitted_at;
        if (!le) continue;
        mouvements.push({
          id: t.id ?? t.transaction_id ?? `${compte.id}:${le}:${t.amount}`, montant: t.side === 'credit' ? t.amount : -t.amount,
          libelle: t.label?.trim() || 'Mouvement', reference: t.reference ?? null, note: t.note ?? null, le: jourParis(le),
        });
      }
    }
    mouvements.sort((a, b) => b.le.localeCompare(a.le));
    return { etat: 'ok', comptes, mouvements, luLe: maintenant.toISOString() };
  } catch (erreur) {
    console.error('Lecture de la banque', erreur instanceof Error ? erreur.message : erreur);
    return { etat: 'erreur', message: 'La banque n’a pas pu être lue. Réessaie dans un instant.' };
  }
}

/** Pages lues au plus par compte et par relevé (100 mouvements chacune) : de quoi couvrir plusieurs années d'une asso. */
const PAGES_MAX = 20;

/**
 * Les mouvements réglés depuis une date, pour les garder en compta : tous les comptes ouverts, page par page.
 * Seuls l'identifiant Qonto, le compte, la date, le montant, le libellé et la référence sont gardés : ni IBAN ni notes.
 * Un mouvement sans identifiant est laissé (on ne pourrait pas le reconnaître au relevé suivant).
 */
export async function releverQonto(acces: AccesQonto | null, depuis: string, chercher: typeof fetch = fetch): Promise<Releve> {
  if (!acces) return { etat: 'non_branchee' };
  const entetes = { Authorization: `${acces.identifiant}:${acces.cle}`, Accept: 'application/json' };
  const lire = (url: string) => chercher(url, { headers: entetes, cache: 'no-store', signal: AbortSignal.timeout(10000) });
  try {
    const reponse = await lire(`${API}/organization`);
    if (reponse.status === 401 || reponse.status === 403) return { etat: 'erreur', message: 'Qonto refuse la clé : vérifie QONTO_LOGIN et QONTO_SECRET_KEY dans Vercel.' };
    if (!reponse.ok) return { etat: 'erreur', message: `Qonto ne répond pas (erreur ${reponse.status}).` };
    const comptes = schemaOrganisation.parse(await reponse.json()).organization.bank_accounts.filter((c) => c.status !== 'closed');
    const mouvements: MouvementReleve[] = [];
    for (const compte of comptes) {
      for (let page = 1; page <= PAGES_MAX; page++) {
        const parametres = new URLSearchParams({
          bank_account_id: compte.id, 'status[]': 'completed', settled_at_from: `${depuis}T00:00:00.000Z`,
          sort_by: 'settled_at:asc', per_page: '100', current_page: String(page),
        });
        const r = await lire(`${API}/transactions?${parametres}`);
        if (!r.ok) return { etat: 'erreur', message: `Qonto refuse la lecture des mouvements (erreur ${r.status}).` };
        const lu = schemaPage.parse(await r.json());
        for (const t of lu.transactions) {
          const le = t.settled_at ?? t.emitted_at;
          const id = t.id ?? t.transaction_id;
          if (!le || !id || t.amount === 0) continue;
          mouvements.push({
            id, compte: compte.id, le: jourParis(le), montant: t.side === 'credit' ? t.amount : -t.amount,
            libelle: t.label?.trim().slice(0, 200) || 'Mouvement', reference: t.reference?.trim().slice(0, 140) || null,
          });
        }
        if (!lu.meta?.next_page) break;
      }
    }
    return { etat: 'ok', mouvements };
  } catch (erreur) {
    console.error('Relevé de la banque', erreur instanceof Error ? erreur.message : erreur);
    return { etat: 'erreur', message: 'La banque n’a pas pu être relevée.' };
  }
}
