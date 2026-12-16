import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './globals.css';
import { COULEUR_BARRE, SCRIPT_APPARENCE } from '@/lib/apparence/apparence';

export const metadata: Metadata = {
  title: { default: 'Bureau SimTech-VO', template: '%s · Bureau SimTech-VO' },
  description: 'L’appli de gestion de l’association SimTech-VO.',
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'Bureau', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: COULEUR_BARRE.clair },
    { media: '(prefers-color-scheme: dark)', color: COULEUR_BARRE.sombre },
  ],
  viewportFit: 'cover',
};

export default function RacineLayout({ children }: { children: React.ReactNode }) {
  return (
    // Le thème choisi (Réglages › Apparence) est posé par le script avant l'affichage.
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_APPARENCE }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
