import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { Icone } from '@/components/Icone';
import { parametres, type DemandeSite as Demande } from '@/lib/courrier/formulaire';
import { lienTelephone } from '@/lib/membres/telephone';

/**
 * Un mail venu du formulaire du site : qui écrit, pour quoi, et de quoi enregistrer la personne en
 * un geste (fiche client pré-remplie, ou répertoire). Rien n'est enregistré sans valider le formulaire.
 */
export function DemandeSite({ demande: d, client, fiche }: { demande: Demande; client: { id: string; nom: string } | null; fiche: string | null }) {
  const personne = { prenom: d.prenom, nom: d.nom, grade: d.grade, fonction: d.fonction, email: d.email, telephone: d.telephone };
  const versRepertoire = (extra: Record<string, string | null>) => `/repertoire/nouveau?${parametres({ ...personne, ...extra })}`;
  const versClient = `/clients/nouveau?${parametres({
    nom: d.structure, ville: d.commune, contact_prenom: d.prenom, contact_nom: d.nom, contact_grade: d.grade,
    contact_fonction: d.fonction, contact_email: d.email, contact_telephone: d.telephone,
  })}`;
  const appel = lienTelephone(d.telephone);
  return (
    <>
      <TitreSection>Demande du site</TitreSection>
      <div className="carte overflow-hidden">
        <dl className="details">
          {d.objet && <div><dt>Pour</dt><dd className="min-w-0">{d.objet}</dd></div>}
          <div><dt>Qui</dt><dd className="min-w-0">{[d.grade, d.prenom, d.nom].filter(Boolean).join(' ')}</dd></div>
          {d.structure && <div><dt>Structure</dt><dd className="min-w-0">{d.structure}</dd></div>}
          {d.fonction && <div><dt>Fonction</dt><dd className="min-w-0">{d.fonction}</dd></div>}
          {d.commune && <div><dt>Commune</dt><dd className="min-w-0">{d.commune}</dd></div>}
          {d.telephone && <div><dt>Téléphone</dt><dd>{appel ? <a href={appel} className="lien-detail">{d.telephone}</a> : d.telephone}</dd></div>}
        </dl>
        {d.suspect && (
          <p className="flex gap-2 border-t border-[var(--trait)] px-4 py-3 text-sm text-[var(--ambre)]">
            <Icone nom="cadenas" className="mt-0.5 size-4 flex-none" />
            Le site l’a signalé « à vérifier » (lien ou adresse douteuse). Vérifie avant d’enregistrer qui que ce soit.
          </p>
        )}
        <div className="flex flex-wrap gap-2 border-t border-[var(--trait)] px-4 py-3">
          {fiche ? (
            <Link href={`/repertoire/${fiche}`} className="bouton bouton-secondaire bouton-petit">Voir la fiche</Link>
          ) : client ? (
            <Link href={versRepertoire({ categorie: 'client', client: client.id })} className="bouton bouton-secondaire bouton-petit">
              Enregistrer chez {client.nom}
            </Link>
          ) : (
            <>
              {d.structure && <Link href={versClient} className="bouton bouton-secondaire bouton-petit">Créer la fiche client</Link>}
              <Link href={versRepertoire({ categorie: 'pompier', organisme: d.structure })} className={d.structure ? 'lien-discret self-center' : 'bouton bouton-secondaire bouton-petit'}>
                {d.structure ? 'Juste au répertoire' : 'Enregistrer au répertoire'}
              </Link>
            </>
          )}
        </div>
      </div>
    </>
  );
}
