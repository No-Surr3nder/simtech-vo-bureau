import Link from 'next/link';

/** Sur téléphone, en haut des pages rangées dans « Plus » : l'appli installée n'a pas de bouton retour. */
export function RetourPlus() {
  return <Link href="/plus" className="lien-discret lg:hidden">‹ Plus</Link>;
}
