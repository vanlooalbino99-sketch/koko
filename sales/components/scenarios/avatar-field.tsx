'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Shuffle, UserRound, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { findAvatars, type AvatarAge, type AvatarFilter, type AvatarGender } from '@/lib/avatars/catalog';
import { prospectLook } from '@/lib/avatars/prospect';
import { avatarUrl } from '@/lib/avatars/render';
import { outfitFor } from '@/lib/avatars/situation';
import { isOneOf, LOCALES, MANNERS, PERSONALITIES } from '@/lib/domain';
import { format } from '@/lib/i18n/format';
import { cn } from '@/lib/utils';

const PAGE = 24;

// Champs du formulaire dont dépend le visage (tenue d'après le poste et le secteur, humeur d'après la personnalité).
export type AvatarContext = {
  name: string;
  role: string;
  company: string;
  industry: string;
  language: string;
  personality: string;
  manners: string;
};
export const AVATAR_CONTEXT_FIELDS: Record<string, keyof AvatarContext> = {
  'prospect.name': 'name',
  'prospect.role': 'role',
  'prospect.company': 'company',
  industry: 'industry',
  language: 'language',
  'prospect.personality': 'personality',
  'prospect.manners': 'manners',
};

// Visage du prospect : automatique (d'après son prénom et son poste) ou choisi parmi les 2000 du catalogue, avec un
// aperçu dans la tenue de son métier et l'humeur de sa personnalité.
export function AvatarField({ initial, context, labels, error }: { initial: string; context: AvatarContext; labels: Record<string, string>; error?: string }) {
  const [selected, setSelected] = useState<number | null>(() => (/^\d{1,4}$/.test(initial) ? Number(initial) : null));
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<AvatarFilter>({});
  const [page, setPage] = useState(0);

  const language = isOneOf(LOCALES, context.language) ? context.language : 'fr';
  const personality = isOneOf(PERSONALITIES, context.personality) ? context.personality : 'skeptical';
  const manners = isOneOf(MANNERS, context.manners) ? context.manners : undefined;
  const look = prospectLook(
    language,
    { name: context.name.trim() || '—', role: context.role, company: context.company, personality, manners, avatarId: selected ?? undefined },
    context.industry,
  );
  const pool = useMemo(() => (open ? findAvatars(filter) : []), [open, filter]);
  const pages = Math.max(1, Math.ceil(pool.length / PAGE));
  const shown = pool.slice(page * PAGE, page * PAGE + PAGE);
  const filterBy = (patch: AvatarFilter) => {
    setFilter((f) => ({ ...f, ...patch }));
    setPage(0);
  };
  const pick = (value: string) => (value ? value : undefined);

  return (
    <div className="grid gap-2" role="group" aria-labelledby="avatar-label" aria-describedby="avatar-hint">
      <p id="avatar-label" className="text-sm font-medium">
        {labels.avatar}
      </p>
      <input type="hidden" name="prospect.avatarId" value={selected ?? ''} />
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-bs-line bg-white p-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={avatarUrl(look.avatar.id, look.outfit, look.mood)}
          alt=""
          width={72}
          height={72}
          className="size-[72px] shrink-0 rounded-full bg-bs-soft ring-1 ring-bs-line"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-bs-ink">{selected ? format(labels.avatarChosen, { n: selected }) : labels.avatarAuto}</p>
          <p id="avatar-hint" className="mt-0.5 text-xs text-muted-foreground">
            {labels.avatarHint}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {selected !== null && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(null)}>
              <UserRound /> {labels.avatarAuto}
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="avatar-picker">
            {open ? <X /> : <UserRound />} {open ? labels.avatarClose : labels.avatarChoose}
          </Button>
        </div>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}

      {open && (
        <div id="avatar-picker" className="grid gap-3 rounded-2xl border border-bs-line bg-bs-soft/60 p-3 sm:p-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-xs font-medium text-bs-ink-2">
              {labels.avatarGender}
              <Select value={filter.gender ?? ''} onChange={(e) => filterBy({ gender: pick(e.target.value) as AvatarGender | undefined })} className="h-9 w-32">
                <option value="">{labels.avatarAll}</option>
                <option value="female">{labels.avatarFemale}</option>
                <option value="male">{labels.avatarMale}</option>
              </Select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-bs-ink-2">
              {labels.avatarAge}
              <Select value={filter.age ?? ''} onChange={(e) => filterBy({ age: pick(e.target.value) as AvatarAge | undefined })} className="h-9 w-32">
                <option value="">{labels.avatarAll}</option>
                <option value="young">{labels.avatarYoung}</option>
                <option value="adult">{labels.avatarAdult}</option>
                <option value="senior">{labels.avatarSenior}</option>
              </Select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-bs-ink-2">
              {labels.avatarSkin}
              <Select value={filter.skin ?? ''} onChange={(e) => filterBy({ skin: pick(e.target.value) as AvatarFilter['skin'] })} className="h-9 w-32">
                <option value="">{labels.avatarAll}</option>
                <option value="light">{labels.avatarLight}</option>
                <option value="medium">{labels.avatarMedium}</option>
                <option value="deep">{labels.avatarDeep}</option>
              </Select>
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9"
              disabled={pool.length === 0}
              onClick={() => setSelected(pool[Math.floor(Math.random() * pool.length)]!.id)}
            >
              <Shuffle /> {labels.avatarShuffle}
            </Button>
            <p className="ml-auto text-xs text-bs-ink-2" aria-live="polite">
              {format(labels.avatarCount, { n: pool.length })}
            </p>
          </div>
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
            {shown.map((a) => {
              const on = a.id === selected;
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(a.id)}
                    aria-pressed={on}
                    aria-label={format(labels.avatarPick, { n: a.id })}
                    title={`#${a.id}`}
                    className={cn(
                      'block w-full rounded-full p-0.5 ring-2 transition-shadow focus-visible:ring-bs-violet focus-visible:outline-none',
                      on ? 'ring-bs-violet' : 'ring-transparent hover:ring-bs-line',
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={avatarUrl(a.id, outfitFor(a, context.role, context.industry, context.company), look.mood)}
                      alt=""
                      width={80}
                      height={80}
                      loading="lazy"
                      decoding="async"
                      className="aspect-square w-full rounded-full bg-white"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
          {pages > 1 && (
            <div className="flex items-center justify-between gap-3">
              <Button type="button" variant="ghost" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft /> {labels.avatarPrev}
              </Button>
              <p className="text-xs text-bs-ink-2">{format(labels.avatarPage, { page: page + 1, pages })}</p>
              <Button type="button" variant="ghost" size="sm" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>
                {labels.avatarNext} <ChevronRight />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
