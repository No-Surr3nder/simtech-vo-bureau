import { ETAPES, LIBELLES_ETAPE, type Etape } from '@/lib/dossiers/types';

/** Où en est l'affaire : Demande, Devis, Formation, Facture, Payé. */
export function BarreEtapes({ etape, clos = false }: { etape: Etape; clos?: boolean }) {
  const actuelle = ETAPES.indexOf(etape);
  return (
    <ol className={`etapes-dossier ${clos ? 'clos' : ''}`} aria-label="Étapes du dossier">
      {ETAPES.map((e, i) => (
        <li key={e} className={i < actuelle ? 'faite' : i === actuelle ? 'actuelle' : ''} aria-current={i === actuelle ? 'step' : undefined}>
          <span className="trait" aria-hidden="true" />
          <span className="nom">{LIBELLES_ETAPE[e]}{i < actuelle && <span className="coche"> ✓</span>}{i < actuelle && <span className="sr-only"> (faite)</span>}</span>
        </li>
      ))}
    </ol>
  );
}
