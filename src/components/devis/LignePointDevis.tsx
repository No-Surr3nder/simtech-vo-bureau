import Link from 'next/link';
import { Icone } from '@/components/Icone';
import type { PointARegler } from '@/lib/accueil/phrase';

/** Un point de l'accueil venu d'un devis ou d'une facture : « Donner ton avis sur le devis du SDIS A », « Relancer le SDIS A ». */
export function LignePointDevis({ point }: { point: PointARegler }) {
  return (
    <li>
      <Link href={point.lien ?? '/dossiers'} className="ligne-point">
        <span className="min-w-0 flex-1">
          <b className="block font-semibold">{point.titre}</b>
          {point.detail && <span className="block truncate text-sm text-doux">{point.id.startsWith('facture:') ? 'Facture' : 'Devis'} · {point.detail}</span>}
        </span>
        <Icone nom="chevron" className="size-4 text-[#c7c7cc]" />
      </Link>
    </li>
  );
}
