import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { getDb } from '@/lib/server/db';
import type { Family } from '@/lib/domain';
import { format, formatDate } from '@/lib/i18n';
import { getI18n, requireOnboarded } from '@/lib/server/context';
import { listSimulationsPage } from '@/lib/simulations/service';
import { scheduleRecordingArchive } from '@/lib/server/recordings';
import { StatusBadge, duration } from './status';
import { LevelBadge } from '@/components/report/level';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.history.title };
}

type Props = { searchParams: Promise<{ page?: string }> };

export default async function SimulationsPage({ searchParams }: Props) {
  const { auth } = await requireOnboarded();
  const { t, locale } = await getI18n();
  const h = t.history;
  const requested = Number.parseInt((await searchParams).page ?? '1', 10);
  const db = await getDb();
  const { rows, total, page, pages, pageSize } = await listSimulationsPage(db, auth, requested);
  // Rattrape la copie de l'audio des derniers appels (y compris ceux d'avant le stockage durable).
  await scheduleRecordingArchive(db, auth.user.id);
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const href = (n: number) => (n <= 1 ? '/simulations' : `/simulations?page=${n}`);
  // Fenêtre de numéros autour de la page courante (1 … 4 5 6 … 12).
  const numbers = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const pill = 'inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-full border px-3 text-[13.5px] font-semibold transition-colors';

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-[28px] leading-tight font-bold tracking-[-0.025em] text-bs-ink sm:text-[32px]">{h.title}</h1>
        <p className="mt-1.5 text-[15px] text-bs-ink-2">
          {h.subtitle}
          {total > 0 && (
            <>
              {' '}
              <span className="font-semibold text-bs-ink">· {total === 1 ? h.countOne : format(h.countMany, { n: total })}</span>
            </>
          )}
        </p>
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
      {pages > 1 && (
        <nav aria-label={h.pagination} className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13.5px] text-bs-ink-2 tabular-nums">{format(h.shown, { from, to, total })}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {page > 1 ? (
              <Link href={href(page - 1)} className={`${pill} border-bs-line bg-white text-bs-ink hover:border-bs-violet hover:text-bs-violet`}>
                <ChevronLeft aria-hidden="true" className="size-4" />
                {h.previous}
              </Link>
            ) : null}
            {numbers.map((n, i) => (
              <span key={n} className="contents">
                {i > 0 && n - numbers[i - 1] > 1 && <span className="px-1 text-bs-ink-2">…</span>}
                {n === page ? (
                  <span aria-current="page" aria-label={format(h.pageOf, { page, pages })} className={`${pill} border-bs-violet bg-bs-violet text-white tabular-nums`}>
                    {n}
                  </span>
                ) : (
                  <Link href={href(n)} className={`${pill} border-bs-line bg-white text-bs-ink tabular-nums hover:border-bs-violet hover:text-bs-violet`}>
                    {n}
                  </Link>
                )}
              </span>
            ))}
            {page < pages ? (
              <Link href={href(page + 1)} className={`${pill} border-bs-line bg-white text-bs-ink hover:border-bs-violet hover:text-bs-violet`}>
                {h.next}
                <ChevronRight aria-hidden="true" className="size-4" />
              </Link>
            ) : null}
          </div>
        </nav>
      )}
    </div>
  );
}
