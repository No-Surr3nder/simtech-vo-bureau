export default function ChargementFil() {
  return (
    <div className="contenu" aria-busy="true" aria-label="Chargement">
      <div className="squelette h-8 w-1/2" />
      <div className="squelette mt-8 h-16 w-2/3" />
      <div className="squelette mt-3 ml-auto h-12 w-1/2" />
    </div>
  );
}
