export default function Chargement() {
  return (
    <div className="contenu contenu-etroit" aria-busy="true" aria-label="Chargement">
      <div className="squelette h-4 w-40" />
      <div className="squelette mt-4 h-9 w-3/4" />
      <div className="squelette mt-8 h-32 w-full" />
    </div>
  );
}
