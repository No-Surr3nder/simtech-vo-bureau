'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

/** Une page qui n'a pas pu se charger : on le dit simplement, et on propose de réessayer. */
export default function ErreurPage({ error, retry }: { error: unknown; retry: () => void }) {
  const [horsLigne, setHorsLigne] = useState(false);
  useEffect(() => {
    console.error(error);
    const maj = () => setHorsLigne(!navigator.onLine);
    maj();
    window.addEventListener('online', maj);
    window.addEventListener('offline', maj);
    return () => { window.removeEventListener('online', maj); window.removeEventListener('offline', maj); };
  }, [error]);
  const code = error instanceof Error && 'digest' in error ? String((error as Error & { digest?: string }).digest ?? '') : '';
  return (
    <div className="contenu grid min-h-[60dvh] place-items-center text-center">
      <div className="max-w-sm">
        <h1 className="titre-page">{horsLigne ? 'Tu es hors ligne.' : 'Cette page n’a pas pu se charger.'}</h1>
        <p className="mt-2 text-doux">
          {horsLigne ? 'Retrouve du réseau, puis réessaie.' : 'Le réseau ou la base a répondu trop lentement. Réessaie dans un instant.'}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" className="bouton bouton-principal" onClick={() => retry()}>Réessayer</button>
          <Link href="/" className="bouton bouton-secondaire">Accueil</Link>
        </div>
        {code && <p className="mt-6 text-[12px] text-doux">Code : {code}</p>}
      </div>
    </div>
  );
}
