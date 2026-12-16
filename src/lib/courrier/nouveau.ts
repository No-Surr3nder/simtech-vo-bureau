import { paragraphes } from './reponse';

/** Limites d'un nouveau mail : assez pour un envoi du bureau, pas pour un envoi en masse. */
export const LIMITES = { a: 20, cc: 20, cci: 50, total: 50, objet: 200, texte: 20000 } as const;

const COURRIEL = /^[^@\s<>,;"]+@[^@\s<>,;"]+\.[^@\s<>,;"]+$/;
export const estCourriel = (x: string) => COURRIEL.test(x) && x.length <= 320;

/** « a@x.fr, B@x.fr; c@x.fr » → ['a@x.fr', 'b@x.fr', 'c@x.fr'] (en minuscules, sans doublon). Les fautes à part. */
export function lireAdresses(saisie: string | string[]): { adresses: string[]; fautes: string[] } {
  const brut = (Array.isArray(saisie) ? saisie.join(',') : saisie).split(/[,;\s]+/).map((x) => x.trim().replace(/^<|>$/g, '').toLowerCase()).filter(Boolean);
  const adresses: string[] = [];
  const fautes: string[] = [];
  for (const x of brut) (estCourriel(x) ? adresses : fautes).push(x);
  return { adresses: [...new Set(adresses)], fautes };
}

export interface NouveauMailSaisi { a: string[]; cc: string[]; cci: string[]; objet: string; texte: string }

/** Vérifie et nettoie un nouveau mail ; une adresse en double ne part qu'une fois (À, puis Cc, puis Cci). */
export function preparerNouveauMail(d: { a?: string[]; cc?: string[]; cci?: string[]; objet?: string; texte?: string }): NouveauMailSaisi | { erreur: string } {
  const a = lireAdresses(d.a ?? []);
  const cc = lireAdresses(d.cc ?? []);
  const cci = lireAdresses(d.cci ?? []);
  const fautes = [...a.fautes, ...cc.fautes, ...cci.fautes];
  if (fautes.length) return { erreur: `Adresse${fautes.length > 1 ? 's' : ''} à corriger : ${fautes.slice(0, 3).join(', ')}.` };
  if (a.adresses.length === 0) return { erreur: 'Il faut au moins un destinataire.' };
  const vus = new Set(a.adresses);
  const ccNets = cc.adresses.filter((x) => !vus.has(x) && vus.add(x));
  const cciNets = cci.adresses.filter((x) => !vus.has(x) && vus.add(x));
  if (a.adresses.length > LIMITES.a || ccNets.length > LIMITES.cc || cciNets.length > LIMITES.cci || vus.size > LIMITES.total) {
    return { erreur: `${LIMITES.total} destinataires au plus. Pour démarcher plus large, un mail par personne passe mieux.` };
  }
  const objet = (d.objet ?? '').replace(/\s+/g, ' ').trim();
  if (!objet || objet.length > LIMITES.objet) return { erreur: `Un objet de ${LIMITES.objet} signes au plus.` };
  const texte = (d.texte ?? '').replace(/\r\n/g, '\n').trim();
  if (!texte || texte.length > LIMITES.texte) return { erreur: 'Écris ton message.' };
  return { a: a.adresses, cc: ccNets, cci: cciNets, objet, texte };
}

/** La signature en texte simple (pour la partie texte du mail) : les balises ôtées, une ligne par bloc. */
export function texteDeSignature(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|tr|table|li|h\d)>/gi, '\n')
    .replace(/<\/td>/gi, '  ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&#9679;/g, '•').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '’')
    .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

/** Le texte tel qu'il part : le message, puis la signature (séparateur standard « -- »). */
export function texteNouveau(texte: string, signature: string | null): string {
  return signature ? `${texte}\n\n-- \n${texteDeSignature(signature)}` : texte;
}

/** Le HTML tel qu'il part : le message en paragraphes sobres, puis la signature du membre. */
export function htmlNouveau(texte: string, signature: string | null): string {
  const corps = `<div style="font:15px/1.55 -apple-system,Segoe UI,Arial,sans-serif;color:#1d1d1f;max-width:600px">${paragraphes(texte)}</div>`;
  return signature ? `${corps}<div style="margin-top:22px">${signature}</div>` : corps;
}

/** Une signature venue d'un fichier HTML complet : on ne garde que ce qui est dans <body>. */
export function corpsDeSignature(html: string): string {
  const m = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html);
  return (m ? m[1] : html).replace(/<!--[\s\S]*?-->/g, '').trim();
}
