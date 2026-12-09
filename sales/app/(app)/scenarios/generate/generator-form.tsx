'use client';

import { useActionState, useEffect, useState } from 'react';
import { Check, Loader2, PhoneIncoming, PhoneOutgoing, Shuffle, Sparkles } from 'lucide-react';
import { generateScenarioAction } from '@/app/actions/generate';
import { Field, FormAlert } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { initialFormState } from '@/lib/forms';
import { cn } from '@/lib/utils';

type Option = { value: string; label: string };

export type GeneratorLabels = {
  random: string;
  directionLabel: string;
  directionHints: { random: string; outbound: string; inbound: string };
  levelLabel: string;
  familyLabel: string;
  languageLabel: string;
  steerTitle: string;
  steerHint: string;
  offer: string;
  offerPlaceholder: string;
  customer: string;
  customerPlaceholder: string;
  situation: string;
  situationPlaceholder: string;
  submit: string;
  generating: string;
  generatingHint: string;
  steps: string[];
};

const PILL =
  'flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13.5px] transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40';
const PILL_ON = 'border-bs-violet bg-[#f6f2ff] font-semibold text-bs-violet';
const PILL_OFF = 'border-bs-line bg-white font-medium text-bs-ink-2 hover:text-bs-ink';

// Étapes affichées pendant l'écriture : la suivante s'allume toutes les 6 secondes, la dernière reste allumée.
function useStep(active: boolean, count: number) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!active) return;
    setStep(0);
    const id = window.setInterval(() => setStep((s) => Math.min(count - 1, s + 1)), 6000);
    return () => window.clearInterval(id);
  }, [active, count]);
  return step;
}

export function GeneratorForm({
  labels,
  directions,
  levels,
  languages,
  families,
  initial,
  profile,
}: {
  labels: GeneratorLabels;
  directions: Option[];
  levels: Option[];
  languages: Option[];
  // Types d'appel possibles dans chaque sens (pas d'appel à froid quand le client appelle).
  families: { outbound: Option[]; inbound: Option[]; all: Option[] };
  initial: { language: string; direction: string; difficulty: string; family: string; offer: string; customer: string; situation: string };
  profile: { offer: string; customer: string };
}) {
  const [state, action, pending] = useActionState(generateScenarioAction, initialFormState);
  const echoed = (key: keyof typeof initial) => {
    const v = state.values?.[key];
    return typeof v === 'string' ? v : initial[key];
  };
  const [direction, setDirection] = useState(echoed('direction'));
  const [difficulty, setDifficulty] = useState(echoed('difficulty'));
  const [family, setFamily] = useState(echoed('family'));
  const [language, setLanguage] = useState(echoed('language'));
  const shown = direction === 'inbound' ? families.inbound : direction === 'outbound' ? families.outbound : families.all;
  const step = useStep(pending, labels.steps.length);
  const errors = state.fieldErrors ?? {};

  function chooseDirection(value: string) {
    setDirection(value);
    // Un objectif qui n'existe pas dans ce sens (appel à froid entrant) repasse au hasard.
    const next = value === 'inbound' ? families.inbound : value === 'outbound' ? families.outbound : families.all;
    if (family !== 'random' && !next.some((f) => f.value === family)) setFamily('random');
  }

  const directionCards = [
    { value: 'random', label: labels.random, hint: labels.directionHints.random, Icon: Shuffle },
    ...directions.map((d) => ({
      value: d.value,
      label: d.label,
      hint: d.value === 'inbound' ? labels.directionHints.inbound : labels.directionHints.outbound,
      Icon: d.value === 'inbound' ? PhoneIncoming : PhoneOutgoing,
    })),
  ];

  return (
    <form action={action} className="bs-card bs-enter grid min-w-0 gap-7 p-5 sm:p-7" noValidate>
      <FormAlert message={state.error} />

      <fieldset className="grid gap-3">
        <legend className="mb-3 text-[15px] font-semibold text-bs-ink">{labels.directionLabel}</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {directionCards.map(({ value, label, hint, Icon }) => {
            const on = direction === value;
            return (
              <label
                key={value}
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-2xl border bg-white p-3.5 transition-[border-color,background-color,box-shadow] has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40 sm:flex-col sm:items-start sm:gap-2 sm:p-4',
                  on ? 'border-bs-violet bg-[#f6f2ff] shadow-[0_10px_24px_-16px_rgb(113_56_232/0.6)]' : 'border-bs-line hover:border-[#d9d3f5] hover:bg-bs-soft',
                )}
              >
                <input type="radio" name="direction" value={value} className="sr-only" checked={on} onChange={() => chooseDirection(value)} />
                <span
                  className={cn('grid size-9 shrink-0 place-items-center rounded-xl', on ? 'bg-[linear-gradient(135deg,#3457f5,#7138e8)] text-white' : 'bg-[#eef1ff] text-bs-blue')}
                  aria-hidden="true"
                >
                  <Icon className="size-[18px]" />
                </span>
                <span className="grid min-w-0 gap-0.5 sm:gap-2">
                  <span className={cn('block text-[14.5px] font-semibold', on ? 'text-bs-violet' : 'text-bs-ink')}>{label}</span>
                  <span className="block text-[13px] leading-snug text-bs-ink-2">{hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-[15px] font-semibold text-bs-ink">{labels.levelLabel}</legend>
        <div className="flex flex-wrap gap-2">
          {[{ value: 'random', label: labels.random }, ...levels].map((l) => (
            <label key={l.value} className={cn(PILL, difficulty === l.value ? PILL_ON : PILL_OFF)}>
              <input type="radio" name="difficulty" value={l.value} className="sr-only" checked={difficulty === l.value} onChange={() => setDifficulty(l.value)} />
              {l.value === 'random' ? <Shuffle className="size-3.5" aria-hidden="true" /> : difficulty === l.value && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
              {l.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-[15px] font-semibold text-bs-ink">{labels.familyLabel}</legend>
        <div className="flex flex-wrap gap-2">
          {[{ value: 'random', label: labels.random }, ...shown].map((f) => (
            <label key={f.value} className={cn(PILL, family === f.value ? PILL_ON : PILL_OFF)}>
              <input type="radio" name="family" value={f.value} className="sr-only" checked={family === f.value} onChange={() => setFamily(f.value)} />
              {f.value === 'random' ? <Shuffle className="size-3.5" aria-hidden="true" /> : family === f.value && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
              {f.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-[15px] font-semibold text-bs-ink">{labels.languageLabel}</legend>
        <div className="flex flex-wrap gap-2">
          {languages.map((l) => (
            <label key={l.value} className={cn(PILL, language === l.value ? PILL_ON : PILL_OFF)}>
              <input type="radio" name="language" value={l.value} className="sr-only" checked={language === l.value} onChange={() => setLanguage(l.value)} />
              {language === l.value && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
              {l.label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="grid gap-4 rounded-2xl bg-bs-soft p-5 ring-1 ring-bs-line">
        <legend className="float-left mb-1 w-full text-[15px] font-semibold text-bs-ink">{labels.steerTitle}</legend>
        <p className="-mt-2 text-[13px] text-bs-ink-2">{labels.steerHint}</p>
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Field id="offer" label={labels.offer} error={errors.offer}>
            {(p) => <Input {...p} name="offer" defaultValue={echoed('offer')} maxLength={200} placeholder={profile.offer || labels.offerPlaceholder} />}
          </Field>
          <Field id="customer" label={labels.customer} error={errors.customer}>
            {(p) => <Input {...p} name="customer" defaultValue={echoed('customer')} maxLength={200} placeholder={profile.customer || labels.customerPlaceholder} />}
          </Field>
        </div>
        <Field id="situation" label={labels.situation} error={errors.situation}>
          {(p) => <Textarea {...p} name="situation" defaultValue={echoed('situation')} maxLength={600} rows={3} placeholder={labels.situationPlaceholder} />}
        </Field>
      </fieldset>

      {pending ? (
        <div role="status" aria-live="polite" className="grid gap-4 rounded-2xl border border-[#e4dafc] bg-[#f6f2ff] p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,#3457f5,#7138e8)] text-white" aria-hidden="true">
              <Loader2 className="size-5 animate-spin motion-reduce:animate-none" />
            </span>
            <span>
              <span className="block text-[15px] font-semibold text-bs-ink">{labels.generating}</span>
              <span className="mt-0.5 block text-[13.5px] text-bs-ink-2">{labels.generatingHint}</span>
            </span>
          </div>
          <ol className="grid gap-2 sm:grid-cols-2">
            {labels.steps.map((label, i) => (
              <li
                key={label}
                className={cn(
                  'flex items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] font-semibold transition-colors',
                  i < step ? 'bg-white text-[#12855a]' : i === step ? 'bg-white text-bs-violet shadow-[0_6px_16px_-10px_rgb(113_56_232/0.6)]' : 'bg-white/50 text-bs-ink-2',
                )}
              >
                {i < step ? <Check className="size-3.5 shrink-0" strokeWidth={3} aria-hidden="true" /> : <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', i === step ? 'bg-bs-violet' : 'bg-[#c9c9d8]')} />}
                {label}
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <button type="submit" className="bs-btn bs-btn-primary bs-btn-lg w-full sm:w-auto sm:justify-self-start">
          <Sparkles className="size-[18px]" aria-hidden="true" /> {labels.submit}
        </button>
      )}
    </form>
  );
}
