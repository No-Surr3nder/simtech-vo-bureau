import type { Metadata } from 'next';
import Link from 'next/link';
import { CopierLien } from '@/components/agenda/CopierLien';
import { couperLienCalendrierAction, creerLienCalendrierAction } from '@/lib/agenda/actions';
import { lireJetonCalendrier } from '@/lib/agenda/lecture';
import { urlAppli } from '@/lib/env';
import { exigerBureau } from '@/lib/membres/courant';

export const metadata: Metadata = { title: 'Dans ton calendrier' };

/** L'agenda du Bureau dans le calendrier du téléphone : un lien à soi, qu'on peut couper. */
export default async function Calendrier() {
  await exigerBureau();
  const jeton = await lireJetonCalendrier();
  const lien = jeton ? `${urlAppli()}/calendrier/${jeton}.ics` : null;

  return (
    <div className="contenu contenu-formulaire">
      <Link href="/agenda" className="retour">‹ Agenda</Link>
      <h1 className="titre-page">Dans ton calendrier</h1>
      <p className="mt-2 text-[15.5px] text-texte">Les réunions, formations et absences du Bureau, et les échéances de tes tâches, s’affichent dans le calendrier de ton téléphone, à côté de tes rendez-vous.</p>
      <ul className="liste mt-5">
        <li className="ligne"><span className="ok">✓</span><span><b className="block font-semibold">Se met à jour tout seul</b><span className="text-sm text-doux">Une réunion déplacée bouge aussi chez toi, dans l’heure.</span></span></li>
        <li className="ligne"><span className="ok">✓</span><span><b className="block font-semibold">En lecture seule</b><span className="text-sm text-doux">On modifie toujours dans le Bureau.</span></span></li>
        <li className="ligne"><span className="ok">✓</span><span><b className="block font-semibold">Un lien à toi</b><span className="text-sm text-doux">Ne le partage pas. Tu peux le couper et en refaire un.</span></span></li>
      </ul>

      {lien ? (
        <div className="mt-6 grid gap-3">
          <a href={lien.replace(/^https?:/, 'webcal:')} className="bouton bouton-principal bouton-large">Ajouter à mon calendrier</a>
          <p className="text-sm text-doux">Sur iPhone et Mac, le bouton ouvre le calendrier. Pour Google Agenda ou Outlook : copie le lien, puis « Ajouter un agenda à partir d’une URL ».</p>
          <div className="flex flex-wrap gap-2">
            <CopierLien lien={lien} />
            <form action={couperLienCalendrierAction}><button type="submit" className="bouton bouton-secondaire">Couper ce lien</button></form>
          </div>
        </div>
      ) : (
        <form action={creerLienCalendrierAction} className="mt-6">
          <button type="submit" className="bouton bouton-principal bouton-large">Créer mon lien</button>
        </form>
      )}
    </div>
  );
}
