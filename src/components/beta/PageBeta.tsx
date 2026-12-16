import { Avatar, TitreSection } from '@/components/Elements';
import { etatInvitation, joursRestants, texteUsage } from '@/lib/beta/format';
import type { SdisAccole, SdisParAdresse } from '@/lib/beta/sdis';
import { LIBELLES, QUESTIONS, type Invitation, type Retour, type Testeur, type UsageTesteur } from '@/lib/beta/types';
import { ChoixSdis } from './ChoixSdis';
import { GestesTesteur, SupprimerInvitation } from './Gestes';
import { InviterTesteur } from './InviterTesteur';

const DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
const date = (iso: string) => DATE.format(new Date(iso));

interface Props {
  invitations: Invitation[]; testeurs: Testeur[]; retours: Retour[]; maintenant: Date;
  /** Le SDIS (client du Bureau) accolé à chaque adresse, et la liste des clients pour en choisir un. */
  sdis: SdisParAdresse; clients: SdisAccole[];
  /** Le temps passé sur SimFlow par chaque testeur (vide si SimFlow ne le donne pas). */
  usage?: Record<string, UsageTesteur>; aujourdhui?: string;
}

/** Les testeurs SimFlow : inviter, suivre chacun (et son SDIS), lire leurs retours. */
export function PageBeta({ invitations, testeurs, retours, maintenant, sdis, clients, usage = {}, aujourdhui = maintenant.toISOString().slice(0, 10) }: Props) {
  const actifs = testeurs.filter((t) => joursRestants(t.beta_until, maintenant) > 0);
  const finis = testeurs.filter((t) => joursRestants(t.beta_until, maintenant) <= 0);
  const enAttente = invitations.filter((i) => etatInvitation(i, maintenant) === 'attente');
  const notes = retours.map((r) => r.rating).filter((n): n is number => typeof n === 'number');
  const moyenne = notes.length ? (notes.reduce((a, b) => a + b, 0) / notes.length).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : null;
  const parId = new Map(testeurs.map((t) => [t.id, t]));
  const nom = (t?: Testeur) => (t ? t.nom || t.email : 'Un testeur');
  /** Le SDIS (client) accolé à une adresse : il se lit et se change dans le menu de la ligne. */
  const sdisDe = (email: string) => sdis[email.toLowerCase()]?.id ?? null;

  const ligneTesteur = (t: Testeur) => {
    const jours = joursRestants(t.beta_until, maintenant);
    return (
      <li key={t.id} className="ligne ligne-support">
        <Avatar prenom={t.nom || t.email || '?'} taille="size-8" />
        <span className="texte-testeur">
          <span className="block truncate font-semibold">{nom(t)}</span>
          <span className="block truncate text-sm text-doux">{[t.sdis, t.cis].filter(Boolean).join(' · ') || t.email}</span>
          <span className={`block text-sm ${usage[t.id]?.minutes ? '' : 'text-doux'}`}>{texteUsage(usage[t.id], aujourdhui)}</span>
        </span>
        <div className="pied-testeur">
          <span className={`etat ${jours > 3 ? 'etat-fini' : jours > 0 ? 'etat-attente' : 'etat-neutre'}`}>
            {jours > 0 ? `encore ${jours} jour${jours > 1 ? 's' : ''}` : `fini le ${date(t.beta_until)}`}
          </span>
          <ChoixSdis email={t.email} actuel={sdisDe(t.email)} clients={clients} />
          <GestesTesteur testeur={t.id} actif={jours > 0} />
        </div>
      </li>
    );
  };

  return (
    <>
      <p className="mt-1 text-doux">
        {actifs.length} testeur{actifs.length > 1 ? 's' : ''} en cours · {enAttente.length} invitation{enAttente.length > 1 ? 's' : ''} en attente
        {moyenne && ` · note moyenne ${moyenne}/5`}
      </p>

      <TitreSection>Inviter un testeur</TitreSection>
      <InviterTesteur clients={clients} />

      {enAttente.length > 0 && (
        <>
          <TitreSection>Liens pas encore utilisés</TitreSection>
          <ul className="liste">
            {enAttente.map((i) => (
              <li key={i.id} className="ligne ligne-support">
                <span className="texte-testeur">
                  <span className="block truncate font-semibold">{i.label}</span>
                  <span className="block truncate text-sm text-doux">{i.email || 'sans adresse'} · {i.duration_days} jours · expire le {date(i.expires_at)}</span>
                </span>
                <div className="pied-testeur pied-invitation">
                  <ChoixSdis email={i.email} actuel={sdisDe(i.email)} clients={clients} />
                  <SupprimerInvitation invitation={i.id} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <TitreSection>Testeurs en cours · {actifs.length}</TitreSection>
      {actifs.length > 0 ? <ul className="liste">{actifs.map(ligneTesteur)}</ul> : <p className="carte p-4 text-doux">Personne en ce moment. Invite un collègue : il aura son accès dès qu’il crée son compte.</p>}

      {retours.length > 0 && (
        <>
          <TitreSection>Leurs retours · {retours.length}</TitreSection>
          <ul className="grid gap-3">
            {retours.map((r) => (
              <li key={r.id} className="carte p-4">
                <p className="flex flex-wrap items-center gap-2">
                  <b>{nom(parId.get(r.user_id))}</b>
                  {r.rating && <span className="etat etat-neutre">{r.rating}/5 · {LIBELLES.note[r.rating]}</span>}
                  {r.wants_training && <span className="etat etat-fini">Veut une formation</span>}
                  <span className="text-sm text-doux">{date(r.created_at)}</span>
                </p>
                {r.message && <p className="mt-2 whitespace-pre-line">« {r.message} »</p>}
                <dl className="retour-beta">
                  {r.realism && <div><dt>{QUESTIONS.realism}</dt><dd>{LIBELLES.realism[r.realism] ?? r.realism}</dd></div>}
                  {r.ease && <div><dt>{QUESTIONS.ease}</dt><dd>{LIBELLES.ease[r.ease] ?? r.ease}</dd></div>}
                  {r.would_use && <div><dt>{QUESTIONS.would_use}</dt><dd>{LIBELLES.would_use[r.would_use] ?? r.would_use}</dd></div>}
                  {r.tested.length > 0 && <div><dt>A testé</dt><dd>{r.tested.map((t) => LIBELLES.tested[t] ?? t).join(', ')}</dd></div>}
                  {r.blockers.length > 0 && <div><dt>A bloqué sur</dt><dd>{r.blockers.map((b) => LIBELLES.blockers[b] ?? b).join(', ')}</dd></div>}
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}

      {finis.length > 0 && (
        <>
          <TitreSection>Accès terminé · {finis.length}</TitreSection>
          <ul className="liste">{finis.slice(0, 30).map(ligneTesteur)}</ul>
        </>
      )}
    </>
  );
}
