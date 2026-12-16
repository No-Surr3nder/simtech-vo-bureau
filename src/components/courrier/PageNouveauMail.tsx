import Link from 'next/link';
import { lireMaBoite } from '@/lib/courrier/lecture';
import { estCourriel } from '@/lib/courrier/nouveau';
import { lireDePourNouveauMail } from '@/lib/courrier/nouveau-lecture';
import { adresseAsso } from '@/lib/mail';
import { exigerBureau } from '@/lib/membres/courant';
import { NouveauMail } from './NouveauMail';

type Params = Record<string, string | string[] | undefined>;
const un = (x: string | string[] | undefined) => (Array.isArray(x) ? x[0] : x);

/** La page « Nouveau mail », dans le courrier de l'asso ou dans ma boîte. */
export async function PageNouveauMail({ depuis, searchParams }: { depuis: 'asso' | 'boite'; searchParams: Promise<Params> }) {
  const moi = await exigerBureau();
  const q = await searchParams;
  const [donnees, boite] = await Promise.all([lireDePourNouveauMail(moi), lireMaBoite(moi.id)]);
  const a = (un(q.a) ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(estCourriel).slice(0, 20);
  return (
    <div className="contenu contenu-formulaire">
      {/^[0-9a-f-]{36}$/.test(un(q.dossier) ?? '')
        ? <Link href={`/dossiers/${un(q.dossier)}`} className="retour">‹ Le dossier</Link>
        : <Link href={depuis === 'boite' ? '/boite' : '/courrier'} className="retour lg:hidden">‹ {depuis === 'boite' ? 'Ma boîte' : 'L’asso'}</Link>}
      <h1 className="titre-page">Nouveau mail</h1>
      <div className="mt-5">
        <NouveauMail
          depuis={depuis}
          adresses={{ asso: adresseAsso() ?? null, boite: boite?.adresse ?? null }}
          suggestions={donnees.suggestions}
          dossiers={donnees.dossiers}
          pieces={donnees.pieces}
          signature={donnees.signature}
          initial={{ a, dossier: un(q.dossier) ?? null, objet: (un(q.objet) ?? '').slice(0, 200) }}
        />
      </div>
    </div>
  );
}
