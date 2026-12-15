import Link from 'next/link';
import { Avatar } from '@/components/Elements';
import { Icone } from '@/components/Icone';
import type { FicheAnnuaire } from '@/lib/membres/annuaire';
import { lienTelephone } from '@/lib/membres/telephone';
import { libelleRole } from '@/lib/roles';
import { jourEtMois } from '@/lib/taches/dates';

/** Une personne de l'annuaire : son rôle, si elle est absente, et de quoi l'appeler ou lui écrire. */
export function LigneAnnuaire({ fiche: m, moi, aujourdhui }: { fiche: FicheAnnuaire; moi: string; aujourdhui: string }) {
  const appel = lienTelephone(m.telephone);
  // Absent : c'est ce qui compte aujourd'hui, avant le rôle.
  const sous = m.absentJusquau ? `Absent jusqu’au ${jourEtMois(m.absentJusquau, aujourdhui)}` : libelleRole(m.role);
  return (
    <li className="ligne">
      <Link href={`/membres/${m.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar prenom={m.prenom} taille="size-9" />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{m.prenom} {m.nom}{m.id === moi && <span className="font-normal text-doux"> · toi</span>}</span>
          <span className={`block truncate text-sm ${m.absentJusquau ? 'text-[var(--ambre)]' : 'text-doux'}`}>{sous}</span>
        </span>
      </Link>
      {m.id !== moi && (
        <span className="contacts-membre">
          {appel && <a href={appel} className="bouton-rond" aria-label={`Appeler ${m.prenom}`}><Icone nom="telephone" /></a>}
          <a href={`mailto:${m.email}`} className="bouton-rond" aria-label={`Écrire à ${m.prenom}`}><Icone nom="enveloppe" /></a>
        </span>
      )}
    </li>
  );
}
