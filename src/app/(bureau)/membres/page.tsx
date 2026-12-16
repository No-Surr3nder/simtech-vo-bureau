import type { Metadata } from 'next';
import { Avatar, TitreSection } from '@/components/Elements';
import { LigneAnnuaire } from '@/components/membres/LigneAnnuaire';
import { lireAnnuaire } from '@/lib/membres/annuaire';
import { changerAccesAction } from '@/lib/membres/actions';
import { exigerBureau } from '@/lib/membres/courant';
import { libelleRole } from '@/lib/roles';
import { aujourdhuiParis } from '@/lib/taches/dates';
import { FormulaireInvitation } from './FormulaireInvitation';
import { RenvoyerInvitation } from './RenvoyerInvitation';
import { RetourPlus } from '@/components/RetourPlus';

export const metadata: Metadata = { title: 'Membres' };

/** Les membres : l'annuaire du bureau et des formateurs ; pour un administrateur, les accès. */
export default async function Membres() {
  const moi = await exigerBureau();
  const aujourdhui = aujourdhuiParis();
  const annuaire = await lireAnnuaire();
  const actifs = annuaire.filter((m) => m.actif);
  const bureau = actifs.filter((m) => m.role !== 'formateur');
  const formateurs = actifs.filter((m) => m.role === 'formateur');

  return (
    <div className="contenu contenu-etroit">
      <RetourPlus />
      <h1 className="titre-page">Membres</h1>
      <TitreSection>Le bureau · {bureau.length}</TitreSection>
      <ul className="liste">{bureau.map((m) => <LigneAnnuaire key={m.id} fiche={m} moi={moi.id} aujourdhui={aujourdhui} />)}</ul>
      <TitreSection>Formateurs · {formateurs.length}</TitreSection>
      {formateurs.length > 0
        ? <ul className="liste">{formateurs.map((m) => <LigneAnnuaire key={m.id} fiche={m} moi={moi.id} aujourdhui={aujourdhui} />)}</ul>
        : <p className="carte p-4 text-doux">Pas encore de formateur. {moi.estAdmin ? 'Ajoute-le plus bas avec le rôle Formateur : il ne verra que ses sessions, ses supports et ses frais.' : 'Un administrateur peut en ajouter.'}</p>}

      {moi.estAdmin && (
        <>
          <TitreSection>Accès</TitreSection>
          <ul className="liste">
            {annuaire.map((m) => (
              <li key={m.id} className={`ligne ${m.actif ? '' : 'opacity-60'}`}>
                <Avatar prenom={m.prenom} taille="size-7" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{m.prenom} {m.nom}</span>
                  <span className="block truncate text-sm text-doux">{libelleRole(m.role)}{m.estAdmin ? ' · administrateur' : ''} · {m.email}</span>
                </span>
                <span className={`etat ${!m.actif ? 'etat-attente' : m.connecte ? 'etat-fini' : 'etat-neutre'}`}>{!m.actif ? 'Accès retiré' : m.connecte ? 'Actif' : 'Invité'}</span>
                {m.actif && !m.connecte && <RenvoyerInvitation id={m.id} />}
                {m.id !== moi.id && (
                  <form action={changerAccesAction}>
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="actif" value={m.actif ? 'non' : 'oui'} />
                    <button type="submit" className="lien-discret">{m.actif ? 'Retirer l’accès' : 'Rendre l’accès'}</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          <TitreSection>Ajouter un membre</TitreSection>
          <FormulaireInvitation />
        </>
      )}
    </div>
  );
}
