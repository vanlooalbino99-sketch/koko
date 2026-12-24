import type { Metadata, Viewport } from 'next';
import { GeistSans } from 'geist/font/sans';
import { GeistMono } from 'geist/font/mono';
import { Suspense } from 'react';
import { VisitTracker } from '@/components/analytics/visit-tracker';
import { ChartTips } from '@/components/charts/chart-tips';
import { SCRIPT_TEINTE } from '@/components/apparence/teinte';
import { Defilement } from '@/components/defilement/defilement';
import { NavProgress } from '@/components/shell/nav-progress';
import { VerreDefs } from '@/components/verre/defs';
import { getApparence, getI18n } from '@/lib/server/context';
import '@fontsource-variable/outfit';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: { default: t.meta.title, template: `%s · ${t.common.appName}` }, description: t.meta.description };
}

export const viewport: Viewport = { themeColor: '#ffffff', colorScheme: 'light' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale } = await getI18n();
  // Réglages > Apparence : la version bleue est un attribut de <html> (app/bs-apparence.css) et un script de tête qui
  // reprend les couleurs des dessins (components/apparence/teinte.ts). Sans ce choix, rien n'est ajouté.
  const bleue = (await getApparence()) === 'bleue';
  return (
    <html lang={locale} suppressHydrationWarning data-apparence={bleue ? 'bleue' : undefined} className={`${GeistSans.variable} ${GeistMono.variable}`}>
      {bleue && (
        <head>
          <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEINTE }} />
        </head>
      )}
      <body className="min-h-dvh font-sans antialiased">
        <VerreDefs />
        <Suspense>
          <NavProgress />
        </Suspense>
        {children}
        <ChartTips />
        <Defilement />
        <VisitTracker />
      </body>
    </html>
  );
}
