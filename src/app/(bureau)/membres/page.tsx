import type { Metadata } from 'next';
import { Avatar, TitreSection } from '@/components/Elements';
import { changerAccesAction } from '@/lib/membres/actions';
import { exigerBureau } from '@/lib/membres/courant';
import { libelleRole, type Role } from '@/lib/roles';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { FormulaireInvitation } from './FormulaireInvitation';

export const metadata: Metadata = { title: 'Membres et accès' };

interface Ligne { id: string; prenom: string; nom: string; email: string; role: Role; est_admin: boolean; actif: boolean; user_id: string | null }

export default async function Membres() {
  const moi = await exigerBureau();
  const supabase = await supabaseServeur();
  const { data } = await supabase.from('membres').select('id, prenom, nom, email, role, est_admin, actif, user_id').order('actif', { ascending: false }).order('prenom');
  const membres = (data ?? []) as Ligne[];

  return (
    <div className="contenu contenu-etroit">
      <h1 className="titre-page">Membres et accès</h1>
      <p className="mt-1 text-doux">Qui entre dans le Bureau. {moi.estAdmin ? 'Tu es administrateur : tu ajoutes et retires les accès.' : 'Les administrateurs gèrent les accès.'}</p>

      <TitreSection>{membres.filter((m) => m.actif).length} avec accès</TitreSection>
      <ul className="liste">
        {membres.map((m) => (
          <li key={m.id} className={`ligne ${m.actif ? '' : 'opacity-60'}`}>
            <Avatar prenom={m.prenom} taille="size-9" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{m.prenom} {m.nom}{m.id === moi.id && <span className="text-doux font-normal"> · toi</span>}</span>
              <span className="block truncate text-sm text-doux">{libelleRole(m.role)}{m.est_admin ? ' · administrateur' : ''} · {m.email}</span>
            </span>
            <span className={`etat ${!m.actif ? 'etat-attente' : m.user_id ? 'etat-fini' : 'etat-neutre'}`}>
              {!m.actif ? 'Accès retiré' : m.user_id ? 'Actif' : 'Invité'}
            </span>
            {moi.estAdmin && m.id !== moi.id && (
              <form action={changerAccesAction}>
                <input type="hidden" name="id" value={m.id} />
                <input type="hidden" name="actif" value={m.actif ? 'non' : 'oui'} />
                <button type="submit" className="bouton bouton-secondaire bouton-petit">{m.actif ? 'Retirer l’accès' : 'Rendre l’accès'}</button>
              </form>
            )}
          </li>
        ))}
      </ul>

      {moi.estAdmin && (
        <>
          <TitreSection>Ajouter un membre</TitreSection>
          <FormulaireInvitation />
        </>
      )}
    </div>
  );
}
