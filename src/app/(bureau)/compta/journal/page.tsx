import type { Metadata } from 'next';
import Link from 'next/link';
import { CarteEcriture } from '@/components/compta/Montants';
import { CompteVide, EnteteCompta } from '@/components/compta/EnteteCompta';
import { contexteCompta } from '@/lib/compta/contexte';
import { ecritures } from '@/lib/compta/etats';
import { JOURNAUX } from '@/lib/compta/types';

export const metadata: Metadata = { title: 'Journal · Compta' };

/** Le journal : toutes les écritures de l'exercice, dans l'ordre des numéros ; un journal à la fois si on veut. */
export default async function Journal({ searchParams }: PageProps<'/compta/journal'>) {
  const { annee, journal } = await searchParams;
  const { exercices, exercice, lignes } = await contexteCompta(annee);
  if (!exercice) return <div className="contenu contenu-etroit"><EnteteCompta vue="journal" exercice={null} exercices={[]} /><CompteVide /></div>;
  const presents = Object.keys(JOURNAUX).filter((j) => lignes.some((l) => l.journal === j));
  const choisi = typeof journal === 'string' && presents.includes(journal) ? journal : undefined;
  const liste = ecritures(lignes, choisi);
  const q = (j?: string) => `/compta/journal?annee=${exercice.annee}${j ? `&journal=${j}` : ''}`;
  return (
    <div className="contenu contenu-etroit">
      <EnteteCompta vue="journal" exercice={exercice} exercices={exercices} />
      {presents.length > 1 && (
        <nav className="segment segment-liens segment-defilant mt-4" aria-label="Journaux">
          <Link href={q()} aria-current={!choisi ? 'page' : undefined}>Tous</Link>
          {presents.map((j) => <Link key={j} href={q(j)} aria-current={choisi === j ? 'page' : undefined}>{JOURNAUX[j]}</Link>)}
        </nav>
      )}
      <p className="meta mt-4">{liste.length} écriture{liste.length > 1 ? 's' : ''} · débit à gauche, crédit à droite</p>
      <div className="mt-3 grid gap-3">{liste.map((e) => <CarteEcriture key={e.id} ecriture={e} annee={exercice.annee} />)}</div>
    </div>
  );
}
