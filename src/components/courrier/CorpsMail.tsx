import Link from 'next/link';
import { Icone } from '@/components/Icone';
import { lireCorps, type Morceau } from '@/lib/courrier/corps';

/** Le texte d'un mail, mis en page pour la lecture. Rien n'y est interprété comme du HTML. */
export function CorpsMail({ texte }: { texte: string }) {
  const blocs = lireCorps(texte);
  return (
    <div className="corps-mail">
      {blocs.map((b, i) => {
        switch (b.sorte) {
          case 'titre':
            return <p key={i} className="corps-titre">{b.texte}</p>;
          case 'bouton':
            return (
              <p key={i}>
                <a href={b.url} target="_blank" rel="noopener noreferrer nofollow" className="corps-bouton" title={b.url}>
                  {b.texte}<Icone nom="fleche" className="size-3.5 -rotate-45" />
                </a>
              </p>
            );
          case 'liste':
            return <ul key={i} className="corps-liste">{b.elements.map((e, j) => <li key={j}><Ligne morceaux={e} /></li>)}</ul>;
          case 'citation':
            return (
              <details key={i} className="corps-citation">
                <summary>Message cité</summary>
                <p>{b.texte}</p>
              </details>
            );
          case 'signature':
            return <div key={i} className="corps-signature">{b.lignes.map((l, j) => <p key={j}><Ligne morceaux={l} /></p>)}</div>;
          default:
            return <p key={i}>{b.lignes.map((l, j) => <span key={j}>{j > 0 && <br />}<Ligne morceaux={l} /></span>)}</p>;
        }
      })}
    </div>
  );
}

function Ligne({ morceaux }: { morceaux: Morceau[] }) {
  return (
    <>
      {morceaux.map((m, i) => {
        if (m.sorte === 'lien') {
          return (
            <a key={i} href={m.url} target="_blank" rel="noopener noreferrer nofollow" className="corps-lien" title={m.url}>
              {m.texte}<Icone nom="fleche" className="size-3 -rotate-45" />
            </a>
          );
        }
        if (m.sorte === 'mail') return <Link key={i} href={`/courrier/nouveau?a=${encodeURIComponent(m.texte)}`} className="corps-adresse" title="Lui écrire depuis l’appli">{m.texte}</Link>;
        if (m.sorte === 'telephone') return <a key={i} href={`tel:${m.numero}`} className="corps-adresse whitespace-nowrap">{m.texte}</a>;
        return <span key={i}>{m.texte}</span>;
      })}
    </>
  );
}
