'use client';

/** Le dernier filet : l'appli entière n'a pas pu se charger. Sans les styles de l'appli, donc tout est ici. */
export default function ErreurGenerale({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="fr">
      <body style={{ margin: 0, minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'Inter, -apple-system, system-ui, sans-serif', textAlign: 'center', colorScheme: 'light dark' }}>
        <title>Bureau SimTech-VO</title>
        <div style={{ maxWidth: 360 }}>
          <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.01em', margin: 0 }}>L’appli n’a pas pu se charger.</h1>
          <p style={{ marginTop: 8, opacity: 0.7 }}>Vérifie le réseau, puis réessaie.</p>
          <button type="button" onClick={() => retry()}
            style={{ marginTop: 24, padding: '12px 22px', borderRadius: 12, border: 0, background: '#1d1d1f', color: '#fff', fontSize: 16, fontWeight: 600, cursor: 'pointer' }}>
            Réessayer
          </button>
        </div>
      </body>
    </html>
  );
}
