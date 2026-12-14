/** Un choix parmi quelques-uns, en pastilles (bouton radio sous le capot). */
export function Puce({ nom, valeur, coche, onChange, children }: { nom: string; valeur: string; coche: boolean; onChange: () => void; children: React.ReactNode }) {
  return (
    <label className="puce">
      <input type="radio" name={nom} value={valeur} checked={coche} onChange={onChange} />
      {children}
    </label>
  );
}
