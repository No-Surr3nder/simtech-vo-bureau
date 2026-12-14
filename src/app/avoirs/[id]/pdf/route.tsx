import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { lireAvoir } from '@/lib/avoirs/lecture';
import { pdfDeLAvoir } from '@/lib/avoirs/pdf';
import { membreCourant } from '@/lib/membres/courant';
import { PdfAltere } from '@/lib/pieces/archive';
import { estDuBureau } from '@/lib/roles';

const PRIVE = { 'Cache-Control': 'private, no-store' };

/** Le PDF d'un avoir : l'archive s'il est validé, sinon fabriqué à la demande. Bureau seulement. */
export async function GET(requete: NextRequest, { params }: RouteContext<'/avoirs/[id]/pdf'>) {
  const { id } = await params;
  const moi = await membreCourant();
  if (!moi) return NextResponse.json({ erreur: 'Connexion requise' }, { status: 401, headers: PRIVE });
  if (!estDuBureau(moi.role) || !z.uuid().safeParse(id).success) return new NextResponse('Introuvable', { status: 404, headers: PRIVE });
  const avoir = await lireAvoir(id);
  if (!avoir) return new NextResponse('Introuvable', { status: 404, headers: PRIVE });
  try {
    const resultat = await pdfDeLAvoir(avoir);
    if (!resultat) return new NextResponse('Introuvable', { status: 404, headers: PRIVE });
    const disposition = requete.nextUrl.searchParams.has('telecharger') ? 'attachment' : 'inline';
    return new NextResponse(new Uint8Array(resultat.pdf), {
      headers: {
        ...PRIVE, 'Content-Type': 'application/pdf', 'Content-Disposition': `${disposition}; filename="${resultat.nom}"`,
        ...(resultat.empreinte ? { 'X-Empreinte-SHA256': resultat.empreinte } : {}),
      },
    });
  } catch (erreur) {
    console.error('PDF d’un avoir', erreur);
    const altere = erreur instanceof PdfAltere;
    return new NextResponse(altere ? 'Le PDF archivé ne correspond plus à son empreinte. Préviens un administrateur.' : 'Le PDF n’a pas pu être préparé. Réessaie dans un instant.', {
      status: altere ? 409 : 503, headers: { ...PRIVE, 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}
