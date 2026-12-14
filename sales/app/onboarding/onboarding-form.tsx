'use client';

import { useActionState, useLayoutEffect, useState } from 'react';
import { Check, Loader2, PhoneIncoming, PhoneOutgoing, Repeat, Sparkles } from 'lucide-react';
import { saveOnboardingAction } from '@/app/actions/onboarding';
import { Button } from '@/components/ui/button';
import { Field, FormAlert } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { initialFormState } from '@/lib/forms';
import { cn } from '@/lib/utils';

type Option = { value: string; label: string; hint?: string };

const MAX_GOALS = 5;

export function OnboardingForm({
  initial,
  personas,
  directions,
  experiences,
  skills,
  labels,
  canRenameOrganization,
}: {
  initial: {
    persona?: string;
    experience?: string;
    goals: string[];
    offerName: string;
    offerDescription: string;
    idealCustomer: string;
    averageDeal: string;
    organizationName: string;
    about: string;
    callDirection?: string;
  };
  personas: Option[];
  directions: Option[];
  experiences: Option[];
  skills: Option[];
  labels: Record<
    | 'personaQuestion'
    | 'experienceQuestion'
    | 'goalsQuestion'
    | 'goalsError'
    | 'offerTitle'
    | 'offerHint'
    | 'offerName'
    | 'offerDescription'
    | 'idealCustomer'
    | 'averageDeal'
    | 'organizationName'
    | 'directionQuestion'
    | 'aboutTitle'
    | 'aboutHint'
    | 'about'
    | 'aboutPlaceholder'
    | 'generating'
    | 'generatingHint'
    | 'submit'
    | 'optional',
    string
  >;
  canRenameOrganization: boolean;
}) {
  const [state, action, pending] = useActionState(saveOnboardingAction, initialFormState);
  // L'action serveur mène ensuite au tableau de bord, mais Next y garde la position de défilement du formulaire
  // (le bas de la page) : la personne arrivait au milieu de son tableau de bord, sans voir son accueil, ses
  // scénarios « Créés pour vous » ni la question d'accord des visites. On remonte quand le formulaire quitte l'écran,
  // avant que le tableau de bord ne s'affiche.
  useLayoutEffect(() => () => window.scrollTo(0, 0), []);
  const [persona, setPersona] = useState(initial.persona ?? '');
  const [goals, setGoals] = useState<string[]>(initial.goals);
  const [direction, setDirection] = useState(initial.callDirection ?? 'outbound');
  const errors = state.fieldErrors ?? {};
  const v = (key: keyof typeof initial) => {
    const echoed = state.values?.[key];
    return typeof echoed === 'string' ? echoed : (initial[key] as string);
  };

  return (
    <form action={action} className="bs-card bs-enter mt-8 grid gap-8 p-5 shadow-[0_30px_70px_-40px_rgb(52_87_245/0.3)] sm:p-8" style={{ ['--d' as string]: '80ms' }} noValidate>
      <FormAlert message={state.error} />
      <fieldset className="grid gap-3">
        <legend className="mb-3 text-[15px] font-semibold text-bs-ink">{labels.personaQuestion}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {personas.map((p) => (
            <label
              key={p.value}
              className={cn(
                'flex cursor-pointer gap-3 rounded-2xl border bg-white p-4 transition-[border-color,background-color,box-shadow] has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40',
                persona === p.value
                  ? 'border-bs-violet bg-[#f6f2ff] shadow-[0_10px_24px_-16px_rgb(113_56_232/0.6)]'
                  : 'border-bs-line hover:border-[#d9d3f5] hover:bg-bs-soft',
              )}
            >
              <input
                type="radio"
                name="persona"
                value={p.value}
                required
                className="sr-only"
                checked={persona === p.value}
                onChange={() => setPersona(p.value)}
              />
              <span>
                <span className={cn('block text-[14.5px] font-semibold', persona === p.value ? 'text-bs-violet' : 'text-bs-ink')}>{p.label}</span>
                <span className="mt-0.5 block text-[13px] text-bs-ink-2">{p.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {errors.persona && <p className="text-xs text-destructive">{errors.persona}</p>}
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-3 text-[15px] font-semibold text-bs-ink">{labels.directionQuestion}</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {directions.map((d) => {
            const Icon = d.value === 'inbound' ? PhoneIncoming : d.value === 'both' ? Repeat : PhoneOutgoing;
            const on = direction === d.value;
            return (
              <label
                key={d.value}
                className={cn(
                  'flex cursor-pointer flex-col gap-2 rounded-2xl border bg-white p-4 transition-[border-color,background-color,box-shadow] has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40',
                  on ? 'border-bs-violet bg-[#f6f2ff] shadow-[0_10px_24px_-16px_rgb(113_56_232/0.6)]' : 'border-bs-line hover:border-[#d9d3f5] hover:bg-bs-soft',
                )}
              >
                <input type="radio" name="callDirection" value={d.value} className="sr-only" checked={on} onChange={() => setDirection(d.value)} />
                <span
                  className={cn(
                    'grid size-9 place-items-center rounded-xl',
                    on ? 'bg-[linear-gradient(135deg,#3457f5,#7138e8)] text-white' : 'bg-[#eef1ff] text-bs-blue',
                  )}
                  aria-hidden="true"
                >
                  <Icon className="size-[18px]" />
                </span>
                <span className={cn('block text-[14.5px] font-semibold', on ? 'text-bs-violet' : 'text-bs-ink')}>{d.label}</span>
                <span className="block text-[13px] leading-snug text-bs-ink-2">{d.hint}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-[15px] font-semibold text-bs-ink">{labels.aboutTitle}</legend>
        <p className="text-[13px] text-bs-ink-2">{labels.aboutHint}</p>
        <Field id="about" label={labels.about}>
          {(p) => <Textarea {...p} name="about" defaultValue={v('about')} maxLength={1000} rows={4} placeholder={labels.aboutPlaceholder} />}
        </Field>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-[15px] font-semibold text-bs-ink">{labels.experienceQuestion}</legend>
        <div className="flex flex-wrap gap-2">
          {experiences.map((e) => (
            <label
              key={e.value}
              className="cursor-pointer rounded-full border border-bs-line bg-white px-4 py-2 text-[14px] font-medium text-bs-ink-2 transition-colors hover:text-bs-ink has-[:checked]:border-bs-violet has-[:checked]:bg-[#f6f2ff] has-[:checked]:font-semibold has-[:checked]:text-bs-violet has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40"
            >
              <input type="radio" name="experience" value={e.value} defaultChecked={initial.experience === e.value} required className="sr-only" />
              {e.label}
            </label>
          ))}
        </div>
        {errors.experience && <p className="mt-2 text-xs text-destructive">{errors.experience}</p>}
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-[15px] font-semibold text-bs-ink">
          {labels.goalsQuestion} <span className="font-medium text-bs-ink-2">· {goals.length}/{MAX_GOALS}</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {skills.map((s) => {
            const checked = goals.includes(s.value);
            const disabled = !checked && goals.length >= MAX_GOALS;
            return (
              <label
                key={s.value}
                className={cn(
                  'flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13.5px] transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/40',
                  checked ? 'border-bs-violet bg-[#f6f2ff] font-semibold text-bs-violet' : 'border-bs-line bg-white font-medium text-bs-ink-2 hover:text-bs-ink',
                  disabled && 'cursor-not-allowed opacity-50',
                )}
              >
                <input
                  type="checkbox"
                  name="goals"
                  value={s.value}
                  checked={checked}
                  disabled={disabled}
                  className="sr-only"
                  onChange={() => setGoals((g) => (checked ? g.filter((x) => x !== s.value) : [...g, s.value]))}
                />
                {checked && <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />}
                {s.label}
              </label>
            );
          })}
        </div>
        {errors.goals && <p className="mt-2 text-xs text-destructive">{labels.goalsError}</p>}
      </fieldset>

      <fieldset className="grid gap-4 rounded-2xl bg-bs-soft p-5 ring-1 ring-bs-line">
        <legend className="float-left mb-1 w-full text-[15px] font-semibold text-bs-ink">{labels.offerTitle}</legend>
        <p className="-mt-2 text-[13px] text-bs-ink-2">{labels.offerHint}</p>
        {(persona === 'team' || persona === 'agency') && canRenameOrganization && (
          <Field id="organizationName" label={labels.organizationName}>
            {(p) => <Input {...p} name="organizationName" defaultValue={v('organizationName')} maxLength={80} />}
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="offerName" label={labels.offerName}>
            {(p) => <Input {...p} name="offerName" defaultValue={v('offerName')} maxLength={120} />}
          </Field>
          <Field id="averageDeal" label={labels.averageDeal}>
            {(p) => <Input {...p} name="averageDeal" defaultValue={v('averageDeal')} maxLength={80} />}
          </Field>
        </div>
        <Field id="offerDescription" label={labels.offerDescription}>
          {(p) => <Textarea {...p} name="offerDescription" defaultValue={v('offerDescription')} maxLength={600} rows={2} />}
        </Field>
        <Field id="idealCustomer" label={labels.idealCustomer}>
          {(p) => <Input {...p} name="idealCustomer" defaultValue={v('idealCustomer')} maxLength={300} />}
        </Field>
      </fieldset>

      {pending ? (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-[#e4dafc] bg-[#f6f2ff] p-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,#3457f5,#7138e8)] text-white" aria-hidden="true">
            <Loader2 className="size-[18px] animate-spin motion-reduce:animate-none" />
          </span>
          <span>
            <span className="block text-[14.5px] font-semibold text-bs-ink">{labels.generating}</span>
            <span className="mt-0.5 block text-[13px] text-bs-ink-2">{labels.generatingHint}</span>
          </span>
        </div>
      ) : (
        <Button type="submit" size="lg" className="justify-self-start">
          <Sparkles /> {labels.submit}
        </Button>
      )}
    </form>
  );
}
