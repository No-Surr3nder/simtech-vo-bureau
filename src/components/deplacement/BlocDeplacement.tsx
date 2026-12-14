import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { recalculerTrajetAction } from '@/lib/agenda/actions';
import { heure } from '@/lib/agenda/format';
import type { Evenement } from '@/lib/agenda/types';
import { coutReel, duree, euros, heureDepart, libelleZone, liensItineraire, zonePour } from '@/lib/deplacement/calcul';
import type { ReglesDeplacement } from '@/lib/deplacement/types';
import { FormulaireFrais } from './FormulaireFrais';

const A_COMPLETER = <span className="a-completer">[à compléter]</span>;
const VOTE = (le: string) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${le}T12:00:00Z`));

/** Le déplacement d'une formation : km, temps de route, forfait voté, heure de départ, itinéraire, coût réel. */
export function BlocDeplacement({ evenement: e, regles }: { evenement: Evenement; regles: ReglesDeplacement }) {
  if (!e.lieu || /^https?:\/\//i.test(e.lieu)) {
    return (
      <>
        <TitreSection>Déplacement</TitreSection>
        <p className="carte p-4 text-doux">Ajoute le lieu de la formation (SDIS, commune ou adresse) : les km, le temps de route et le forfait se calculeront tout seuls. <Link href={`/agenda/${e.id}/modifier`} className="font-semibold text-encre">Ajouter le lieu ›</Link></p>
      </>
    );
  }
  if (!e.trajet || !e.point) {
    return (
      <>
        <TitreSection>Déplacement</TitreSection>
        <div className="carte flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-doux">Le trajet depuis {regles.depart.libelle} n’est pas encore calculé.</p>
          <form action={recalculerTrajetAction.bind(null, e.id, e.lieu)}><button type="submit" className="bouton bouton-secondaire">Calculer l’itinéraire</button></form>
        </div>
      </>
    );
  }

  const zone = zonePour(e.trajet.km, regles.zones);
  const depart = e.heureDebut ? heureDepart(e.heureDebut, e.trajet.minutes) : null;
  const cout = coutReel({ km: e.trajet.km, voitures: e.voitures, tauxKm: regles.taux_km, peages: e.peages, nuitees: e.nuitees, prixNuitee: regles.nuitee, forfait: zone.prix });
  const liens = liensItineraire(e.point.lat, e.point.lon);

  return (
    <>
      <TitreSection>Déplacement <span className="sous-titre">depuis {regles.depart.libelle} · calculé par l’IGN</span></TitreSection>
      <div className="carte deplacement">
        <div className="chiffres">
          <div><b>{Math.round(e.trajet.km)}<small> km</small></b><span>par la route, aller</span></div>
          <div><b>{duree(e.trajet.minutes)}</b><span>de route, aller</span></div>
          <div><b>{zone.prix === 0 ? 'Compris' : euros(zone.prix)}</b><span>zone {zone.numero}, {libelleZone(zone, regles.zones)}</span></div>
        </div>
        {e.heureDebut && (
          <p className="conseil">{depart
            ? <>Pour être là à {heure(e.heureDebut)} : partir de {regles.depart.libelle} à <b>{depart}</b> (15 min de marge).</>
            : <>Plus de {duree(e.trajet.minutes)} de route : mieux vaut dormir sur place la veille.</>}</p>
        )}
        <div className="liens-itineraire">
          <span className="text-sm text-doux">Itinéraire dans</span>
          <a href={liens.plans} target="_blank" rel="noopener noreferrer" className="bouton bouton-secondaire bouton-petit">Plans</a>
          <a href={liens.google} target="_blank" rel="noopener noreferrer" className="bouton bouton-secondaire bouton-petit">Google Maps</a>
          <a href={liens.waze} target="_blank" rel="noopener noreferrer" className="bouton bouton-secondaire bouton-petit">Waze</a>
        </div>
      </div>

      <TitreSection>Ce que ça coûte vraiment à l’asso <span className="sous-titre">estimation, pour le bureau</span></TitreSection>
      <dl className="liste details montants">
        <div><dt>Forfait facturé au SDIS</dt><dd>{euros(zone.prix)} <span className="vote">voté le {VOTE(regles.vote_le)}</span></dd></div>
        <div><dt>Route : {Math.round(e.trajet.km * 2)} km aller-retour × {e.voitures} voiture{e.voitures > 1 ? 's' : ''} × taux au km</dt><dd>{cout.route === null ? A_COMPLETER : euros(cout.route)}</dd></div>
        <div><dt>Péages, aller-retour</dt><dd>{cout.peages === null ? <span className="text-doux">à saisir</span> : euros(cout.peages)}</dd></div>
        <div><dt>Nuitées payées par l’asso · {euros(regles.nuitee)} l’une, facturées à part</dt><dd>{e.nuitees === 0 ? '0 €' : `${e.nuitees} × ${euros(regles.nuitee)} = ${euros(cout.nuitees)}`}</dd></div>
        <div><dt className="font-semibold text-encre">Le forfait couvre-t-il la route et les péages ?</dt><dd>{cout.couvre === null ? A_COMPLETER : cout.couvre ? <span className="reponse-oui">Oui</span> : <span className="retard">Non</span>}</dd></div>
      </dl>
      {regles.taux_km === null && <p className="aide">Le taux au km n’est pas encore voté. Une fois voté, un administrateur le règle dans Réglages, Frais de déplacement.</p>}
      <FormulaireFrais id={e.id} peages={e.peages} voitures={e.voitures} nuitees={e.nuitees} />
    </>
  );
}
