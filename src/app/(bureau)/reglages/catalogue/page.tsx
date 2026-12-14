import type { Metadata } from 'next';
import Link from 'next/link';
import { FormulairePrix } from '@/components/asso/FormulairePrix';
import { euros } from '@/lib/devis/calcul';
import { lirePrestations } from '@/lib/devis/lecture';
import { LIBELLES_UNITE, type Prestation } from '@/lib/devis/types';
import { exigerBureau } from '@/lib/membres/courant';
import { dateLongue } from '@/lib/pdf/format';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Catalogue des prestations' };

function Resume({ p }: { p: Prestation }) {
  return (
    <span className="flex items-start justify-between gap-4 px-4 py-3.5">
      <span className="min-w-0">
        <b className="block font-semibold leading-snug">{p.libelle}</b>
        <span className="mt-0.5 block text-sm text-doux">
          Par {LIBELLES_UNITE[p.unite][0]}{p.voteLe ? ` · voté le ${dateLongue(p.voteLe)}` : ''}{p.conditions ? ` · ${p.conditions}` : ''}
        </span>
      </span>
      {p.prix === null ? <span className="a-completer">À voter</span> : <span className="prix-catalogue">{euros(p.prix)}</span>}
    </span>
  );
}

/** Les prix votés par le bureau. Les devis ne reprennent que ceux-là. */
export default async function Catalogue() {
  const moi = await exigerBureau();
  const prestations = await lirePrestations();
  const aujourdhui = aujourdhuiParis();
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/reglages" className="retour">‹ Réglages</Link>
      <h1 className="titre-page">Catalogue des prestations</h1>
      <p className="mt-1 text-doux">Les prix votés par le bureau. Ils valent pour les SDIS qui ont déjà la VO en place ; pour les autres, tout est sur devis.</p>
      <ul className="liste mt-6">
        {prestations.map((p) => (
          <li key={p.code}>
            {moi.estAdmin
              ? <details className="ligne-prix"><summary><Resume p={p} /></summary><FormulairePrix prestation={p} aujourdhui={aujourdhui} /></details>
              : <Resume p={p} />}
          </li>
        ))}
      </ul>
      {moi.estAdmin && <p className="aide mt-3">Touche une prestation pour régler son prix après un vote. Chaque changement est noté.</p>}
    </div>
  );
}
