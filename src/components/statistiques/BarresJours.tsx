import { moyenne } from '@/lib/statistiques/calcul';

const JOUR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const jourCourt = (iso: string) => JOUR.format(new Date(`${iso.slice(0, 10)}T12:00:00Z`));
const fr = (n: number) => n.toLocaleString('fr-FR');

/**
 * Une barre par jour (une seule série : pas de légende), la moyenne en pointillé, le jour le plus fort
 * en orange. Toucher ou survoler une barre donne le chiffre ; le tableau des chiffres est juste dessous.
 */
export function BarresJours({ jours, unite, titre }: { jours: { cle: string; n: number }[]; unite: [string, string]; titre: string }) {
  const max = Math.max(1, ...jours.map((j) => j.n));
  const m = moyenne(jours.map((j) => j.n));
  const fort = jours.reduce((a, j) => (j.n > a.n ? j : a), jours[0] ?? { cle: '', n: 0 });
  const dit = (n: number) => `${fr(n)} ${n > 1 ? unite[1] : unite[0]}`;
  return (
    <figure className="barres-jours m-0">
      <div className="barres-jours-zone">
        {m > 0 && <div className="barres-jours-moyenne" style={{ bottom: `${(m / max) * 100}%` }}><span>moyenne {m < 1 ? '< 1' : fr(Math.round(m))}</span></div>}
        <ol className="barres-jours-liste" aria-label={titre}>
          {jours.map((j) => (
            <li key={j.cle} tabIndex={0} aria-label={`${jourCourt(j.cle)} : ${dit(j.n)}`}>
              <span className={`barre${j.n > 0 && j.cle === fort.cle ? ' barre-forte' : ''}`} style={{ height: `${j.n ? Math.max(3, (j.n / max) * 100) : 1}%` }} />
              <span className="infobulle" aria-hidden><b>{fr(j.n)}</b> · {jourCourt(j.cle)}</span>
            </li>
          ))}
        </ol>
      </div>
      <figcaption className="mt-2 flex justify-between text-xs text-doux">
        <span>{jours[0] ? jourCourt(jours[0].cle) : ''}</span>
        {fort.n > 0 && <span>Le plus fort : {jourCourt(fort.cle)}, {dit(fort.n)}</span>}
        <span>Aujourd’hui</span>
      </figcaption>
      <details className="mt-3 text-sm">
        <summary className="lien-discret cursor-pointer">Voir les chiffres jour par jour</summary>
        <table className="tableau-chiffres mt-2">
          <thead><tr><th scope="col">Jour</th><th scope="col">{unite[1].charAt(0).toUpperCase() + unite[1].slice(1)}</th></tr></thead>
          <tbody>{[...jours].reverse().map((j) => <tr key={j.cle}><td>{jourCourt(j.cle)}</td><td>{fr(j.n)}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
