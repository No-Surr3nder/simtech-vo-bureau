export default function ChargementEvenement() {
  return (
    <div className="contenu" aria-busy="true" aria-label="Chargement">
      <div className="squelette h-4 w-40" />
      <div className="squelette mt-3 h-8 w-2/3" />
      <div className="squelette mt-8 h-40 w-full" />
    </div>
  );
}
