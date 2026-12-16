import Link from 'next/link';
import type { PointARegler } from '@/lib/accueil/phrase';
import { Icone } from '@/components/Icone';
import { BoutonDossier } from './BoutonDossier';

/** Un point de l'accueil venu d'un dossier : « Répondre au SDIS A », « Le CIS attend quelqu'un [Je prends] ». */
export function LignePointDossier({ point }: { point: PointARegler }) {
  const id = point.id.replace(/^dossier:/, '');
  return (
    <li className="ligne-point">
      <Link href={`/dossiers/${id}`} className="min-w-0 flex-1">
        <b className="block font-semibold">{point.titre}</b>
        {point.detail && <span className="block truncate text-sm text-doux">Dossier · {point.detail}</span>}
      </Link>
      {point.pour === 'a_prendre'
        ? <BoutonDossier id={id} bouton={{ sorte: 'prendre', libelle: 'Je prends' }} petit />
        : <Link href={`/dossiers/${id}`} aria-hidden="true" tabIndex={-1}><Icone nom="chevron" className="size-4 text-[var(--chevron)]" /></Link>}
    </li>
  );
}
