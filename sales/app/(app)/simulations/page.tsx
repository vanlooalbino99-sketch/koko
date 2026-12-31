import type { Metadata } from 'next';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { CallPortrait } from '@/components/simulations/call-portrait';
import { getDb } from '@/lib/server/db';
import type { Family } from '@/lib/domain';
import { format, formatDate } from '@/lib/i18n';
import { getI18n, requireOnboarded } from '@/lib/server/context';
import { callProspects, listSimulations } from '@/lib/simulations/service';
import { StatusBadge, duration } from './status';
import { LevelBadge } from '@/components/report/level';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.history.title };
}

export default async function SimulationsPage() {
  const { auth } = await requireOnboarded();
  const { t, locale } = await getI18n();
  const h = t.history;
  const db = await getDb();
  const rows = await listSimulations(db, auth);
  const prospects = await callProspects(
    db,
    auth,
    rows.map((r) => r.id),
  );

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="font-display text-[32px] leading-[1.04] font-bold tracking-[-0.038em] text-balance text-bs-ink sm:text-[42px]">{h.title}</h1>
        <p className="mt-1.5 text-[15px] text-bs-ink-2">{h.subtitle}</p>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#dcdce8] bg-white/60 px-4 py-12 text-center text-[15px] text-bs-ink-2">
          {h.empty}{' '}
          <Link href="/scenarios" className="font-semibold text-bs-blue hover:underline">
            {t.nav.scenarios}
          </Link>
        </p>
      ) : (
        <Card className="bs-enter overflow-x-auto p-0 sm:p-0">
          <table className="w-full text-sm">
            <thead className="bg-bs-soft text-left max-md:sr-only text-[11.5px] tracking-[0.06em] text-bs-ink-2 uppercase">
              <tr>
                <th className="px-5 py-3 font-semibold">{h.scenario}</th>
                <th className="px-5 py-3 font-semibold">{h.date}</th>
                <th className="px-5 py-3 font-semibold">{h.duration}</th>
                <th className="px-5 py-3 font-semibold">{h.status}</th>
                <th className="px-5 py-3 font-semibold">{h.level}</th>
                <th className="px-5 py-3 text-right font-semibold">{h.score}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-bs-line transition-colors hover:bg-[#fafaff] max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:items-center max-md:first:border-t-0">
                  <td className="py-2 pr-5 pl-3 max-md:pr-2">
                    <div className="flex items-center gap-3">
                      <CallPortrait prospect={prospects.get(row.id)} />
                      <div className="min-w-0">
                        <Link href={`/simulations/${row.id}`} className="font-semibold text-bs-ink hover:text-bs-violet">
                          {row.scenarioTitle}
                        </Link>
                        <p className="mt-0.5 text-[12.5px] text-bs-ink-2">
                          {[prospects.get(row.id)?.name, t.enums.family[row.scenarioFamily as Family]].filter(Boolean).join(' · ')}
                        </p>
                        {/* Téléphone : la date et la durée descendent sous le titre, le statut seulement s'il reste à faire. */}
                        <p aria-hidden="true" className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-bs-ink-2 md:hidden">
                          {formatDate(row.createdAt, locale)}
                          {row.durationSeconds != null && ` · ${duration(row.durationSeconds, h.seconds, format)}`}
                          {row.status !== 'completed' && <StatusBadge status={row.status} t={t} />}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3 whitespace-nowrap text-muted-foreground max-md:sr-only">{formatDate(row.createdAt, locale)}</td>
                  <td className="px-5 py-3 whitespace-nowrap text-muted-foreground tabular-nums max-md:sr-only">
                    {row.durationSeconds == null ? '—' : duration(row.durationSeconds, h.seconds, format)}
                  </td>
                  <td className="px-5 py-3.5 max-md:sr-only">
                    <StatusBadge status={row.status} t={t} />
                  </td>
                  <td className="px-5 py-3 max-md:sr-only">{row.overallScore == null ? <span className="text-muted-foreground">—</span> : <LevelBadge score={row.overallScore} labels={t.report.levels} />}</td>
                  <td className="px-5 py-3 text-right tabular-nums max-md:pl-0">
                    {row.overallScore == null ? (
                      '—'
                    ) : (
                      <span className="inline-flex min-w-10 justify-center rounded-full bg-[#f1ecfe] px-2.5 py-0.5 text-[13px] font-semibold text-bs-violet">
                        {row.overallScore}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
