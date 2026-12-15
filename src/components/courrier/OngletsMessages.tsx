import Link from 'next/link';

/** En haut de Messages : nos discussions, les mails de l'asso (contact@), et ma boîte (prénom@). */
export function OngletsMessages({ actif, aTraiter = 0, mesATraiter = 0 }: { actif: 'messages' | 'courrier' | 'boite'; aTraiter?: number; mesATraiter?: number }) {
  const compte = (n: number) => n > 0 && <span className="compte" aria-label={`${n} à traiter`}>{n}</span>;
  return (
    <nav className="segment segment-liens mt-3" aria-label="Messages">
      <Link href="/messages" aria-current={actif === 'messages' ? 'page' : undefined}>Entre nous</Link>
      <Link href="/courrier" aria-current={actif === 'courrier' ? 'page' : undefined}>L’asso{compte(aTraiter)}</Link>
      <Link href="/boite" aria-current={actif === 'boite' ? 'page' : undefined}>Ma boîte{compte(mesATraiter)}</Link>
    </nav>
  );
}
