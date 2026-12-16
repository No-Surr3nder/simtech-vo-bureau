import Link from 'next/link';
import { Icone } from '@/components/Icone';
import type { PointARegler } from '@/lib/accueil/phrase';

const SORTE: Record<string, string> = { devis: 'Devis', facture: 'Facture', avoir: 'Avoir', mail: 'Mail', courrier: 'Courrier', boite: 'Ma boîte', frais: 'Frais' };

/** Un point de l'accueil qui mène ailleurs (devis, facture, avoir, mail) : « Donner ton avis sur le devis du SDIS A », « Répondre au SDIS A ». */
export function LignePointDevis({ point }: { point: PointARegler }) {
  return (
    <li>
      <Link href={point.lien ?? '/dossiers'} className="ligne-point">
        <span className="min-w-0 flex-1">
          <b className="block font-semibold">{point.titre}</b>
          {point.detail && <span className="block truncate text-sm text-doux">{SORTE[point.id.split(':')[0]] ?? 'Devis'} · {point.detail}</span>}
        </span>
        <Icone nom="chevron" className="size-4 text-[var(--chevron)]" />
      </Link>
    </li>
  );
}
