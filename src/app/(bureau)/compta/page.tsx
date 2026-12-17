import type { Metadata } from 'next';
import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { Icone } from '@/components/Icone';
import { CarteEcriture } from '@/components/compta/Montants';
import { CompteVide, EnteteCompta } from '@/components/compta/EnteteCompta';
import { SoldeDepart } from '@/components/compta/SoldeDepart';
import { compterARapprocher } from '@/lib/banque/garde';
import { contexteCompta } from '@/lib/compta/contexte';
import { balance, compteDeResultat, controles, ecritures, resume } from '@/lib/compta/etats';
import { lireDebutCompta } from '@/lib/compta/lecture';
import { euros } from '@/lib/devis/calcul';
import { traiteLesFrais } from '@/lib/frais/lecture';

export const metadata: Metadata = { title: 'Compta' };

/** Le résumé de l'exercice : ce qui est entré, sorti, ce qui reste ; les contrôles ; les fichiers du comptable. */
export default async function Compta({ searchParams }: PageProps<'/compta'>) {
  const { annee } = await searchParams;
  const [{ exercices, exercice, plan, lignes }, [debut, aRapprocher], traite] = await Promise.all([
    contexteCompta(annee), lireDebutCompta().then((d) => Promise.all([d, compterARapprocher(d)])), traiteLesFrais(),
  ]);
  const depart = lignes.filter((l) => l.source === 'a_nouveau' && !l.annulee && l.compte === '512');
  const soldeDepart = depart.length ? depart.reduce((t, l) => t + l.debit - l.credit, 0) : null;
  const premier = !exercice || exercice.annee === Number(debut.slice(0, 4));
  const saisie = traite && premier && !exercice?.closLe && <div className="mt-6"><SoldeDepart debut={debut} actuel={soldeDepart} /></div>;

  if (!exercice) {
    return (
      <div className="contenu contenu-etroit">
        <EnteteCompta vue="resume" exercice={null} exercices={[]} />
        <CompteVide />
        {saisie}
      </div>
    );
  }
  const soldes = balance(lignes, plan);
  const r = compteDeResultat(soldes);
  const chiffres = resume(soldes, r);
  const verif = controles(lignes, exercice.dernierNumero);
  const dernieres = ecritures(lignes).reverse().slice(0, 4);
  const q = `?annee=${exercice.annee}`;
  return (
    <div className="contenu contenu-etroit">
      <EnteteCompta vue="resume" exercice={exercice} exercices={exercices} />

      <div className="carte chiffres-compta mt-5">
        <div><span>Produits</span><b>{euros(chiffres.produits)}</b></div>
        <div><span>Charges</span><b>{euros(chiffres.charges)}</b></div>
        <div><span>{chiffres.resultat >= 0 ? 'Excédent' : 'Déficit'}</span><b className={chiffres.resultat >= 0 ? 'text-[var(--vert)]' : 'text-[var(--rouge)]'}>{euros(chiffres.resultat)}</b></div>
      </div>
      <ul className="liste mt-3">
        <li className="rang-compta"><span className="min-w-0 flex-1">Banque, selon la compta</span><span className="montant">{euros(chiffres.banque)}</span></li>
        <li className="rang-compta"><span className="min-w-0 flex-1">À encaisser (clients)</span><span className="montant">{euros(chiffres.aEncaisser)}</span></li>
        <li className="rang-compta"><span className="min-w-0 flex-1">Dû aux membres (frais)</span><span className="montant">{euros(chiffres.duAuxMembres)}</span></li>
        {chiffres.dons > 0 && <li className="rang-compta"><span className="min-w-0 flex-1">Dons (frais laissés à l’asso)</span><span className="montant">{euros(chiffres.dons)}</span></li>}
      </ul>

      {saisie}

      <TitreSection>Contrôles</TitreSection>
      <ul className="liste">
        <li className="rang-compta">
          <Icone nom={verif.equilibre ? 'coche' : 'croix'} className={`size-4 ${verif.equilibre ? 'text-[var(--vert)]' : 'text-[var(--rouge)]'}`} />
          <span className="min-w-0 flex-1">{verif.equilibre ? 'Débit = crédit' : 'Débit et crédit ne tombent pas juste'}</span>
          <span className="montant text-doux">{euros(verif.debit)}</span>
        </li>
        <li className="rang-compta">
          <Icone nom={verif.sansTrou ? 'coche' : 'croix'} className={`size-4 ${verif.sansTrou ? 'text-[var(--vert)]' : 'text-[var(--rouge)]'}`} />
          <span className="min-w-0 flex-1">{verif.sansTrou ? 'Numérotation sans trou' : `Numéros manquants : ${verif.manquants.join(', ')}`}</span>
          <span className="text-sm text-doux">{verif.ecritures} écriture{verif.ecritures > 1 ? 's' : ''}</span>
        </li>
        <li>
          <Link href="/compta/banque" className="rang-compta">
            <Icone nom={aRapprocher === 0 ? 'coche' : 'croix'} className={`size-4 ${aRapprocher === 0 ? 'text-[var(--vert)]' : 'text-[var(--ambre)]'}`} />
            <span className="min-w-0 flex-1">{aRapprocher === 0 ? 'Banque rapprochée' : `${aRapprocher} mouvement${aRapprocher > 1 ? 's' : ''} de la banque à rapprocher`}</span>
            <Icone nom="chevron" className="size-4 text-[var(--chevron)]" />
          </Link>
        </li>
      </ul>

      <TitreSection>Pour le comptable</TitreSection>
      <div className="flex flex-wrap gap-2">
        <a href={`/compta/export${q}&format=fec`} download className="bouton bouton-secondaire bouton-petit"><Icone nom="telecharger" className="size-4" />Fichier FEC</a>
        <a href={`/compta/export${q}&format=tableur`} download className="bouton bouton-secondaire bouton-petit"><Icone nom="telecharger" className="size-4" />Tableur (Excel)</a>
        <a href={`/compta/bilan-ag${q}`} download className="bouton bouton-secondaire bouton-petit"><Icone nom="telecharger" className="size-4" />Rapport financier (AG)</a>
        <a href={`/compta/pieces${q}`} className="bouton bouton-secondaire bouton-petit">Registre des pièces</a>
      </div>
      <p className="mt-2 text-sm text-doux">Le FEC est le fichier des écritures que lisent les logiciels des comptables. Plan de comptes des associations, à faire valider par le comptable.</p>

      {dernieres.length > 0 && (
        <>
          <TitreSection lien={{ href: `/compta/journal${q}`, libelle: 'Tout le journal' }}>Dernières écritures</TitreSection>
          <div className="grid gap-3">{dernieres.map((e) => <CarteEcriture key={e.id} ecriture={e} annee={exercice.annee} />)}</div>
        </>
      )}
      <p className="mt-6 text-sm text-doux"><Link href="/argent" className="lien-detail">Argent</Link> : la vraie banque (Qonto), les factures à encaisser, les frais à rembourser.</p>
    </div>
  );
}
