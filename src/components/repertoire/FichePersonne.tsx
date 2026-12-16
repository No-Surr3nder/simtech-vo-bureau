import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { Icone, type NomTrace } from '@/components/Icone';
import { lienTelephone } from '@/lib/membres/telephone';
import { quandDansLaListe } from '@/lib/messages/format';
import { initiales, nomComplet } from '@/lib/repertoire/format';
import { LIBELLES_CATEGORIE, type Echange, type Personne } from '@/lib/repertoire/types';

/** La fiche d'une personne : qui elle est, comment la joindre, ce qu'on s'est écrit. */
export function FichePersonne({ personne: p, echanges, aujourdhui }: { personne: Personne; echanges: Echange[]; aujourdhui: string }) {
  const appel = lienTelephone(p.telephone) ?? (p.telephone ? `tel:${p.telephone.replace(/[^0-9+]/g, '')}` : null);
  const ecrire = p.email ? `/courrier/nouveau?a=${encodeURIComponent(p.email)}` : null;
  return (
    <div className="fiche-personne">
      <Link href="/repertoire" className="retour lg:hidden">‹ Répertoire</Link>
      <header className="entete-personne">
        <span aria-hidden="true" className={`pastille-personne grande categorie-${p.categorie}`}>{initiales(p)}</span>
        <h1 className="titre-page">{nomComplet(p)}</h1>
        {(p.fonction || p.client || p.organisme) && (
          <p className="text-doux">
            {p.fonction}{p.fonction && (p.client || p.organisme) ? ' · ' : ''}
            {p.client ? <Link href={`/clients/${p.client.id}`} className="font-semibold text-encre">{p.client.nom}</Link> : p.organisme}
          </p>
        )}
        <span className={`etiquette-categorie categorie-${p.categorie}`}>{LIBELLES_CATEGORIE[p.categorie].une}</span>
      </header>

      <nav className="actions-personne" aria-label="Joindre">
        <Action href={ecrire} icone="enveloppe" libelle="Écrire" />
        <Action href={appel} icone="telephone" libelle="Appeler" externe />
        <Action href={`/repertoire/${p.id}/vcard`} icone="ajouter" libelle="Mes contacts" externe telecharger />
        <Action href={`/repertoire/${p.id}/modifier`} icone="crayon" libelle="Modifier" />
      </nav>

      <TitreSection>Coordonnées</TitreSection>
      <dl className="liste details">
        <div><dt>Mail</dt><dd className="min-w-0 truncate">{p.email ? <Link href={ecrire!} className="lien-detail">{p.email}</Link> : <span className="text-doux">—</span>}</dd></div>
        <div><dt>Téléphone</dt><dd>{p.telephone ? (appel ? <a href={appel} className="lien-detail">{p.telephone}</a> : p.telephone) : <span className="text-doux">—</span>}</dd></div>
        {p.client
          ? <div><dt>Client</dt><dd className="min-w-0 truncate"><Link href={`/clients/${p.client.id}`} className="lien-detail">{p.client.nom} ›</Link></dd></div>
          : <div><dt>Structure</dt><dd className="min-w-0 truncate">{p.organisme ?? <span className="text-doux">—</span>}</dd></div>}
      </dl>

      {p.note && (
        <>
          <TitreSection>Note du bureau</TitreSection>
          <p className="carte note-personne">{p.note}</p>
        </>
      )}

      {p.email && (
        <>
          <TitreSection lien={ecrire ? { href: ecrire, libelle: 'Écrire' } : undefined}>Derniers échanges</TitreSection>
          {echanges.length > 0 ? (
            <ul className="liste">
              {echanges.map((e) => (
                <li key={e.id}>
                  <Link href={e.lien} className="ligne">
                    <span className={`sens-echange ${e.sortant ? 'envoye' : 'recu'}`} aria-label={e.sortant ? 'Envoyé' : 'Reçu'}>
                      <Icone nom="fleche" className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{e.objet}</span>
                    <span className="flex-none text-sm text-doux">{quandDansLaListe(e.le, aujourdhui)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="carte p-4 text-doux">Aucun mail échangé avec cette adresse pour l’instant.</p>
          )}
        </>
      )}
    </div>
  );
}

function Action({ href, icone, libelle, externe = false, telecharger = false }: { href: string | null; icone: NomTrace; libelle: string; externe?: boolean; telecharger?: boolean }) {
  const contenu = <><span className="rond-action"><Icone nom={icone} /></span><span>{libelle}</span></>;
  if (!href) return <span className="action-personne inactive" aria-disabled="true">{contenu}</span>;
  if (externe) return <a href={href} className="action-personne" download={telecharger || undefined}>{contenu}</a>;
  return <Link href={href} className="action-personne">{contenu}</Link>;
}
