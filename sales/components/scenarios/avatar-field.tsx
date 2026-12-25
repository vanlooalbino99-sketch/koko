'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Shuffle, UserRound, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { FACE_COUNT, faceSrcSet, faceUrl, findFaces, isFaceId, type FaceAge, type FaceFilter, type FaceGender, type FaceSkin } from '@/lib/avatars/faces';
import { isOneOf, LOCALES } from '@/lib/domain';
import { format } from '@/lib/i18n/format';
import { cn } from '@/lib/utils';
import { prospectKey } from '@/lib/voice/prospect-key';

const PAGE = 24;

// Champs du formulaire dont dépend la photo automatique : la clé du prospect (langue, nom et société), la même que
// celle de sa voix et de sa mémoire des appels.
export type AvatarContext = { name: string; company: string; language: string };
export const AVATAR_CONTEXT_FIELDS: Record<string, keyof AvatarContext> = {
  'prospect.name': 'name',
  'prospect.company': 'company',
  language: 'language',
};

// Photo du prospect : la sienne, attribuée automatiquement (un visage différent de celui des autres prospects, dont
// l'expression suit sa personnalité), ou une photo choisie dans le catalogue : photos HD des 4 personas d'abord,
// puis les autres visages. Un nouveau prospect (nom ou société changés) reçoit la sienne à
// l'enregistrement : l'aperçu ne montre pas une photo qui ne serait pas la bonne.
export function AvatarField({
  initial,
  legacy,
  auto,
  context,
  labels,
  personas = [],
  error,
}: {
  // Photo choisie (numéro) ; vide : automatique.
  initial: string;
  // Ancien visage dessiné d'une version précédente, gardé tel quel tant qu'aucune photo n'est choisie.
  legacy: string;
  // Photo automatique du prospect enregistré, avec sa clé.
  auto: { key: string; face: number } | null;
  context: AvatarContext;
  labels: Record<string, string>;
  // Personas du filtre (valeur et nom affiché).
  personas?: { value: string; label: string }[];
  error?: string;
}) {
  const [selected, setSelected] = useState<number | null>(() => {
    const n = /^\d{1,4}$/.test(initial) ? Number(initial) : NaN;
    return isFaceId(n) ? n : null;
  });
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<FaceFilter>({});
  const [page, setPage] = useState(0);

  const language = isOneOf(LOCALES, context.language) ? context.language : 'fr';
  const autoFace = auto && auto.key === prospectKey(language, { name: context.name, company: context.company }) ? auto.face : null;
  const shown = selected ?? autoFace;
  const pool = useMemo(() => (open ? findFaces(filter) : []), [open, filter]);
  const pages = Math.max(1, Math.ceil(pool.length / PAGE));
  const visible = pool.slice(page * PAGE, page * PAGE + PAGE);
  const filterBy = (patch: FaceFilter) => {
    setFilter((f) => ({ ...f, ...patch }));
    setPage(0);
  };
  const pick = (value: string) => (value ? value : undefined);

  return (
    <div className="grid gap-2" role="group" aria-labelledby="avatar-label" aria-describedby="avatar-hint">
      <p id="avatar-label" className="text-sm font-medium">
        {labels.avatar}
      </p>
      <input type="hidden" name="prospect.faceId" value={selected ?? ''} />
      {legacy && <input type="hidden" name="prospect.avatarId" value={legacy} />}
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-bs-line bg-white p-3">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={faceUrl(shown)}
            srcSet={faceSrcSet(shown)}
            sizes="72px"
            alt=""
            width={72}
            height={72}
            className="size-[72px] shrink-0 rounded-full bg-bs-soft object-cover ring-2 ring-white shadow-[0_0_0_1px_rgb(23_23_43/0.1),0_6px_16px_-8px_rgb(23_23_43/0.35)]"
          />
        ) : (
          <span aria-hidden="true" className="grid size-[72px] shrink-0 place-items-center rounded-full bg-bs-soft ring-1 ring-bs-line">
            <UserRound className="size-8 text-bs-ink-2" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-bs-ink">{selected ? format(labels.avatarChosen, { n: selected }) : labels.avatarAuto}</p>
          <p id="avatar-hint" className="mt-0.5 text-xs text-bs-ink-2">
            {shown ? labels.avatarHint : labels.avatarPending}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {selected !== null && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(null)}>
              <UserRound /> {labels.avatarAuto}
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="avatar-picker">
            {open ? <X /> : <UserRound />} {open ? labels.avatarClose : format(labels.avatarChoose, { n: FACE_COUNT })}
          </Button>
        </div>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}

      {open && (
        <div id="avatar-picker" className="grid gap-3 rounded-2xl border border-bs-line bg-bs-soft/60 p-3 sm:p-4">
          <div className="flex flex-wrap items-end gap-3">
            {personas.length > 0 && (
              <label className="grid gap-1 text-xs font-medium text-bs-ink-2">
                {labels.avatarPersona}
                <Select
                  value={filter.persona ?? ''}
                  onChange={(e) => filterBy({ persona: pick(e.target.value) as FaceFilter['persona'] })}
                  className="h-9 w-44"
                >
                  <option value="">{labels.avatarAll}</option>
                  {personas.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                  <option value="mosaic">{labels.avatarMosaic}</option>
                </Select>
              </label>
            )}
            <label className="grid gap-1 text-xs font-medium text-bs-ink-2">
              {labels.avatarGender}
              <Select value={filter.gender ?? ''} onChange={(e) => filterBy({ gender: pick(e.target.value) as FaceGender | undefined })} className="h-9 w-32">
                <option value="">{labels.avatarAll}</option>
                <option value="female">{labels.avatarFemale}</option>
                <option value="male">{labels.avatarMale}</option>
              </Select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-bs-ink-2">
              {labels.avatarAge}
              <Select value={filter.age ?? ''} onChange={(e) => filterBy({ age: pick(e.target.value) as FaceAge | undefined })} className="h-9 w-32">
                <option value="">{labels.avatarAll}</option>
                <option value="young">{labels.avatarYoung}</option>
                <option value="adult">{labels.avatarAdult}</option>
                <option value="senior">{labels.avatarSenior}</option>
              </Select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-bs-ink-2">
              {labels.avatarSkin}
              <Select value={filter.skin ?? ''} onChange={(e) => filterBy({ skin: pick(e.target.value) as FaceSkin | undefined })} className="h-9 w-32">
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
            {visible.map((f) => {
              const on = f.id === selected;
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(f.id)}
                    aria-pressed={on}
                    aria-label={format(labels.avatarPick, { n: f.id })}
                    title={`#${f.id}`}
                    className={cn(
                      'block w-full rounded-full p-0.5 ring-2 transition-shadow focus-visible:ring-bs-violet focus-visible:outline-none',
                      on ? 'ring-bs-violet' : 'ring-transparent hover:ring-bs-line',
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={faceUrl(f.id)}
                      srcSet={faceSrcSet(f.id)}
                      sizes="96px"
                      alt=""
                      width={80}
                      height={80}
                      loading="lazy"
                      decoding="async"
                      className="aspect-square w-full rounded-full bg-white object-cover"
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
