import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { lireDecharge, lireIdentite } from '@/lib/asso/lecture';
import { detailQuantite, montant, quantite } from '@/lib/devis/calcul';
import { lireDevis, lireFormationDuDossier } from '@/lib/devis/lecture';
import { estModifiable } from '@/lib/devis/types';
import { lireClient, lireDossier } from '@/lib/dossiers/lecture';
import { membreCourant } from '@/lib/membres/courant';
import { fabriquerPdfDevis } from '@/lib/pdf/document';
import { datesFormation } from '@/lib/pdf/format';
import { estDuBureau } from '@/lib/roles';
import { aujourdhuiParis } from '@/lib/taches/dates';

const PRIVE = { 'Cache-Control': 'private, no-store' };

/** Un nom de fichier sans accents ni espaces : « Devis-brouillon-SDIS-77.pdf ». */
const pourFichier = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

/** Le PDF d'un devis, fabriqué à la demande pour un brouillon. Bureau seulement ; la base filtre aussi. */
export async function GET(_: NextRequest, { params }: RouteContext<'/devis/[id]/pdf'>) {
  const { id } = await params;
  const moi = await membreCourant();
  if (!moi) return NextResponse.json({ erreur: 'Connexion requise' }, { status: 401, headers: PRIVE });
  if (!estDuBureau(moi.role) || !z.uuid().safeParse(id).success) return new NextResponse('Introuvable', { status: 404, headers: PRIVE });

  const devis = await lireDevis(id);
  if (!devis) return new NextResponse('Introuvable', { status: 404, headers: PRIVE });
  const dossier = await lireDossier(devis.dossier);
  if (!dossier?.client) return new NextResponse('Introuvable', { status: 404, headers: PRIVE });
  const [client, identite, decharge, formation] = await Promise.all([
    lireClient(dossier.client.id), lireIdentite(), lireDecharge(), lireFormationDuDossier(dossier.id),
  ]);
  if (!client) return new NextResponse('Introuvable', { status: 404, headers: PRIVE });

  const dates = formation ? `${datesFormation(formation.jour, formation.jourFin)}${formation.aConfirmer ? ' (à confirmer)' : ''}` : null;
  const pdf = await fabriquerPdfDevis({
    numero: devis.numero, objet: devis.objet, date: devis.emisLe ?? aujourdhuiParis(), validiteJours: devis.validiteJours,
    mentions: devis.mentions, annexeDecharge: devis.annexeDecharge, total: devis.total, identite, decharge,
    brouillon: estModifiable(devis.statut),
    client: { nom: client.nom, service: client.service, adresse: client.adresse, codePostal: client.codePostal, ville: client.ville, siret: client.siret, personnePublique: client.personnePublique },
    formation: dates ? [dates, formation?.lieu].filter(Boolean).join(' · ') : null,
    lignes: devis.lignes.map((l) => {
      const q = quantite(l);
      return { libelle: l.libelle, precision: l.detail, quantite: detailQuantite(l), prix: l.prix, montant: montant(q, l.prix) };
    }),
    accueil: { structure: [client.nom, client.service].filter(Boolean).join(' · '), site: formation?.lieu ?? null, dates },
  });
  const nom = `Devis-${devis.numero ?? 'brouillon'}-${pourFichier(client.nom)}.pdf`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: { ...PRIVE, 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${nom}"` },
  });
}
