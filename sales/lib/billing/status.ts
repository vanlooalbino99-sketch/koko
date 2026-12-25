// Paiement en ligne ouvert : la clé Stripe est posée sur le serveur, même règle que billingProviderFromEnv
// (lib/billing/stripe.ts). Tant qu'elle manque, les offres payantes affichent « Paiement bientôt disponible »
// sur l'accueil et sur la page Abonnement ; elles disparaissent d'elles-mêmes au déploiement qui suit l'ajout
// de STRIPE_SECRET_KEY sur Render.
export function paymentsOpen(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}
