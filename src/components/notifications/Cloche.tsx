import Link from 'next/link';
import { Icone } from '@/components/Icone';
import { libelleNonLues } from '@/lib/notifications/format';

/** La cloche : mène à l'activité, avec le nombre de nouveautés. */
export function Cloche({ nombre, className = '' }: { nombre: number; className?: string }) {
  return (
    <Link href="/activite" className={`cloche ${className}`} aria-label={`Activité : ${libelleNonLues(nombre)}`}>
      <Icone nom="cloche" className="size-[21px]" />
      {nombre > 0 && <span className="cloche-nombre" aria-hidden="true">{nombre > 99 ? '99+' : nombre}</span>}
    </Link>
  );
}
