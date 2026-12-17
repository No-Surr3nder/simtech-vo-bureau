import type { Metadata } from 'next';
import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { CompteVide, EnteteCompta } from '@/components/compta/EnteteCompta';
import { contexteCompta } from '@/lib/compta/contexte';
import { balance, centimes } from '@/lib/compta/etats';
import { CLASSES, montantOuTiret, soldeSens } from '@/lib/compta/format';
import { euros } from '@/lib/devis/calcul';

export const metadata: Metadata = { title: 'Comptes · Compta' };

/** La balance : chaque compte mouvementé, rangé par classe, avec son solde ; un clic ouvre son grand livre. */
export default async function Comptes({ searchParams }: PageProps<'/compta/comptes'>) {
  const { annee } = await searchParams;
  const { exercices, exercice, plan, lignes } = await contexteCompta(annee);
  if (!exercice) return <div className="contenu contenu-etroit"><EnteteCompta vue="comptes" exercice={null} exercices={[]} /><CompteVide /></div>;
  const soldes = balance(lignes, plan);
  const classes = [...new Set(soldes.map((s) => s.compte.charAt(0)))];
  const total = (cle: 'debit' | 'credit') => centimes(soldes.reduce((t, s) => t + s[cle], 0));
  return (
    <div className="contenu contenu-etroit">
      <EnteteCompta vue="comptes" exercice={exercice} exercices={exercices} />
      <div className="balance-entete mt-5" aria-hidden="true"><span>Compte</span><span>Débit</span><span>Crédit</span><span>Solde</span></div>
      {classes.map((c) => (
        <section key={c}>
          <TitreSection>{c} · {CLASSES[c] ?? 'Autres'}</TitreSection>
          <ul className="liste">
            {soldes.filter((s) => s.compte.startsWith(c)).map((s) => (
              <li key={s.compte}>
                <Link href={`/compta/comptes/${s.compte}?annee=${exercice.annee}`} className="rang-balance">
                  <span className="numero-compte">{s.compte}</span>
                  <span className="min-w-0 truncate">{s.libelle}</span>
                  <span className="montant colonne-large">{montantOuTiret(s.debit)}</span>
                  <span className="montant colonne-large">{montantOuTiret(s.credit)}</span>
                  <span className="montant">{soldeSens(s.solde)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <ul className="liste mt-4">
        <li className="rang-balance rang-total">
          <span />
          <span>Total</span>
          <span className="montant colonne-large">{euros(total('debit'))}</span>
          <span className="montant colonne-large">{euros(total('credit'))}</span>
          <span className="montant">{total('debit') === total('credit') ? 'équilibré' : 'écart'}</span>
        </li>
      </ul>
    </div>
  );
}
