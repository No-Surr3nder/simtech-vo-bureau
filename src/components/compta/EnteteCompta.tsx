import Link from 'next/link';
import type { Exercice } from '@/lib/compta/types';

export type VueCompta = 'resume' | 'banque' | 'pieces' | 'journal' | 'comptes' | 'resultat' | 'bilan';
const VUES: { vue: VueCompta; href: string; libelle: string }[] = [
  { vue: 'resume', href: '/compta', libelle: 'Résumé' },
  { vue: 'banque', href: '/compta/banque', libelle: 'Banque' },
  { vue: 'pieces', href: '/compta/pieces', libelle: 'Pièces' },
  { vue: 'journal', href: '/compta/journal', libelle: 'Journal' },
  { vue: 'comptes', href: '/compta/comptes', libelle: 'Comptes' },
  { vue: 'resultat', href: '/compta/resultat', libelle: 'Résultat' },
  { vue: 'bilan', href: '/compta/bilan', libelle: 'Bilan' },
];

/** En haut de chaque écran de compta : le titre, l'exercice (et les autres), les vues. */
export function EnteteCompta({ vue, exercice, exercices }: { vue: VueCompta; exercice: Exercice | null; exercices: Exercice[] }) {
  const annee = exercice ? `?annee=${exercice.annee}` : '';
  const ici = VUES.find((v) => v.vue === vue)!.href;
  return (
    <>
      <Link href="/argent" className="retour lg:hidden">‹ Argent</Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="titre-page">Compta</h1>
          {vue === 'banque'
            ? <p className="meta mt-0.5">La banque face à la compta</p>
            : exercice && <p className="meta mt-0.5">Exercice {exercice.annee}{exercice.closLe ? ' · clos' : ' · en cours'}</p>}
        </div>
        {exercices.length > 1 && vue !== 'banque' && (
          <nav className="segment segment-liens" aria-label="Exercice">
            {[...exercices].reverse().map((e) => (
              <Link key={e.annee} href={`${ici}?annee=${e.annee}`} aria-current={e.annee === exercice?.annee ? 'page' : undefined}>{e.annee}</Link>
            ))}
          </nav>
        )}
      </div>
      <nav className="segment segment-liens segment-defilant mt-4" aria-label="Vues de la compta">
        {VUES.map((v) => <Link key={v.vue} href={`${v.href}${annee}`} aria-current={v.vue === vue ? 'page' : undefined}>{v.libelle}</Link>)}
      </nav>
    </>
  );
}

/** Rien encore : la compta démarre à la première écriture. */
export function CompteVide({ children }: { children?: React.ReactNode }) {
  return (
    <div className="carte mt-6 p-5">
      <p className="font-semibold">Pas encore d’écriture.</p>
      <p className="mt-1 text-doux">La compta se tient toute seule : elle démarre à la première facture validée, au premier frais envoyé.</p>
      {children}
    </div>
  );
}
