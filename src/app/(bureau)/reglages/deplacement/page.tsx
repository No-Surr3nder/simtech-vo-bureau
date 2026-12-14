import type { Metadata } from 'next';
import Link from 'next/link';
import { TitreSection } from '@/components/Elements';
import { FormulaireTaux } from '@/components/deplacement/FormulaireTaux';
import { euros, libelleZone } from '@/lib/deplacement/calcul';
import { lireReglesDeplacement } from '@/lib/deplacement/lecture';
import { exigerBureau } from '@/lib/membres/courant';

export const metadata: Metadata = { title: 'Frais de déplacement' };

const JOUR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Les règles votées par le bureau pour le déplacement des formateurs. */
export default async function FraisDeplacement() {
  const moi = await exigerBureau();
  const regles = await lireReglesDeplacement();
  if (!regles) return <div className="contenu"><p>Les règles de déplacement ne sont pas encore enregistrées.</p></div>;
  const zones = [...regles.zones].sort((a, b) => a.numero - b.numero);
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/reglages" className="retour">‹ Réglages</Link>
      <h1 className="titre-page">Frais de déplacement</h1>
      <p className="mt-1 text-doux">Ce que le bureau a voté. Seuls les administrateurs le changent, et chaque changement est noté.</p>

      <TitreSection>Facturé au SDIS</TitreSection>
      <dl className="liste details">
        <div><dt>Départ, pour les zones</dt><dd>{regles.depart.libelle}</dd></div>
        {zones.map((z) => <div key={z.numero}><dt>Zone {z.numero} · {libelleZone(z, zones)}</dt><dd>{z.prix === 0 ? 'Compris' : euros(z.prix)}</dd></div>)}
        <div><dt>Nuitée d’un formateur (si le SDIS ne loge pas)</dt><dd>{euros(regles.nuitee)}</dd></div>
      </dl>
      <p className="aide">Voté le {JOUR.format(new Date(`${regles.vote_le}T12:00:00Z`))}. Forfait aller-retour par session, pour toute l’équipe. Distance par la route, calculée par l’IGN.</p>

      <TitreSection>Pour estimer le coût réel</TitreSection>
      <dl className="liste details">
        <div><dt>Taux au km (carburant et usure)</dt><dd>{regles.taux_km === null ? <span className="a-completer">[à voter]</span> : euros(regles.taux_km)}</dd></div>
      </dl>
      {moi.estAdmin && <FormulaireTaux taux={regles.taux_km} />}
    </div>
  );
}
