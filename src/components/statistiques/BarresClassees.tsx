const fr = (n: number) => n.toLocaleString('fr-FR');

/** Un classement : le nom, le chiffre (et la part du total), une barre fine proportionnelle au premier. */
export function BarresClassees({ lignes, unite, total, vide = 'Pas encore de chiffres.' }: {
  lignes: { nom: string; n: number; href?: string }[]; unite: [string, string]; total?: number; vide?: string;
}) {
  const utiles = lignes.filter((l) => l.n > 0);
  if (utiles.length === 0) return <p className="mt-3 text-sm text-doux">{vide}</p>;
  const max = Math.max(...utiles.map((l) => l.n));
  return (
    <ol className="barres-classees">
      {utiles.map((l) => (
        <li key={l.nom}>
          <div className="flex items-baseline justify-between gap-3 text-[14px]">
            {l.href ? <a href={l.href} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate underline decoration-[var(--champ)] underline-offset-2">{l.nom}</a> : <span className="min-w-0 truncate">{l.nom}</span>}
            <span className="shrink-0 tabular-nums text-doux">{total ? `${Math.round((l.n / total) * 100)} %` : `${fr(l.n)} ${l.n > 1 ? unite[1] : unite[0]}`}</span>
          </div>
          <div className="barre-classee" aria-hidden><span style={{ width: `${(l.n / max) * 100}%` }} /></div>
        </li>
      ))}
    </ol>
  );
}
