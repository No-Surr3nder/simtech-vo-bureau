export default function Chargement() {
  return (
    <div className="ecran-devis" aria-busy="true" aria-label="Chargement de la facture">
      <div className="devis-saisie">
        <div className="squelette h-4 w-40" />
        <div className="squelette mt-3 h-9 w-64" />
        <div className="squelette mt-8 h-44 w-full" />
        <div className="squelette mt-6 h-64 w-full" />
      </div>
      <div className="devis-apercu"><div className="squelette apercu-feuille" /></div>
    </div>
  );
}
