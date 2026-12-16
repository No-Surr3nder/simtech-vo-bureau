import type { Metadata } from 'next';
import Link from 'next/link';
import { FormulaireClient, type ClientPreRempli } from '@/components/clients/FormulaireClient';
import { exigerBureau } from '@/lib/membres/courant';

export const metadata: Metadata = { title: 'Nouveau client' };

const un = (v: string | string[] | undefined, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) || undefined : undefined);

/** Nouveau client. Une demande du site pré-remplit la fiche (?nom=…&contact_nom=…) : rien n'est enregistré sans « Enregistrer ». */
export default async function NouveauClient({ searchParams }: PageProps<'/clients/nouveau'>) {
  await exigerBureau();
  const p = await searchParams;
  const preRempli: ClientPreRempli = {
    nom: un(p.nom, 160), ville: un(p.ville, 120),
    contact: {
      prenom: un(p.contact_prenom, 60), nom: un(p.contact_nom, 80), grade: un(p.contact_grade, 60), fonction: un(p.contact_fonction, 120),
      email: un(p.contact_email, 200)?.toLowerCase(), telephone: un(p.contact_telephone, 30),
    },
  };
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/clients" className="retour lg:hidden">‹ Clients</Link>
      <h1 className="titre-page">Nouveau client</h1>
      <FormulaireClient preRempli={preRempli} />
    </div>
  );
}
