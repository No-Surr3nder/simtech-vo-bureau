import type { Metadata } from 'next';
import Link from 'next/link';
import { ReglageSignature } from '@/components/courrier/ReglageSignature';
import { exigerBureau } from '@/lib/membres/courant';
import { supabaseServeur } from '@/lib/supabase/serveur';

export const metadata: Metadata = { title: 'Ma signature' };

export default async function MaSignature() {
  await exigerBureau();
  const { data } = await (await supabaseServeur()).rpc('ma_signature');
  return (
    <div className="contenu contenu-formulaire">
      <Link href="/reglages" className="retour">‹ Réglages</Link>
      <h1 className="titre-page">Ma signature</h1>
      <p className="mt-1 text-doux">Celle de tes mails écrits depuis l’appli, depuis contact@ comme depuis ta boîte.</p>
      <div className="mt-5"><ReglageSignature actuelle={(data as string | null) ?? null} /></div>
    </div>
  );
}
