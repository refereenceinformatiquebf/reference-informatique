import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Mise a jour de securite 16.4.0 -> 16.4.5 (voir registry.npmjs.org advisories) :
  // marque que cette mise a jour a ete appliquee par l'agent de securite Next.js.
  experimental: {
    agentUpgrade: "security",
  },
  // Décision d'architecture (voir PLAYBOOK-CONSTRUCTION.md, Étape 1) :
  // Next.js 16 introduit un nouveau modèle de rendu opt-in ("Cache Components",
  // activé via `cacheComponents: true`) qui exige un traitement explicite
  // (`use cache`, `<Suspense>`, `connection()`) de chaque accès à cookies(),
  // headers(), searchParams ou à une donnée non mise en cache, sous peine
  // d'erreur de build. On le laisse volontairement désactivé (comportement
  // par défaut) pour tout le projet : le modèle de rendu précédent (stable,
  // documenté, sans nouvelle surface d'erreurs à apprendre) suffit largement
  // aux besoins de ce site. À reconsidérer plus tard uniquement si un besoin
  // de performance précis et mesuré le justifie — jamais par défaut.
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/**",
      },
    ],
  },

  // Pas de `redirects()` pour les anciennes adresses des produits : voir
  // canonicalProductRedirect (lib/catalog/paths.ts), appelé par proxy.ts.

  // Le logo des PDF (attestations, reçus) est lu sur le disque : on l'embarque
  // explicitement dans les fonctions qui les génèrent (sinon repli réseau).
  outputFileTracingIncludes: {
    "/api/**": ["./public/brand/logo-icon.png"],
    "/admin/**": ["./public/brand/logo-icon.png"],
  },

  async headers() {
    return [
      {
        // S'applique à toutes les routes.
        source: "/:path*",
        headers: [
          // Empêche toute intégration du site dans une iframe externe —
          // vise en particulier les routes de streaming de contenu
          // (Étape 15), qui ne doivent jamais être embarquées ailleurs.
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          // Décision d'architecture (voir PLAYBOOK-CONSTRUCTION.md, Étape 19) :
          // une CSP stricte avec script-src à base de nonce (le modèle
          // recommandé par Next.js) exige un nonce différent à chaque
          // requête, ce qui force TOUTES les pages en rendu dynamique —
          // annulerait directement le travail de l'Étape 5 (pages marketing
          // statiques et rapides). On pose ici les directives qui ne posent
          // pas ce compromis (frame-ancestors, object-src, base-uri) ; la
          // directive script-src stricte à base de nonce reste un chantier
          // documenté à part, à activer seulement si mesuré nécessaire.
          {
            key: "Content-Security-Policy",
            value: [
              "frame-ancestors 'none'",
              "object-src 'none'",
              "base-uri 'self'",
            ].join("; "),
          },
        ],
      },
      {
        // Seul le formulaire de la clé peut demander la position du client (bouton facultatif
        // « Ajouter ma position ») : partout ailleurs la géolocalisation reste interdite.
        source: "/cle-formations-completes/commander",
        headers: [
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
      {
        // Aperçu du PDF d'une attestation dans la fiche de l'administration :
        // seul le site lui-même peut l'afficher dans un cadre (jamais un site tiers).
        // Pas de `object-src 'none'` sur un PDF : il empêche le lecteur PDF de
        // Chrome de s'afficher (aperçu et ouverture « en ligne »).
        source: "/api/attestations/:code/pdf",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Content-Security-Policy",
            value: ["frame-ancestors 'self'", "base-uri 'self'"].join("; "),
          },
        ],
      },
      {
        // Reçus : jamais dans un cadre, mais lisibles en ligne dans le navigateur.
        source: "/api/recu/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: ["frame-ancestors 'none'", "base-uri 'self'"].join("; "),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
