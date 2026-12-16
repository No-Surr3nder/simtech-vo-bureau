import type { Metadata } from 'next';
import Link from 'next/link';
import { z } from 'zod';
import { FormulairePersonne, type PreRempli } from '@/components/repertoire/FormulairePersonne';
import { lireClients } from '@/lib/dossiers/lecture';
import { exigerBureau } from '@/lib/membres/courant';
import { lireStructures } from '@/lib/repertoire/lecture';
import { CATEGORIES } from '@/lib/repertoire/types';

export const metadata: Metadata = { title: 'Nouveau contact' };

const un = (v: string | string[] | undefined) => (typeof v === 'string' ? v.trim() : '');

/** Ajouter une personne. On peut arriver d'un mail ou d'une demande du site (?email=&prenom=&nom=…) ou d'une fiche client (?client=). */
export default async function NouveauContact({ searchParams }: PageProps<'/repertoire/nouveau'>) {
  await exigerBureau();
  const p = await searchParams;
  const [clients, structures] = await Promise.all([lireClients(), lireStructures()]);
  const client = un(p.client);
  const categorie = un(p.categorie);
  const email = un(p.email).toLowerCase();
  // « Paul Martin » venu d'un mail : le dernier mot en nom, le reste en prénom (sauf prénom donné à part).
  const prenomDonne = un(p.prenom).slice(0, 60);
  const mots = un(p.nom).replace(/["<>]/g, '').split(/\s+/).filter(Boolean).slice(0, 6);
  const preRempli: PreRempli = {
    client: z.uuid().safeParse(client).success && clients.some((c) => c.id === client) ? client : undefined,
    categorie: (CATEGORIES as readonly string[]).includes(categorie) ? (categorie as PreRempli['categorie']) : undefined,
    email: z.email().safeParse(email).success ? email : undefined,
    prenom: prenomDonne || (mots.length > 1 ? mots.slice(0, -1).join(' ').slice(0, 60) : undefined),
    nom: prenomDonne ? mots.join(' ').slice(0, 80) || undefined : mots.length ? mots.at(-1)!.slice(0, 80) : undefined,
    grade: un(p.grade).slice(0, 60) || undefined,
    fonction: un(p.fonction).slice(0, 120) || undefined,
    telephone: un(p.telephone).slice(0, 30) || undefined,
    organisme: un(p.organisme).slice(0, 120) || undefined,
  };
  return (
    <div className="contenu detail-tache detail-personne">
      <Link href="/repertoire" className="retour lg:hidden">‹ Répertoire</Link>
      <h1 className="titre-page">Nouveau contact</h1>
      <p className="meta mt-1">Visible du bureau seulement. Le strict nécessaire : de quoi le joindre et le reconnaître.</p>
      <div className="mt-6">
        <FormulairePersonne clients={clients.map((c) => ({ id: c.id, nom: c.nom }))} structures={structures} preRempli={preRempli} />
      </div>
    </div>
  );
}
