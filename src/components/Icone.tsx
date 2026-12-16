import type { Icone as NomIcone } from '@/lib/roles';

export type NomTrace = NomIcone | 'chevron' | 'sortie' | 'cloche' | 'chercher' | 'tache' | 'fleche' | 'telephone' | 'client' | 'coche' | 'croix' | 'enveloppe' | 'trombone' | 'cadenas' | 'crayon' | 'telecharger';

const TRACES: Record<NomTrace, string> = {
  maison: 'M3 11l9-7 9 7M5 10v10h14V10',
  dossier: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  message: 'M4 5h16v11H8l-4 4z',
  agenda: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
  euro: 'M17.5 7.5A6.5 6.5 0 1 0 17.5 16.5M4 10.5h9M4 13.5h9',
  document: 'M6 3h9l4 4v14H6zM14 3v5h5',
  formation: 'M3 8l9-4 9 4-9 4zM7 10v5c0 1.5 2.5 3 5 3s5-1.5 5-3v-5',
  membres: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6',
  reglages: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  plus: 'M4 6h16M4 12h16M4 18h16',
  ajouter: 'M12 5v14M5 12h14',
  chevron: 'M9 6l6 6-6 6',
  sortie: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  cloche: 'M6 16v-5a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2.2 2.2 0 0 0 4 0',
  chercher: 'M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20.5 20.5l-5-5',
  tache: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 12.3l2.4 2.4 4.6-4.8',
  fleche: 'M5 12h14M13 6l6 6-6 6',
  client: 'M4 20.5V7.5l8-4 8 4v13M2.5 20.5h19M9 20.5v-5h6v5M8.5 10h.01M12 10h.01M15.5 10h.01',
  telephone: 'M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5zM11 18.5h2',
  coche: 'M5 12.5l4.5 4.5L19 7.5',
  croix: 'M6 6l12 12M18 6L6 18',
  enveloppe: 'M3.5 6h17v12h-17zM3.5 6.5l8.5 6.5 8.5-6.5',
  cadenas: 'M6 10.5h12v10H6zM8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3',
  simulateur: 'M3.5 5h17v11h-17zM8 20h8M12 16v4M10 8.5l4.5 2.5-4.5 2.5z',
  diffuser: 'M12 12.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM8 15a5.5 5.5 0 0 1 0-8M16 7a5.5 5.5 0 0 1 0 8M5.2 17.8a9.5 9.5 0 0 1 0-13.6M18.8 4.2a9.5 9.5 0 0 1 0 13.6M12 12.5V21',
  graphique: 'M4 20.5h16M6.5 17v-5M11 17V7M15.5 17v-8M20 17V4.5',
  repertoire: 'M6.5 3.5h11a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5h-11zM4.5 7.5h3M4.5 12h3M4.5 16.5h3M12.5 11.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9.5 16c.6-1.6 1.7-2.4 3-2.4s2.4.8 3 2.4',
  crayon: 'M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17zM13.5 8.5l2 2',
  telecharger: 'M12 3.5v11M7.5 10l4.5 4.5 4.5-4.5M5 19.5h14',
  trombone: 'M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.2-8.2a3.3 3.3 0 0 1 4.7 4.7l-8.2 8.2a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4',
};

export function Icone({ nom, className = 'size-[18px]' }: { nom: NomTrace; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <path d={TRACES[nom]} />
    </svg>
  );
}
