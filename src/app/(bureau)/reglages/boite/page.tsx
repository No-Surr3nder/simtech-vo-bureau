import type { Metadata } from 'next';
import Link from 'next/link';
import { ReglageBoite } from '@/components/courrier/ReglageBoite';
import { quandReleve } from '@/lib/courrier/format';
import { lireMaBoite } from '@/lib/courrier/lecture';
import { adresseAsso } from '@/lib/mail';
import { exigerBureau } from '@/lib/membres/courant';
import { aujourdhuiParis } from '@/lib/taches/dates';

export const metadata: Metadata = { title: 'Ma boîte mail' };

/** Brancher (ou débrancher) ma boîte prénom@ : elle arrive dans Messages › Ma boîte, pour moi seul. */
export default async function ReglagesBoite() {
  const moi = await exigerBureau();
  const boite = await lireMaBoite(moi.id);
  const domaine = adresseAsso()?.split('@')[1] ?? 'simtech-vo.fr';
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/reglages" className="retour">‹ Réglages</Link>
      <h1 className="titre-page">Ma boîte mail</h1>
      <p className="mt-1 text-doux">{boite ? 'Branchée' : 'Pas encore branchée'}</p>
      <div className="mt-4">
        <ReglageBoite
          domaine={domaine}
          branchee={boite ? { adresse: boite.adresse, releve: boite.releveLe ? quandReleve(boite.releveLe, aujourdhuiParis()) : null, erreur: boite.erreur, mails: boite.mails } : null}
        />
      </div>
    </div>
  );
}
