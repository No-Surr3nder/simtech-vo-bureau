import Link from 'next/link';
import { Avatar, TitreSection } from '@/components/Elements';
import { Icone } from '@/components/Icone';
import { BandeauHorsLigne } from '@/components/HorsLigne';
import { SupportsSession } from '@/components/supports/SupportsSession';
import type { Support } from '@/lib/supports/types';
import { Pastille } from '@/components/agenda/Pastille';
import { estPasse, quand } from '@/lib/agenda/format';
import { lienTelephone } from '@/lib/membres/telephone';
import { surPlace } from '@/lib/sessions/format';
import type { Session } from '@/lib/sessions/types';
import { Itineraire } from './Itineraire';

/** Une session ouverte, pour quelqu'un de l'équipe : quand, où, avec qui, et ce qu'il faut savoir. */
export function FicheSession({ session: s, moi, aujourdhui, supports }: { session: Session; moi: string; aujourdhui: string; supports: Support[] }) {
  const passe = estPasse(s, aujourdhui);
  const visio = s.lieu && /^https?:\/\//i.test(s.lieu) ? s.lieu : null;
  const public_ = [s.client, s.stagiaires ? `${s.stagiaires} stagiaire${s.stagiaires > 1 ? 's' : ''}` : null].filter(Boolean).join(' · ');
  return (
    <div className="contenu contenu-etroit">
      <BandeauHorsLigne />
      <Link href="/sessions" className="retour">‹ Sessions</Link>
      <p className="meta mt-3 flex items-center gap-2"><Pastille sorte="formation" aConfirmer={s.aConfirmer} />{s.responsable && <span>tu es responsable sur place</span>}</p>
      <h1 className={`titre-page mt-1.5 ${s.annule ? 'barre' : ''}`}>{s.titre}</h1>
      <p className="mt-1 text-[15.5px]">{quand(s, aujourdhui)}</p>
      {public_ && <p className="mt-0.5 text-doux">{public_}</p>}
      {s.annule && <p className="alerte mt-4">Cette session est annulée. Elle reste ici pour mémoire.</p>}
      {passe && !s.annule && <p className="mt-4 text-doux">Session passée.</p>}

      <TitreSection>Le site</TitreSection>
      <div className="carte">
        <div className="p-4">
          {visio ? <a href={visio} target="_blank" rel="noopener noreferrer" className="lieu">Ouvrir le lien de la visio ›</a>
            : s.lieu ? <p className="font-semibold">{s.lieu}</p>
              : <p className="text-doux">Le lieu n’est pas encore précisé. Le bureau te préviendra.</p>}
        </div>
        {!visio && <Itineraire session={s} />}
      </div>

      <TitreSection>L’équipe</TitreSection>
      <ul className="liste">
        {s.equipe.map((m) => (
          <li key={m.id} className="ligne">
            <Avatar prenom={m.prenom} taille="size-7" />
            <span className="flex-1 font-semibold">{m.id === moi ? 'Toi' : m.prenom}</span>
            {m.responsable && <span className="etat etat-fini">Responsable sur place</span>}
            {m.id !== moi && lienTelephone(m.telephone ?? null) && (
              <a href={lienTelephone(m.telephone ?? null)!} className="bouton-rond" aria-label={`Appeler ${m.prenom}`}><Icone nom="telephone" /></a>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-doux">{surPlace(s.equipe, moi)}</p>

      <TitreSection>Supports</TitreSection>
      <div id="supports">
        {supports.length > 0 ? <SupportsSession supports={supports} />
          : <p className="carte p-4 text-doux">Pas de support pour cette session. Le bureau te préviendra s’il en ajoute.</p>}
      </div>

      {!s.annule && s.jour <= aujourdhui && (
        <Link href={`/frais/nouveau?session=${s.id}`} className="ligne-point mt-6 carte">
          <span className="min-w-0 flex-1">
            <b className="block font-semibold">Un frais pour cette session ?</b>
            <span className="block text-sm text-doux">Péage, carburant, repas : le ticket en photo, pour remboursement.</span>
          </span>
          <span aria-hidden="true" className="text-doux">›</span>
        </Link>
      )}

      {s.consignes && (
        <>
          <TitreSection>Consignes</TitreSection>
          <p className="carte whitespace-pre-line p-4">{s.consignes}</p>
        </>
      )}
    </div>
  );
}
