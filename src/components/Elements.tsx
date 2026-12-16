import Link from 'next/link';
import { Icone } from './Icone';
import { initiale } from '@/lib/format';

export function Avatar({ prenom, taille = 'size-8' }: { prenom: string; taille?: string }) {
  return <span aria-hidden="true" className={`avatar ${taille}`}>{initiale(prenom)}</span>;
}

export function TitreSection({ children, lien }: { children: React.ReactNode; lien?: { href: string; libelle: string } }) {
  return (
    <div className="titre-section">
      <h2>{children}</h2>
      {lien && <Link href={lien.href}>{lien.libelle} ›</Link>}
    </div>
  );
}

/**
 * « Nouveau… » en tête d'une liste : toujours la même allure (un + et le mot), en second plan. Le
 * bouton principal reste celui de l'écran ouvert à côté (un seul par écran). `principal` : la page
 * n'a pas d'autre geste (Frais, Documents).
 */
export function BoutonNouveau({ href, children, principal = false }: { href: string; children: React.ReactNode; principal?: boolean }) {
  return (
    <Link href={href} className={`bouton ${principal ? 'bouton-principal' : 'bouton-secondaire bouton-petit'} bouton-nouveau`}>
      <Icone nom="ajouter" className={principal ? 'size-[18px]' : 'size-4'} />{children}
    </Link>
  );
}

export function Liste({ children }: { children: React.ReactNode }) {
  return <ul className="liste">{children}</ul>;
}

export function Ligne({ titre, detail, droite, href }: { titre: React.ReactNode; detail?: React.ReactNode; droite?: React.ReactNode; href?: string }) {
  const contenu = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{titre}</span>
        {detail && <span className="block text-sm text-doux">{detail}</span>}
      </span>
      {droite}
      {href && <Icone nom="chevron" className="size-4 text-[var(--chevron)]" />}
    </>
  );
  return <li>{href ? <Link href={href} className="ligne">{contenu}</Link> : <div className="ligne">{contenu}</div>}</li>;
}

/** Écran d'un espace qui n'est pas encore construit : dit clairement ce qui arrive et quand. */
export function Bientot({ titre, etape, ce }: { titre: string; etape: number; ce: string[] }) {
  return (
    <div className="contenu">
      <h1 className="titre-page">{titre}</h1>
      <div className="carte mt-6 p-5">
        <p className="font-semibold">Arrive à l’étape {etape} de la construction.</p>
        <p className="mt-1 text-doux">Ce que tu trouveras ici :</p>
        <ul className="mt-3 list-disc space-y-1 pl-5">{ce.map((c) => <li key={c}>{c}</li>)}</ul>
      </div>
    </div>
  );
}
