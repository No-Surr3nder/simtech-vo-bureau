import 'server-only';
import path from 'node:path';
import { Font } from '@react-pdf/renderer';

let pret = false;

/**
 * Les polices de la charte, embarquées dans le PDF (Inter, JetBrains Mono, licence OFL) :
 * le document s'affiche pareil partout. Les fichiers sont dans le dépôt, et inclus dans
 * les fonctions de Vercel (next.config : outputFileTracingIncludes).
 */
export function enregistrerPolices(): void {
  if (pret) return;
  const fichier = (nom: string) => path.join(process.cwd(), 'src/lib/pdf/polices', nom);
  Font.register({
    family: 'Inter',
    fonts: [
      { src: fichier('Inter-400.woff'), fontWeight: 400 },
      { src: fichier('Inter-600.woff'), fontWeight: 600 },
      { src: fichier('Inter-700.woff'), fontWeight: 700 },
      { src: fichier('Inter-800.woff'), fontWeight: 800 },
    ],
  });
  Font.register({
    family: 'JetBrains Mono',
    fonts: [
      { src: fichier('JetBrainsMono-500.woff'), fontWeight: 500 },
      { src: fichier('JetBrainsMono-700.woff'), fontWeight: 700 },
    ],
  });
  // Pas de coupure de mots : un devis se lit d'une traite.
  Font.registerHyphenationCallback((mot) => [mot]);
  pret = true;
}
