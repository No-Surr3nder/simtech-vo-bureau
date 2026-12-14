import type { Metadata } from 'next';
import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { BoutonDecharge } from '@/components/asso/BoutonDecharge';
import { FormulaireIdentite } from '@/components/asso/FormulaireIdentite';
import { lireDecharge, lireIdentite } from '@/lib/asso/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { dateLongue, typo } from '@/lib/pdf/format';

export const metadata: Metadata = { title: 'L’asso' };

const AC = <span className="a-completer">[à compléter]</span>;
const ou = (v?: string | null) => (v?.trim() ? v : AC);

/** Ce qui sort sur les devis et les factures, et la décharge jointe aux devis. */
export default async function ReglagesAsso() {
  const moi = await exigerBureau();
  const [identite, decharge] = await Promise.all([lireIdentite(), lireDecharge()]);
  const i = identite;
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/reglages" className="retour">‹ Réglages</Link>
      <h1 className="titre-page">L’asso</h1>
      <p className="mt-1 text-doux">Ce qui sort sur les devis et les factures. {moi.estAdmin ? 'Chaque changement est noté.' : 'Seuls les administrateurs le changent.'}</p>

      {moi.estAdmin ? <FormulaireIdentite identite={identite} /> : (
        <>
          <TitreSection>Sur les devis et les factures</TitreSection>
          <dl className="liste details">
            <div><dt>Nom légal</dt><dd>{ou(i?.nom_legal)}</dd></div>
            <div><dt>RNA · SIRET</dt><dd className="font-mono">{ou(i?.rna)} · {ou(i?.siret)}</dd></div>
            <div><dt>Siège</dt><dd>{i?.siege.adresse ? `${i.siege.adresse}, ${i.siege.code_postal} ${i.siege.ville}` : AC}</dd></div>
            <div><dt>Mention TVA</dt><dd>{ou(i?.tva.mention)}</dd></div>
            <div><dt>Assurance RC</dt><dd>{i?.assurance.assureur ? `${i.assurance.assureur} · ${i.assurance.police}` : AC}</dd></div>
            <div><dt>Paiement</dt><dd>{i?.conditions_paiement.delai_jours ?? 30} jours</dd></div>
          </dl>
        </>
      )}

      <section id="decharge" className="scroll-mt-6">
        <TitreSection lien={moi.estAdmin && decharge ? { href: '/reglages/asso/decharge', libelle: 'Corriger le texte' } : undefined}>Décharge de responsabilité</TitreSection>
        {decharge ? (
          <>
            <dl className="liste details">
              <div>
                <dt>Texte</dt>
                <dd>{decharge.statut === 'validé'
                  ? <span className="etat etat-fini">Validé{decharge.valide_le ? ` le ${dateLongue(decharge.valide_le)}` : ''}</span>
                  : <span className="etat etat-attente">Projet, à faire relire par l’assureur</span>}</dd>
              </div>
            </dl>
            <ol className="carte articles-decharge mt-3">
              {decharge.articles.map(([titre, texte], n) => (
                <li key={n}><b className="font-semibold">{typo(titre)}</b><span className="text-[14.5px] leading-relaxed text-texte">{typo(texte)}</span></li>
              ))}
            </ol>
            {decharge.encadre && <p className="bandeau-clos text-[14px]">{typo(decharge.encadre)}</p>}
            {moi.estAdmin && (
              <div className="mt-4 grid gap-2">
                <div><BoutonDecharge valide={decharge.statut === 'validé'} /></div>
                <p className="aide">Jointe en page 2 des devis, à signer avec eux. Tant qu’elle est en projet, les devis qui la joignent restent en brouillon.</p>
              </div>
            )}
          </>
        ) : <p className="carte p-4 text-doux">Le texte de la décharge n’est pas encore enregistré.</p>}
      </section>
    </div>
  );
}
