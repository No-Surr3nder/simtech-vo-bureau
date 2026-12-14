import Link from 'next/link';

export default function Introuvable() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Cette page n’existe pas.</h1>
        <p className="mt-2 text-doux">Le lien est peut-être ancien.</p>
        <Link href="/" className="bouton bouton-principal mt-6">Revenir à l’accueil</Link>
      </div>
    </main>
  );
}
