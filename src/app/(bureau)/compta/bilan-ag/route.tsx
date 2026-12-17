import { lireIdentite } from '@/lib/asso/lecture';
import { contexteCompta } from '@/lib/compta/contexte';
import { balance, bilan, compteDeResultat, resume } from '@/lib/compta/etats';
import { lireAnterieur } from '@/lib/compta/lecture';
import { fabriquerPdfBilanAg } from '@/lib/pdf/document';
import { lireRegistre } from '@/lib/pieces/lecture-registre';
import { totauxRegistre } from '@/lib/pieces/registre';

/** Le rapport financier de l'AG (PDF), fabriqué à la demande pour un exercice. Bureau seul, jamais gardé. */
export async function GET(requete: Request) {
  const url = new URL(requete.url);
  const { exercice, exercices, plan, lignes, aujourdhui } = await contexteCompta(url.searchParams.get('annee') ?? undefined);
  const entetes = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  if (!exercice) return new Response('Pas encore d’écriture.', { status: 404, headers: entetes });
  const soldes = balance(lignes, plan);
  const r = compteDeResultat(soldes);
  const [anterieur, identite, { pieces }] = await Promise.all([lireAnterieur(exercice, exercices, lignes, plan), lireIdentite(), lireRegistre(exercice.annee)]);
  const totaux = totauxRegistre(pieces);
  const compte = (sorte: string) => pieces.filter((p) => p.sorte === sorte).length;
  const chiffres = resume(soldes, r);
  try {
    const pdf = await fabriquerPdfBilanAg({
      identite, annee: exercice.annee, closLe: exercice.closLe, etabliLe: aujourdhui, resultat: r,
      bilan: bilan(soldes, r.resultat, anterieur),
      chiffres: { banque: chiffres.banque, aEncaisser: chiffres.aEncaisser, duAuxMembres: chiffres.duAuxMembres, dons: chiffres.dons },
      activite: { factures: compte('facture'), facture: totaux.facture, avoirs: compte('avoir'), avoirsMontant: totaux.avoirs, devis: compte('devis'), devisMontant: totaux.devis },
    });
    const disposition = url.searchParams.has('voir') ? 'inline' : 'attachment';
    return new Response(new Uint8Array(pdf), {
      headers: { ...entetes, 'Content-Type': 'application/pdf', 'Content-Disposition': `${disposition}; filename="SimTech-VO-comptes-${exercice.annee}.pdf"` },
    });
  } catch (erreur) {
    console.error('Rapport financier de l’AG', erreur);
    return new Response('Le rapport n’a pas pu être préparé. Réessaie dans un instant.', { status: 503, headers: { ...entetes, 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}
