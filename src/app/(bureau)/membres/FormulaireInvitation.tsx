'use client';

import { useFormulaire } from '@/components/useFormulaire';
import { inviterAction, type EtatInvitation } from '@/lib/membres/actions';
import { libelleRole, ROLES } from '@/lib/roles';

export function FormulaireInvitation() {
  const [etat, inviter, enCours] = useFormulaire<EtatInvitation>(inviterAction, {}, { vider: true });
  return (
    <form onSubmit={inviter} className="carte grid gap-3 p-4 sm:grid-cols-2">
      <label className="grid gap-1 text-sm font-medium">Prénom<input name="prenom" required maxLength={60} className="champ" /></label>
      <label className="grid gap-1 text-sm font-medium">Nom<input name="nom" required maxLength={80} className="champ" /></label>
      <label className="grid gap-1 text-sm font-medium sm:col-span-2">Adresse e-mail<input name="email" type="email" required className="champ" /></label>
      <label className="grid gap-1 text-sm font-medium">Rôle
        <select name="role" defaultValue="membre_bureau" className="champ">
          {ROLES.map((r) => <option key={r} value={r}>{libelleRole(r)}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" name="admin" className="size-4" />Administrateur (gère les accès)</label>
      {etat.erreur && <p role="alert" className="erreur sm:col-span-2">{etat.erreur}</p>}
      {etat.ok && <p role="status" className="succes sm:col-span-2">{etat.ok}</p>}
      <button type="submit" className="bouton bouton-principal sm:col-span-2 sm:justify-self-start" disabled={enCours}>
        {enCours ? 'Ajout…' : 'Ajouter et envoyer l’invitation'}
      </button>
    </form>
  );
}
