'use client';

import { useFormulaire } from '@/components/useFormulaire';
import { demanderCodeAction, verifierCodeAction, type EtatConnexion } from './actions';

const DEPART: EtatConnexion = { etape: 'email' };

export function FormulaireConnexion({ discret = false }: { discret?: boolean }) {
  const [etatEmail, demander, envoiEnCours] = useFormulaire(demanderCodeAction, DEPART);
  const [etatCode, verifier, verificationEnCours] = useFormulaire(verifierCodeAction, DEPART);
  const etape = etatCode.etape === 'code' && etatCode.erreur ? 'code' : etatEmail.etape;
  const email = etatCode.email ?? etatEmail.email ?? '';

  if (etape === 'email') {
    return (
      <form onSubmit={demander} className="flex flex-col gap-3" noValidate>
        <label htmlFor="email" className="sr-only">Ton adresse e-mail</label>
        <input id="email" name="email" type="email" inputMode="email" autoComplete="email" required autoFocus
          placeholder="prenom@exemple.fr" defaultValue={etatEmail.email} className="champ" />
        {etatEmail.erreur && <p role="alert" className="erreur">{etatEmail.erreur}</p>}
        <button type="submit" className={`bouton bouton-large ${discret ? 'bouton-secondaire' : 'bouton-principal'}`} disabled={envoiEnCours}>
          {envoiEnCours ? 'Envoi…' : 'Recevoir un code'}
        </button>
        {!discret && <p className="text-center text-sm text-doux">Pas de mot de passe à retenir.</p>}
      </form>
    );
  }

  return (
    <form onSubmit={verifier} className="flex flex-col gap-3" noValidate>
      <p className="text-doux">{etatEmail.info ?? 'Entre le code reçu par mail.'}</p>
      <input type="hidden" name="email" value={email} />
      <label htmlFor="code" className="sr-only">Code reçu par mail</label>
      <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={10} required autoFocus
        placeholder="Code à 6 chiffres" className="champ champ-code" />
      {etatCode.erreur && <p role="alert" className="erreur">{etatCode.erreur}</p>}
      <button type="submit" className="bouton bouton-principal bouton-large" disabled={verificationEnCours}>
        {verificationEnCours ? 'Vérification…' : 'Ouvrir le Bureau'}
      </button>
      <a href="/connexion" className="text-center text-sm font-medium">Changer d’adresse ou recevoir un nouveau code</a>
    </form>
  );
}
