'use client';

import { useActionState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { generateScenarioAction } from '@/app/actions/generate';
import { initialFormState } from '@/lib/forms';
import { cn } from '@/lib/utils';

// Bouton « Générer » en un clic : tout est tiré au sort (ou repris d'un scénario précédent pour « Générer un autre »).
// Pendant l'écriture (10 à 30 s), le bouton le dit et ne peut pas être cliqué deux fois.
export function GenerateButton({
  label,
  pendingLabel,
  fields,
  tone = 'primary',
  className,
}: {
  label: string;
  pendingLabel: string;
  // Choix repris (type d'appel, niveau, objectif, offre, client, situation) ; sinon tout au hasard.
  fields?: Record<string, string>;
  tone?: 'primary' | 'secondary';
  className?: string;
}) {
  const [state, action, pending] = useActionState(generateScenarioAction, initialFormState);
  return (
    <form action={action} className={cn('grid min-w-0 justify-items-start gap-2', className)}>
      {Object.entries(fields ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending || undefined}
        className={cn(
          'bs-btn max-w-full disabled:cursor-wait disabled:opacity-90 disabled:hover:transform-none',
          tone === 'primary' ? 'bs-btn-primary' : 'bs-btn-secondary',
        )}
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <Sparkles className="size-4" aria-hidden="true" />
        )}
        <span className="truncate">{pending ? pendingLabel : label}</span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {pending ? pendingLabel : ''}
      </span>
      {state.error && (
        <p role="alert" className="max-w-sm text-[13px] font-medium text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
