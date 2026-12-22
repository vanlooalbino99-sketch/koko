import { pageMetadata } from '@/lib/seo';
import { company, companyAddress, site } from '@/lib/site';

export const metadata = pageMetadata({ title: 'Mentions légales et confidentialité', description: `Mentions légales et politique de confidentialité de ${site.name}.`, path: '/mentions-legales' });

// Hébergeur de cette copie du site : Render pose la variable RENDER à la construction, sinon c'est Vercel.
const host = process.env.RENDER
  ? 'Render Services, Inc., 525 Brannan Street, Suite 300, San Francisco, CA 94107, États-Unis (render.com)'
  : 'Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, États-Unis (vercel.com)';

export default function LegalPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6 md:py-24 [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_p]:mt-3 [&_p]:text-muted-foreground">
      <h1 className="text-4xl font-semibold tracking-tight">Mentions légales et confidentialité</h1>
      <h2>Éditeur</h2>
      <p>Ce site est édité par {company.legalName} (nom commercial : {site.name}), société américaine de type LLC (limited liability company) constituée dans l’État du {company.state}, aux États-Unis.</p>
      <p>Entity ID au registre du {company.state} (Secretary of State) : {company.entityId}.</p>
      <p>Siège : {companyAddress}.</p>
      <p>Directeur de la publication : {company.publisher}.</p>
      <p>Contact : <a href={`mailto:${company.email}`} className="underline underline-offset-2">{company.email}</a></p>
      <h2>Hébergement</h2>
      <p>{host}.</p>
      <h2>Données personnelles</h2>
      <p>Les informations saisies dans les formulaires de contact et de prise de rendez-vous servent uniquement à vous recontacter et à préparer votre rendez-vous. Elles sont enregistrées dans notre outil de gestion client et conservées au plus trois ans après le dernier échange. Elles ne sont ni vendues ni cédées.</p>
      <p>Vous pouvez demander l’accès, la rectification ou la suppression de vos données en écrivant à {company.email}. Vous pouvez aussi saisir la CNIL.</p>
      <h2>Cookies</h2>
      <p>Ce site n’utilise aucun cookie de mesure d’audience ni de publicité. Seule votre préférence de thème (clair ou sombre) est gardée dans votre navigateur.</p>
    </article>
  );
}
