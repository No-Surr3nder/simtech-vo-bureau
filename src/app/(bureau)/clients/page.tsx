import type { Metadata } from 'next';
import Link from 'next/link';
import { Ligne, Liste } from '@/components/Elements';
import { lireClients, lireDossiers } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';

export const metadata: Metadata = { title: 'Clients' };

export default async function Clients() {
  await exigerBureau();
  const [clients, dossiers] = await Promise.all([lireClients(), lireDossiers()]);
  const enCours = new Map<string, number>();
  for (const d of dossiers) if (d.client && !d.closLe) enCours.set(d.client.id, (enCours.get(d.client.id) ?? 0) + 1);
  return (
    <div className="contenu contenu-etroit">
      <Link href="/dossiers" className="lien-discret">‹ Dossiers</Link>
      <div className="entete-detail mt-2">
        <h1 className="titre-page">Clients</h1>
        <Link href="/clients/nouveau" className="bouton bouton-secondaire bouton-petit">Nouveau client</Link>
      </div>
      <p className="meta mt-1">Un client naît avec son premier dossier. Sa fiche garde ce qu’il faut pour le devis et la facture.</p>
      {clients.length > 0 ? (
        <div className="mt-5">
          <Liste>
            {clients.map((c) => (
              <Ligne key={c.id} href={`/clients/${c.id}`} titre={c.nom}
                detail={[c.service, c.ville].filter(Boolean).join(' · ') || (c.personnePublique ? 'Personne publique' : 'Client privé')}
                droite={enCours.get(c.id) ? <span className="etiquette-etape">{enCours.get(c.id)} en cours</span> : undefined} />
            ))}
          </Liste>
        </div>
      ) : (
        <p className="carte mt-5 p-4 text-doux">Aucun client pour l’instant. Ouvre un dossier : le client se crée avec lui.</p>
      )}
    </div>
  );
}
