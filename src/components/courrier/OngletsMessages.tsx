import Link from 'next/link';

/** En haut de Messages : nos discussions, ou les mails de l'asso (contact@). */
export function OngletsMessages({ actif, aTraiter = 0 }: { actif: 'messages' | 'courrier'; aTraiter?: number }) {
  return (
    <nav className="segment segment-liens mt-3" aria-label="Messages">
      <Link href="/messages" aria-current={actif === 'messages' ? 'page' : undefined}>Entre nous</Link>
      <Link href="/courrier" aria-current={actif === 'courrier' ? 'page' : undefined}>
        Mails de l’asso{aTraiter > 0 && <span className="compte" aria-label={`${aTraiter} à traiter`}>{aTraiter}</span>}
      </Link>
    </nav>
  );
}
