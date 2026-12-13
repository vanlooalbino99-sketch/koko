import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { LegalPage } from '@/components/legal/legal-page';
import { LEGAL_DOCUMENTS, isLegalSlug } from '@/lib/legal/documents';
import { getI18n } from '@/lib/server/context';

// Pages légales publiques (Legal Notice, Terms of Service, Privacy Policy, Cookie Policy) : texte anglais,
// interface dans la langue choisie. Contenu dans lib/legal, identité de la société dans lib/legal/company.ts.

export const viewport: Viewport = { themeColor: '#ffffff', colorScheme: 'light' };

type Props = { params: Promise<{ doc: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { doc } = await params;
  if (!isLegalSlug(doc)) return {};
  return { title: LEGAL_DOCUMENTS[doc].title, description: LEGAL_DOCUMENTS[doc].summary };
}

export default async function LegalDocumentPage({ params }: Props) {
  const { doc } = await params;
  if (!isLegalSlug(doc)) notFound();
  const { t, locale } = await getI18n();
  return <LegalPage t={t} locale={locale} slug={doc} />;
}
