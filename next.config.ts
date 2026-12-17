import type { NextConfig } from 'next';

/** En-têtes de sécurité sur toutes les pages : appli privée, jamais affichée dans un cadre ni indexée. */
const ENTETES = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
];

// Le PDF d'un devis s'affiche dans un cadre de l'appli elle-même (aperçu à côté du formulaire).
const ENTETES_PDF = ENTETES.map((e) => (e.key === 'X-Frame-Options' ? { ...e, value: 'SAMEORIGIN' } : e))
  .concat({ key: 'Content-Security-Policy', value: "frame-ancestors 'self'" });

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Les polices embarquées dans les PDF (Inter, JetBrains Mono) sont lues sur le disque par la fonction.
  // (les routes des PDF, et les écrans des pièces : leurs actions les fabriquent à la validation et à l'envoi).
  outputFileTracingIncludes: Object.fromEntries([...['devis', 'factures', 'avoirs'].flatMap((p) => [`/${p}/[id]/pdf`, `/${p}/[id]`]), '/compta/bilan-ag'].map((r) => [r, ['./src/lib/pdf/polices/**/*']])),
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  async headers() {
    return [
      { source: '/:chemin((?!(?:devis|factures|avoirs)/[^/]+/pdf$).*)', headers: ENTETES },
      { source: '/devis/:id/pdf', headers: ENTETES_PDF },
      { source: '/factures/:id/pdf', headers: ENTETES_PDF },
      { source: '/avoirs/:id/pdf', headers: ENTETES_PDF },
    ];
  },
};

export default nextConfig;
