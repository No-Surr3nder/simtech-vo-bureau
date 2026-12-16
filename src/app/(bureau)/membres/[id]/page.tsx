import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { Avatar, TitreSection } from '@/components/Elements';
import { LigneDossier } from '@/components/dossiers/LigneDossier';
import { LigneFrais } from '@/components/frais/LigneFrais';
import { FormulaireTelephone } from '@/components/membres/FormulaireTelephone';
import { LigneTache } from '@/components/taches/LigneTache';
import { suitLeDossier } from '@/lib/dossiers/format';
import { lireDossiers } from '@/lib/dossiers/lecture';
import { lireFrais } from '@/lib/frais/lecture';
import { lireAnnuaire, lireSessionsDuMembre } from '@/lib/membres/annuaire';
import { exigerBureau } from '@/lib/membres/courant';
import { lienTelephone } from '@/lib/membres/telephone';
import { libelleRole } from '@/lib/roles';
import { jourParle } from '@/lib/sessions/format';
import { aujourdhuiParis, jourEtMois } from '@/lib/taches/dates';
import { lireTaches } from '@/lib/taches/lecture';

export const metadata: Metadata = { title: 'Membre' };

/** La fiche d'un membre : de quoi le joindre, et ce qu'il a en cours (dossiers, tâches, sessions, frais). */
export default async function FicheMembre({ params }: PageProps<'/membres/[id]'>) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const moi = await exigerBureau();
  const aujourdhui = aujourdhuiParis();
  const [annuaire, dossiers, taches, sessions, frais] = await Promise.all([lireAnnuaire(), lireDossiers(), lireTaches(), lireSessionsDuMembre(id), lireFrais()]);
  const m = annuaire.find((a) => a.id === id);
  if (!m) notFound();
  const sesDossiers = dossiers.filter((d) => !d.closLe && suitLeDossier(d, id));
  const sesTaches = taches.filter((t) => t.responsable?.id === id && t.etat !== 'fini');
  const sesFrais = frais.filter((f) => f.membre.id === id && f.etat === 'envoye');
  const appel = lienTelephone(m.telephone);
  const cEstMoi = id === moi.id;

  return (
    <div className="contenu contenu-etroit">
      <Link href="/membres" className="retour">‹ Membres</Link>
      <div className="mt-3 flex items-center gap-4">
        <Avatar prenom={m.prenom} taille="size-14" />
        <div className="min-w-0">
          <h1 className="titre-page">{m.prenom} {m.nom}</h1>
          <p className="text-doux">{libelleRole(m.role)}{m.estAdmin ? ' · administrateur' : ''}{!m.actif ? ' · accès retiré' : ''}</p>
        </div>
      </div>
      {m.absentJusquau && <p className="bandeau-hors-ligne mt-4">Absent jusqu’au {jourEtMois(m.absentJusquau, aujourdhui)}.</p>}

      {!cEstMoi && (
        <div className="mt-4 flex flex-wrap gap-2">
          {appel && <a href={appel} className="bouton bouton-principal">Appeler {m.prenom}</a>}
          <a href={`mailto:${m.email}`} className={`bouton ${appel ? 'bouton-secondaire' : 'bouton-principal'}`}>Écrire à {m.prenom}</a>
        </div>
      )}
      <dl className="liste details mt-4">
        <div><dt>Adresse</dt><dd>{m.email}</dd></div>
        {!cEstMoi && <div><dt>Téléphone</dt><dd>{m.telephone ?? <span className="text-doux">pas donné</span>}</dd></div>}
      </dl>
      {cEstMoi && <div className="mt-4"><FormulaireTelephone telephone={m.telephone} /></div>}

      {sesDossiers.length > 0 && (
        <>
          <TitreSection>Ses dossiers · {sesDossiers.length}</TitreSection>
          <ul className="liste">{sesDossiers.map((d) => <LigneDossier key={d.id} dossier={d} moi={moi.id} aujourdhui={aujourdhui} />)}</ul>
        </>
      )}
      {sesTaches.length > 0 && (
        <>
          <TitreSection>Ses tâches · {sesTaches.length}</TitreSection>
          <ul className="liste">{sesTaches.map((t) => <LigneTache key={t.id} tache={t} moi={moi.id} aujourdhui={aujourdhui} bureau />)}</ul>
        </>
      )}
      {sessions.length > 0 && (
        <>
          <TitreSection>Ses formations</TitreSection>
          <ul className="liste">
            {sessions.map((s) => (
              <li key={s.id}>
                <Link href={`/agenda/${s.id}`} className="ligne">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{s.titre}</span>
                    <span className="block text-sm text-doux">{jourParle(s.jour, aujourdhui)}{s.responsable ? ' · responsable sur place' : ''}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {sesFrais.length > 0 && (
        <>
          <TitreSection>Ses frais en attente</TitreSection>
          <ul className="liste">{sesFrais.map((f) => <LigneFrais key={f.id} frais={f} aujourdhui={aujourdhui} moi={moi.id} />)}</ul>
        </>
      )}
      {sesDossiers.length + sesTaches.length + sessions.length + sesFrais.length === 0 && (
        <p className="mt-6 text-doux">{cEstMoi ? 'Rien en cours pour toi.' : `Rien en cours pour ${m.prenom}.`}</p>
      )}
    </div>
  );
}
