import type { Metadata } from 'next';
import Link from 'next/link';
import { Search, Sparkles } from 'lucide-react';
import { GenerateButton } from '@/components/scenarios/generate-button';
import { ScenarioCard } from '@/components/scenarios/scenario-card';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/field';
import { Input, Select } from '@/components/ui/input';
import { getDb } from '@/lib/server/db';
import { DIFFICULTIES, FAMILIES, LOCALES, isOneOf } from '@/lib/domain';
import { format } from '@/lib/i18n';
import { cardProspects, listScenarios } from '@/lib/scenarios/service';
import { getI18n, requireOnboarded } from '@/lib/server/context';
import { cn } from '@/lib/utils';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.scenarios.title };
}

type Params = { q?: string; family?: string; difficulty?: string; language?: string; scope?: string; saved?: string };

export default async function ScenariosPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { auth } = await requireOnboarded();
  const { t } = await getI18n();
  const s = t.scenarios;
  const params = await searchParams;
  const scope = isOneOf(['all', 'catalog', 'private', 'mine'] as const, params.scope) ? params.scope : 'all';
  const filters = {
    q: params.q?.slice(0, 80),
    family: isOneOf(FAMILIES, params.family) ? params.family : undefined,
    difficulty: isOneOf(DIFFICULTIES, params.difficulty) ? params.difficulty : undefined,
    language: isOneOf(LOCALES, params.language) ? params.language : undefined,
    scope,
  };
  const db = await getDb();
  const rows = await listScenarios(db, auth, filters);
  const prospects = await cardProspects(db, rows);
  const tabHref = (value: string) => {
    const next = new URLSearchParams(Object.entries({ ...filters, scope: value }).filter((e): e is [string, string] => !!e[1]));
    return `/scenarios?${next}`;
  };

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-[32px] leading-[1.04] font-bold tracking-[-0.038em] text-balance text-bs-ink sm:text-[42px]">{s.title}</h1>
          <p className="mt-1.5 text-[15px] text-bs-ink-2">{s.subtitle}</p>
        </div>
        <Link href="/scenarios/generate" className="bs-btn bs-btn-secondary">
          <Sparkles className="size-4" aria-hidden="true" /> {s.generateCta}
        </Link>
      </div>
      {params.saved === 'archived' && <FormAlert tone="success" message={s.archived} />}
      {params.saved === 'removed' && <FormAlert tone="success" message={t.generate.removed} />}

      <nav aria-label={s.title} className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-white p-1 ring-1 ring-bs-line [scrollbar-width:none]">
        {(
          [
            ['all', s.scopeAll],
            ['catalog', s.scopeCatalog],
            ['private', s.scopePrivate],
            ['mine', s.scopeMine],
          ] as const
        ).map(([value, label]) => (
          <Link
            key={value}
            href={tabHref(value)}
            aria-current={scope === value ? 'page' : undefined}
            className={cn(
              'flex h-9 shrink-0 items-center rounded-lg px-4 text-[13.5px] whitespace-nowrap transition-colors',
              scope === value ? 'bg-[#f1ecfe] font-semibold text-bs-violet' : 'font-medium text-bs-ink-2 hover:bg-bs-soft hover:text-bs-ink',
            )}
          >
            {label}
          </Link>
        ))}
      </nav>

      <form className="bs-panel grid gap-3 p-4 md:grid-cols-3 xl:grid-cols-[1.2fr_1fr_1fr_1.25fr_auto]" role="search">
        <input type="hidden" name="scope" value={scope} />
        <div className="relative md:col-span-3 xl:col-span-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input name="q" type="search" defaultValue={filters.q} placeholder={t.nav.search} aria-label={t.nav.search} className="pl-9" />
        </div>
        <Select name="family" defaultValue={filters.family ?? ''} aria-label={s.filterFamily}>
          <option value="">{s.filterFamily} · {s.any}</option>
          {FAMILIES.map((f) => (
            <option key={f} value={f}>
              {t.enums.family[f]}
            </option>
          ))}
        </Select>
        <Select name="difficulty" defaultValue={filters.difficulty ?? ''} aria-label={s.filterDifficulty}>
          <option value="">{s.filterDifficulty} · {s.any}</option>
          {DIFFICULTIES.map((d) => (
            <option key={d} value={d}>
              {t.enums.difficulty[d]}
            </option>
          ))}
        </Select>
        <Select name="language" defaultValue={filters.language ?? ''} aria-label={s.filterLanguage}>
          <option value="">{s.filterLanguage} · {s.any}</option>
          {LOCALES.map((l) => (
            <option key={l} value={l}>
              {t.enums.language[l]}
            </option>
          ))}
        </Select>
        <div className="flex gap-2">
          <Button type="submit">{s.apply}</Button>
          <Button asChild variant="ghost">
            <Link href={`/scenarios?scope=${scope}`}>{s.reset}</Link>
          </Button>
        </div>
      </form>

      <p className="text-[13.5px] font-medium text-bs-ink-2" aria-live="polite">
        {format(s.count, { n: rows.length })}
      </p>
      {rows.length === 0 ? (
        <div className="grid justify-items-center gap-4 rounded-2xl border border-dashed border-[#dcdce8] bg-white/60 px-4 py-12 text-center">
          <p className="text-[15px] text-bs-ink-2">{scope === 'private' ? s.emptyPrivate : scope === 'mine' && !filters.q && !filters.family && !filters.difficulty && !filters.language ? s.emptyMine : s.empty}</p>
          {scope === 'mine' && <GenerateButton label={t.generate.quick} pendingLabel={t.generate.generating} className="justify-items-center" />}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((row) => (
            <ScenarioCard key={row.id} scenario={row} t={t} prospect={prospects.get(row.id)} />
          ))}
        </div>
      )}
    </div>
  );
}
