import { Icone } from '@/components/Icone';

/** Télécharger un fichier de l'appli (document, support, justificatif) : le lien porte « ?telecharger ». */
export function BoutonTelecharger({ href, nom }: { href: string; nom: string }) {
  return (
    <a href={href} download className="bouton-telecharger" aria-label={`Télécharger ${nom}`} title="Télécharger">
      <Icone nom="telecharger" className="size-[18px]" />
    </a>
  );
}
