import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { ListeDevis } from '@/components/devis/ListeDevis';
import { LigneDossier } from '@/components/dossiers/LigneDossier';
import type { DevisResume } from '@/lib/devis/types';
import type { TesteurDuClient } from '@/lib/beta/sdis';
import { ListeFactures } from '@/components/factures/ListeFactures';
import type { FactureResume } from '@/lib/factures/types';
import type { Client, Contact, Dossier } from '@/lib/dossiers/types';
import { SupprimerPourDeBon } from '@/components/SupprimerPourDeBon';
import { supprimerClientAction } from '@/lib/dossiers/actions';
import { Contacts } from './Contacts';

const AC = <span className="a-completer">[à compléter]</span>;

/** La fiche d'un client : ce qu'il faut pour le devis, les personnes, ses dossiers. */
interface Props {
  client: Client; contacts: Contact[]; dossiers: Dossier[];
  /** Tous ses devis, tous dossiers confondus : l'archive consultable. */
  devis: (DevisResume & { dossierTitre: string })[];
  factures: (FactureResume & { dossierTitre: string })[];
  moi: string; aujourdhui: string;
  /** Un administrateur peut supprimer un client d'essai. */
  admin?: boolean;
  /** Les testeurs SimFlow accolés à ce SDIS. */
  testeurs?: TesteurDuClient[];
}

export function VueClient({ client: c, contacts, dossiers, devis, factures, moi, aujourdhui, admin = false, testeurs = [] }: Props) {
  const adresse = [c.adresse, [c.codePostal, c.ville].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return (
    <div className="contenu contenu-etroit">
      <Link href="/clients" className="lien-discret">‹ Clients</Link>
      <div className="entete-detail mt-2">
        <div className="min-w-0">
          <h1 className="titre-page">{c.nom}</h1>
          {c.service && <p className="meta mt-1">{c.service}</p>}
        </div>
        <Link href={`/dossiers/nouveau?client=${c.id}`} className="bouton bouton-principal">Nouveau dossier</Link>
      </div>

      <TitreSection lien={{ href: `/clients/${c.id}/modifier`, libelle: 'Modifier' }}>Pour le devis et la facture</TitreSection>
      <dl className="liste details">
        <div><dt>Adresse</dt><dd>{adresse || AC}</dd></div>
        <div><dt>SIRET</dt><dd className="font-mono">{c.siret ? c.siret.replace(/(\d{3})(\d{3})(\d{3})(\d{5})/, '$1 $2 $3 $4') : AC}</dd></div>
        <div><dt>Facturation</dt><dd>{c.personnePublique ? 'Chorus Pro (personne publique)' : 'Facture par mail'}</dd></div>
        <div><dt>VO en place</dt><dd>{c.voEnPlace === true ? 'Oui : la grille votée s’applique' : c.voEnPlace === false ? 'Non : tout est sur devis' : <span className="a-completer">à vérifier</span>}</dd></div>
      </dl>
      {c.note && <p className="carte mt-3 whitespace-pre-line p-4">{c.note}</p>}

      <TitreSection>Les personnes</TitreSection>
      <Contacts client={c.id} contacts={contacts} />

      <TitreSection>Ses dossiers</TitreSection>
      {dossiers.length > 0
        ? <ul className="liste">{dossiers.map((d) => <LigneDossier key={d.id} dossier={d} moi={moi} aujourdhui={aujourdhui} />)}</ul>
        : <p className="carte p-4 text-doux">Aucun dossier pour ce client.</p>}

      <TitreSection>Ses devis</TitreSection>
      {devis.length > 0
        ? <ListeDevis devis={devis} aujourdhui={aujourdhui} />
        : <p className="carte p-4 text-doux">Aucun devis pour ce client. Ils se préparent depuis un dossier.</p>}

      <TitreSection>Ses factures</TitreSection>
      {factures.length > 0
        ? <ListeFactures factures={factures} aujourdhui={aujourdhui} />
        : <p className="carte p-4 text-doux">Aucune facture pour ce client. Elles se préparent depuis le devis accepté.</p>}

      {testeurs.length > 0 && (
        <>
          <TitreSection lien={{ href: '/simflow', libelle: 'Gérer' }}>{`Ses testeurs SimFlow · ${testeurs.length}`}</TitreSection>
          <ul className="liste">
            {testeurs.map((t) => (
              <li key={t.email} className="ligne">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{t.nom ?? t.email}</span>
                  {t.nom && <span className="block truncate text-sm text-doux">{t.email}</span>}
                  {t.usage && <span className="block truncate text-sm">{t.usage}</span>}
                </span>
                {t.etat && <span className={`etat ${t.actif ? 'etat-fini' : 'etat-neutre'}`}>{t.etat}</span>}
              </li>
            ))}
          </ul>
        </>
      )}

      {admin && (
        <div className="mt-10">
          <SupprimerPourDeBon quoi="ce client" supprimer={supprimerClientAction.bind(null, c.id)}
            explication={`Pour un essai ou une erreur : le client, ses personnes et ses ${dossiers.length > 1 ? `${dossiers.length} dossiers` : 'dossiers'} (devis et factures en brouillon, tâches, formations) sont effacés, et ses testeurs SimFlow détachés. Avec une pièce numérotée, c’est refusé.`} />
        </div>
      )}
    </div>
  );
}
