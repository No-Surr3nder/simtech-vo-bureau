import Link from 'next/link';
import { Avatar } from '@/components/Elements';
import { etatDossier, nomDossier, objetDossier } from '@/lib/dossiers/format';
import { LIBELLES_ETAPE, type Dossier } from '@/lib/dossiers/types';

/** Un dossier dans une liste : le client, l'objet, l'étape et où il en est, et qui s'en occupe. */
export function LigneDossier({ dossier: d, moi, aujourdhui, selectionnee = false }: { dossier: Dossier; moi: string; aujourdhui: string; selectionnee?: boolean }) {
  const etat = etatDossier(d, aujourdhui);
  const etiquette = d.closLe ? null : d.sorte === 'projet' ? 'Projet' : d.etape ? LIBELLES_ETAPE[d.etape] : null;
  return (
    <li className={`ligne-dossier ${selectionnee ? 'selectionnee' : ''} ${d.closLe ? 'clos' : ''}`}>
      <Link href={`/dossiers/${d.id}`} aria-current={selectionnee ? 'page' : undefined}>
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <b className="nom-dossier">{nomDossier(d)}</b>
            <span className="block truncate text-[14px] text-texte">{objetDossier(d, aujourdhui)}</span>
          </span>
          {d.responsable
            ? (
              <span className="qui">
                <Avatar prenom={d.responsable.prenom} taille="size-5" />
                {d.binome && <span className="-ml-2.5 rounded-full ring-2 ring-[var(--carte)]"><Avatar prenom={d.binome.prenom} taille="size-5" /></span>}
                {d.responsable.id === moi ? 'Toi' : d.responsable.prenom}{d.binome ? ` et ${d.binome.id === moi ? 'toi' : d.binome.prenom}` : ''}
              </span>
            )
            : <span className="a-prendre">À prendre</span>}
        </span>
        <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
          {etiquette && <span className="etiquette-etape">{etiquette}</span>}
          <span className={`ton-${etat.ton}`}>{etat.texte}</span>
        </span>
      </Link>
    </li>
  );
}
