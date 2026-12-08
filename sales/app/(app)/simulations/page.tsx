import type { Metadata } from 'next';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { getDb } from '@/lib/server/db';
import type { Family } from '@/lib/domain';
import { format, formatDate } from '@/lib/i18n';
import { getI18n, requireOnboarded } from '@/lib/server/context';
import { listSimulations } from '@/lib/simulations/service';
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
  const rows = await listSimulations(await getDb(), auth);

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-[28px] leading-tight font-bold tracking-[-0.025em] text-bs-ink sm:text-[32px]">{h.title}</h1>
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
            <thead className="bg-bs-soft text-left text-[11.5px] tracking-[0.06em] text-bs-ink-2 uppercase">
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
                <tr key={row.id} className="border-t border-bs-line transition-colors hover:bg-[#fafaff]">
                  <td className="px-5 py-3.5">
                    <Link href={`/simulations/${row.id}`} className="font-semibold text-bs-ink hover:text-bs-violet">
                      {row.scenarioTitle}
                    </Link>
                    <p className="mt-0.5 text-[12.5px] text-bs-ink-2">{t.enums.family[row.scenarioFamily as Family]}</p>
                  </td>
                  <td className="px-5 py-3 whitespace-nowrap text-muted-foreground">{formatDate(row.createdAt, locale)}</td>
                  <td className="px-5 py-3 whitespace-nowrap text-muted-foreground tabular-nums">
                    {row.durationSeconds == null ? '—' : duration(row.durationSeconds, h.seconds, format)}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusBadge status={row.status} t={t} />
                  </td>
                  <td className="px-5 py-3">{row.overallScore == null ? <span className="text-muted-foreground">—</span> : <LevelBadge score={row.overallScore} labels={t.report.levels} />}</td>
                  <td className="px-5 py-3 text-right tabular-nums">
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
