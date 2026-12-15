import { TitreSection } from '@/components/Elements';
import { heure } from '@/lib/agenda/format';
import { ibanMasque } from '@/lib/banque/rapprochement';
import type { Banque as DonneesBanque } from '@/lib/banque/types';
import { euros } from '@/lib/devis/calcul';
import { jourEtMois } from '@/lib/taches/dates';

const HEURE = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' });

/** Le solde du compte, en haut de la page Argent. */
export function Solde({ banque, admin }: { banque: DonneesBanque; admin: boolean }) {
  if (banque.etat === 'non_branchee') {
    return (
      <div className="carte mt-5 p-4">
        <p className="font-semibold">La banque n’est pas encore branchée.</p>
        <p className="mt-1 text-sm text-doux">{admin
          ? 'Crée une clé API dans Qonto (Paramètres › Intégrations et partenariats › Clé API), puis range QONTO_LOGIN et QONTO_SECRET_KEY dans Vercel. Elle ne fait que lire.'
          : 'Un administrateur la branchera : le solde et les virements apparaîtront ici.'}</p>
      </div>
    );
  }
  if (banque.etat === 'erreur') return <p className="alerte mt-5">{banque.message}</p>;
  const total = banque.comptes.reduce((t, c) => t + c.solde, 0);
  return (
    <div className="carte solde mt-5">
      <div>
        <span className="text-sm text-doux">Solde{banque.comptes.length > 1 ? ` · ${banque.comptes.length} comptes` : ''}</span>
        <b>{euros(total)}</b>
        <span className="text-sm text-doux">Qonto · lu à {heure(HEURE.format(new Date(banque.luLe)))}</span>
      </div>
      {banque.comptes.length > 1 && (
        <ul className="comptes">
          {banque.comptes.map((c) => <li key={c.id}><span>{c.nom} <span className="text-doux">{ibanMasque(c.iban)}</span></span><b>{euros(c.solde)}</b></li>)}
        </ul>
      )}
    </div>
  );
}

/** Les derniers mouvements du compte : entrées en vert, sorties en clair. */
export function Mouvements({ banque, aujourdhui }: { banque: DonneesBanque; aujourdhui: string }) {
  if (banque.etat !== 'ok' || banque.mouvements.length === 0) return null;
  return (
    <>
      <TitreSection>Derniers mouvements</TitreSection>
      <ul className="liste">
        {banque.mouvements.slice(0, 20).map((m) => (
          <li key={m.id} className="ligne">
            <span className="min-w-0 flex-1">
              <span className="block truncate">{m.libelle}</span>
              <span className="block text-sm text-doux">{jourEtMois(m.le, aujourdhui)}</span>
            </span>
            <b className={`montant ${m.montant > 0 ? 'entree' : ''}`}>{m.montant > 0 ? '+' : ''}{euros(m.montant)}</b>
          </li>
        ))}
      </ul>
    </>
  );
}
