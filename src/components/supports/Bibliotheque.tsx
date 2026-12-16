import { SupprimerPourDeBon } from '@/components/SupprimerPourDeBon';
import { BoutonTelecharger } from '@/components/BoutonTelecharger';
import { Icone } from '@/components/Icone';
import { retirerSupportAction } from '@/lib/supports/actions';
import { sorteFichier, tailleLisible } from '@/lib/supports/format';
import type { SupportBibliotheque } from '@/lib/supports/types';
import { RemplacerFichier } from './RemplacerFichier';

const utilise = (n: number) => (n === 0 ? 'aucune formation' : n === 1 ? '1 formation' : `${n} formations`);

/** La bibliothèque des supports (bureau) : ouvrir, mettre une nouvelle version, retirer. */
export function Bibliotheque({ supports }: { supports: SupportBibliotheque[] }) {
  if (supports.length === 0) {
    return <p className="carte p-4 text-doux">Pas encore de support. Ajoute tes diaporamas et tes fiches : tu les choisiras ensuite pour chaque formation, et l’équipe les aura sur son téléphone.</p>;
  }
  return (
    <ul className="liste">
      {supports.map((s) => (
        <li key={s.id} className="ligne ligne-support">
          <span className="icone-support" aria-hidden="true"><Icone nom="document" /></span>
          <a href={`/supports/${s.id}`} target="_blank" rel="noopener" className="min-w-0">
            <span className="block truncate font-semibold">{s.titre}</span>
            <span className="block text-sm text-doux">{sorteFichier(s.nomFichier, s.typeMime)} · {tailleLisible(s.taille)} · {utilise(s.formations)}</span>
          </a>
          <span className="actions-support">
            <BoutonTelecharger href={`/supports/${s.id}?telecharger`} nom={s.titre} />
            <RemplacerFichier support={s.id} />
            <SupprimerPourDeBon quoi="ce support" explication={`Le fichier est effacé${s.formations > 0 ? `, et il disparaît de ${utilise(s.formations)}` : ''}.`}
              supprimer={retirerSupportAction.bind(null, s.id)} discret />
          </span>
        </li>
      ))}
    </ul>
  );
}
