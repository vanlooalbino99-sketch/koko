import type { NextConfig } from 'next';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// En-têtes de sécurité communs à toutes les pages. Le micro est autorisé pour la simulation vocale.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Réponses HTML et JSON compressées par le serveur Node.
  compress: true,
  // L'application a son propre package.json dans le dépôt : on trace les fichiers depuis ce dossier.
  outputFileTracingRoot: dirname(fileURLToPath(import.meta.url)),
  // PGlite (base en mémoire du développement local) charge son propre fichier WebAssembly.
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
  experimental: { optimizePackageImports: ['lucide-react'] },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Images et vidéo de la démo (fichiers de public/demo seulement, pas la page /demo) : servies depuis
      // le cache du navigateur et du CDN pendant un jour, puis revalidées en arrière-plan.
      { source: '/demo/:file(.+\\.(?:webp|jpg|png|mp4))', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
      // Photos des prospects : la version est dans le chemin (public/faces/v1), un fichier ne change jamais. Gardées un an.
      { source: '/faces/:version/:file(\\d+\\.webp)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      // Photos d'équipes de l'accueil (public/hero/v1) : même règle, nouvelle série = nouveau dossier.
      { source: '/hero/:version/:file([a-z0-9-]+\\.webp)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      // Verre soufflé (public/verre/v1 : ondes, et icônes dans i/) : même règle.
      { source: '/verre/:version/:file([a-z0-9-]+\\.webp)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: '/verre/:version/i/:file([a-z0-9-]+\\.webp)', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
    ];
  },
};

export default config;
