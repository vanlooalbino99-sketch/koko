'use client';

import { useActionState, useRef, useState } from 'react';
import { Loader2, Pause, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, FormAlert } from '@/components/ui/field';
import { Input, Select, Textarea } from '@/components/ui/input';
import { VerreIcon, type VerreName } from '@/components/verre/icon';
import { initialFormState, type FormState } from '@/lib/forms';
import { AVATAR_CONTEXT_FIELDS, AvatarField, type AvatarContext } from './avatar-field';

type Option = { value: string; label: string };
type TraitOption = Option & { hint: string };
export type VoiceOption = { id: string; name: string; previewUrl: string | null; hint: string };
export type ScenarioFormValues = Record<string, string>;
export type ScenarioFormLabels = Record<string, string>;

export function ScenarioForm({
  action,
  id,
  initial,
  labels,
  options,
  skills,
  traits,
  personas = [],
  voices = [],
  face = null,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  id?: string;
  initial: ScenarioFormValues;
  labels: ScenarioFormLabels;
  options: Record<'family' | 'difficulty' | 'language' | 'channel' | 'personality' | 'decisionPower' | 'manners', Option[]>;
  skills: Option[];
  traits: TraitOption[];
  personas?: Option[];
  voices?: VoiceOption[];
  // Photo automatique du prospect enregistré (page de modification), avec sa clé.
  face?: { key: string; face: number } | null;
}) {
  const [state, formAction, pending] = useActionState(action, initialFormState);
  const errors = state.fieldErrors ?? {};
  const value = (name: string) => {
    const echoed = state.values?.[name];
    return typeof echoed === 'string' ? echoed : (initial[name] ?? '');
  };
  // Ce que la photo automatique du prospect suit pendant la saisie : son nom, sa société et la langue.
  const [avatarContext, setAvatarContext] = useState<AvatarContext>(() => {
    const ctx = { name: '', company: '', language: '' };
    for (const [field, key] of Object.entries(AVATAR_CONTEXT_FIELDS)) ctx[key] = value(field);
    return ctx;
  });
  const watch = (e: React.FormEvent<HTMLFormElement>) => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    const key = AVATAR_CONTEXT_FIELDS[el.name];
    if (key) setAvatarContext((ctx) => (ctx[key] === el.value ? ctx : { ...ctx, [key]: el.value }));
  };
  // Chaque champ texte du formulaire : même structure, nom « à plat » identique au chemin du schéma.
  const text = (name: string, label: string, opts: { area?: boolean; rows?: number; hint?: string; max?: number; required?: boolean } = {}) => (
    <Field id={name} label={label} hint={opts.hint} error={errors[name]}>
      {(p) =>
        opts.area ? (
          <Textarea {...p} name={name} rows={opts.rows ?? 3} defaultValue={value(name)} maxLength={opts.max} required={opts.required} />
        ) : (
          <Input {...p} name={name} defaultValue={value(name)} maxLength={opts.max} required={opts.required} />
        )
      }
    </Field>
  );
  const select = (name: keyof typeof options, label: string, field: string = name, hint?: string) => (
    <Field id={field} label={label} hint={hint} error={errors[field]}>
      {(p) => (
        <Select {...p} name={field} defaultValue={value(field)} required>
          {options[name].map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
  const section = (icon: VerreName, title: string, children: React.ReactNode) => (
    <fieldset className="bs-panel grid gap-4 rounded-[22px] p-5 sm:p-7">
      <legend className="float-left mb-1 flex w-full items-center gap-3 font-display text-[24px] leading-[1.1] font-bold tracking-[-0.03em] text-bs-ink">
        <VerreIcon name={icon} size={60} className="-my-1.5 -ml-2" />
        {title}
      </legend>
      {children}
    </fieldset>
  );

  return (
    <form action={formAction} onChange={watch} className="grid gap-6" noValidate>
      {id && <input type="hidden" name="$id" value={id} />}
      <FormAlert message={state.error} />
      {section(
        'clipboard-list',
        labels.sectionGeneral,
        <>
          {text('title', labels.title, { max: 120, required: true })}
          {text('summary', labels.summary, { max: 400, required: true })}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {select('family', labels.family)}
            {select('difficulty', labels.difficulty)}
            {select('language', labels.language)}
            {select('channel', labels.channel)}
            {text('industry', labels.industry, { max: 80, required: true })}
            <Field id="estimatedMinutes" label={labels.estimatedMinutes} error={errors.estimatedMinutes}>
              {(p) => <Input {...p} name="estimatedMinutes" type="number" min={2} max={30} defaultValue={value('estimatedMinutes')} required />}
            </Field>
          </div>
          {text('objective', labels.objective, { area: true, rows: 2, max: 600, required: true })}
          {text('context', labels.context, { area: true, rows: 2, max: 1500 })}
        </>,
      )}
      {section(
        'gem',
        labels.sectionOffer,
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {text('offer.name', labels.offerName, { max: 120, required: true })}
            {text('offer.price', labels.offerPrice, { max: 120 })}
          </div>
          {text('offer.description', labels.offerDescription, { area: true, rows: 2, max: 800 })}
        </>,
      )}
      {section(
        'user-round',
        labels.sectionProspect,
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {text('prospect.name', labels.prospectName, { max: 80, required: true })}
            {text('prospect.role', labels.prospectRole, { max: 120, required: true })}
            {text('prospect.company', labels.prospectCompany, { max: 120, required: true })}
            {text('prospect.companySize', labels.companySize, { max: 80 })}
            {select('personality', labels.personality, 'prospect.personality')}
            {select('decisionPower', labels.decisionPower, 'prospect.decisionPower')}
          </div>
          <AvatarField
            initial={value('prospect.faceId')}
            legacy={value('prospect.avatarId')}
            auto={face}
            context={avatarContext}
            labels={labels}
            personas={personas}
            error={errors['prospect.faceId']}
          />
          {select('manners', labels.manners, 'prospect.manners', labels.mannersHint)}
          <TraitsField traits={traits} checked={(t) => value(`trait.${t}`) === 'on'} error={errors['prospect.traits']} labels={labels} />
          {text('prospect.publicProfile', labels.publicProfile, { area: true, rows: 2, max: 800 })}
          <VoiceField voices={voices} initial={value('voiceId')} error={errors.voiceId} labels={labels} />
        </>,
      )}
      {section(
        'lightbulb',
        labels.sectionSituation,
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {text('need', labels.need, { area: true, rows: 3, max: 800, required: true })}
            {text('budget', labels.budget, { area: true, rows: 3, max: 300, required: true })}
            {text('objections', labels.objections, { area: true, rows: 4, required: true })}
            {text('constraints', labels.constraints, { area: true, rows: 4 })}
          </div>
          {text('hiddenFacts', labels.hiddenFacts, { area: true, rows: 4, hint: labels.hiddenFactsHint })}
        </>,
      )}
      {section(
        'target',
        labels.sectionEvaluation,
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {text('successCriteria', labels.successCriteria, { area: true, rows: 4, required: true })}
            {text('endConditions', labels.endConditions, { area: true, rows: 4 })}
          </div>
          <div>
            <p className="mb-3 text-sm font-medium">{labels.skillWeights}</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {skills.map((skill) => (
                <label key={skill.value} className="flex items-center justify-between gap-3 rounded-xl border border-bs-line bg-white px-3 py-2 text-sm">
                  {skill.label}
                  <Select name={`weight.${skill.value}`} defaultValue={value(`weight.${skill.value}`) || '0'} className="h-9 w-20">
                    {[0, 1, 2, 3, 4, 5].map((w) => (
                      <option key={w} value={w}>
                        {w}
                      </option>
                    ))}
                  </Select>
                </label>
              ))}
            </div>
            {errors.skillWeights && <p className="mt-2 text-xs text-destructive">{errors.skillWeights}</p>}
          </div>
        </>,
      )}
      <Button type="submit" size="lg" disabled={pending} className="justify-self-start">
        {pending && <Loader2 className="animate-spin" />} {id ? labels.update : labels.create}
      </Button>
    </form>
  );
}

// Comportements humains du prospect : cases à cocher, 3 au plus (au-delà, les autres cases se grisent).
function TraitsField({
  traits,
  checked,
  error,
  labels,
}: {
  traits: TraitOption[];
  checked: (value: string) => boolean;
  error?: string;
  labels: ScenarioFormLabels;
}) {
  const [picked, setPicked] = useState(() => new Set(traits.filter((t) => checked(t.value)).map((t) => t.value)));
  const full = picked.size >= 3;
  return (
    <fieldset className="grid gap-2" aria-describedby={`traits-hint${error ? ' traits-error' : ''}`}>
      <legend className="text-sm font-medium">{labels.traits}</legend>
      <p id="traits-hint" className="text-xs text-muted-foreground">
        {labels.traitsHint}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {traits.map((t) => {
          const on = picked.has(t.value);
          return (
            <label
              key={t.value}
              className={`flex items-start gap-3 rounded-xl border px-3 py-2 text-sm ${on ? 'border-bs-violet bg-[#f6f2ff]' : 'border-bs-line bg-white'} ${!on && full ? 'opacity-50' : ''}`}
            >
              <input
                type="checkbox"
                name={`trait.${t.value}`}
                checked={on}
                disabled={!on && full}
                onChange={(e) => {
                  const next = new Set(picked);
                  if (e.target.checked) next.add(t.value);
                  else next.delete(t.value);
                  setPicked(next);
                }}
                className="mt-0.5 size-4 shrink-0 accent-[var(--color-primary)]"
              />
              <span className="grid gap-0.5">
                <span className="font-medium">{t.label}</span>
                <span className="text-xs text-muted-foreground">{t.hint}</span>
              </span>
            </label>
          );
        })}
      </div>
      {error && (
        <p id="traits-error" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </fieldset>
  );
}

// Choix de la voix ElevenLabs du prospect, avec écoute de l'extrait fourni par ElevenLabs.
function VoiceField({ voices, initial, error, labels }: { voices: VoiceOption[]; initial: string; error?: string; labels: ScenarioFormLabels }) {
  const [selected, setSelected] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const preview = voices.find((v) => v.id === selected)?.previewUrl ?? null;
  const stop = () => {
    audio.current?.pause();
    setPlaying(false);
  };
  const listen = () => {
    if (playing) return stop();
    if (!preview) return;
    audio.current?.pause();
    const a = new Audio(preview);
    a.onended = () => setPlaying(false);
    audio.current = a;
    setPlaying(true);
    void a.play().catch(() => setPlaying(false));
  };
  return (
    <Field id="voiceId" label={labels.voice} hint={voices.length ? labels.voiceHint : labels.voiceListEmpty} error={error}>
      {(p) => (
        <div className="flex gap-2">
          <Select
            {...p}
            name="voiceId"
            value={selected}
            onChange={(e) => {
              stop();
              setSelected(e.target.value);
            }}
            className="flex-1"
          >
            <option value="">{labels.voiceDefault}</option>
            {voices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.hint ? `${v.name} · ${v.hint}` : v.name}
              </option>
            ))}
            {selected && !voices.some((v) => v.id === selected) && <option value={selected}>{selected}</option>}
          </Select>
          <Button type="button" variant="outline" onClick={listen} disabled={!preview} aria-pressed={playing}>
            {playing ? <Pause /> : <Play />} {labels.voiceListen}
          </Button>
        </div>
      )}
    </Field>
  );
}
