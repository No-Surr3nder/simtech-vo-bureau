import { contexteCompta } from '@/lib/compta/contexte';
import { encoderLatin9, fichierFec, nomFec, tableurEcritures } from '@/lib/compta/export';
import { lireJournaux } from '@/lib/compta/lecture';
import { lireIdentite } from '@/lib/asso/lecture';

/** Les fichiers du comptable : le FEC (ISO 8859-15, tabulations) ou le tableur (Excel), d'un exercice. */
export async function GET(requete: Request) {
  const url = new URL(requete.url);
  const { exercice, plan, lignes } = await contexteCompta(url.searchParams.get('annee') ?? undefined);
  if (!exercice) return new Response('Pas encore d’écriture.', { status: 404 });
  const entetes = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  if (url.searchParams.get('format') === 'tableur') {
    return new Response(tableurEcritures(lignes, plan), {
      headers: { ...entetes, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="ecritures-${exercice.annee}.csv"` },
    });
  }
  const [journaux, identite] = await Promise.all([lireJournaux(), lireIdentite()]);
  const corps = encoderLatin9(fichierFec(lignes, plan, journaux));
  return new Response(corps.buffer as ArrayBuffer, {
    headers: { ...entetes, 'Content-Type': 'text/plain; charset=iso-8859-15', 'Content-Disposition': `attachment; filename="${nomFec(identite?.siret, exercice.fin)}"` },
  });
}
