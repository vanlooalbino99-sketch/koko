'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, HeartHandshake, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Dictionary } from '@/lib/i18n';

type Labels = Dictionary['visitConsent'];
type State = 'ask' | 'saving' | 'accepted' | 'refused' | 'closed';

// Question posée une fois en haut de l'espace d'entraînement, tant que le client n'a pas répondu : ses visites
// peuvent-elles être reliées à son compte (vues par l'équipe dans le CRM) ? Deux boutons de même poids, et la réponse
// se change ensuite dans la politique de cookies. Envoi par fetch, pas par une action serveur (voir
// app/api/locale/route.ts) : rien d'autre à redessiner, la collecte lit l'accord à chaque signal.
export function VisitConsentPrompt({ labels }: { labels: Labels }) {
  const [state, setState] = useState<State>('ask');
  const [error, setError] = useState(false);
  const done = useRef<HTMLDivElement>(null);

  // La réponse remplace les boutons : le focus passe au message, pour ne pas se perdre en haut de la page.
  useEffect(() => {
    if (state === 'accepted' || state === 'refused') done.current?.focus();
  }, [state]);

  async function answer(accept: boolean) {
    setState('saving');
    setError(false);
    try {
      const res = await fetch('/api/visit-consent', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ accept }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setState(accept ? 'accepted' : 'refused');
    } catch {
      setError(true);
      setState('ask');
    }
  }

  let content: React.ReactNode = null;
  if (state === 'accepted' || state === 'refused') {
    content = (
      <div
        ref={done}
        tabIndex={-1}
        className="flex items-center gap-3 rounded-2xl border border-bs-line bg-white py-2.5 pr-2.5 pl-3 shadow-[var(--bs-shadow-sm)] outline-none"
      >
        <span className="bs-chip shrink-0" data-tone="green">
          <Check className="size-4" aria-hidden="true" />
        </span>
        <p className="min-w-0 flex-1 text-[14.5px] leading-snug font-medium text-bs-ink">{state === 'accepted' ? labels.accepted : labels.refused}</p>
        <button
          type="button"
          onClick={() => setState('closed')}
          aria-label={labels.close}
          className="grid size-9 shrink-0 place-items-center rounded-xl text-bs-ink-2 transition-colors hover:bg-bs-soft hover:text-bs-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bs-blue"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    );
  } else if (state !== 'closed') {
    const saving = state === 'saving';
    content = (
      <section
        aria-labelledby="visit-consent-title"
        className="bs-enter rounded-2xl bg-[linear-gradient(150deg,#eef1ff,#f6eeff_60%,#fdf0f8)] p-5 ring-1 ring-[#e7e3fb] sm:p-6"
      >
        <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between xl:gap-10">
          <div className="flex min-w-0 gap-4">
            {/* Sur téléphone, la pastille passe à côté du titre : le texte prend toute la largeur. */}
            <span className="bs-chip shrink-0 max-sm:hidden" data-tone="violet">
              <HeartHandshake className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="visit-consent-title" className="flex items-center gap-3 text-[16.5px] leading-snug font-semibold text-bs-ink">
                <span className="bs-chip shrink-0 sm:hidden" data-tone="violet">
                  <HeartHandshake className="size-4" aria-hidden="true" />
                </span>
                {labels.title}
              </h2>
              <p className="mt-1.5 max-w-[80ch] text-[14.5px] leading-relaxed text-bs-ink-2 max-sm:mt-3">{labels.body}</p>
              <p className="mt-2 text-[13.5px] leading-relaxed text-bs-ink-2">
                {labels.notePrefix}{' '}
                <Link href="/legal/cookies#measurement" className="font-semibold text-bs-blue underline-offset-2 hover:underline">
                  {labels.noteLink}
                </Link>
                .{' '}
                <Link href="/legal/privacy#visits" className="font-semibold whitespace-nowrap text-bs-blue underline-offset-2 hover:underline">
                  {labels.more}
                </Link>
              </p>
              {error && <p className="mt-2 text-[13.5px] font-semibold text-destructive">{labels.error}</p>}
            </div>
          </div>
          {/* Refuser et accepter : même taille, même style, aucun n'est mis en avant. */}
          <div className="flex shrink-0 gap-3 pl-14 max-sm:pl-0 max-sm:[&>*]:flex-1 xl:pl-0">
            <Button variant="outline" className="min-w-[120px]" disabled={saving} onClick={() => answer(false)}>
              {labels.refuse}
            </Button>
            <Button variant="outline" className="min-w-[120px]" disabled={saving} onClick={() => answer(true)}>
              {labels.accept}
            </Button>
          </div>
        </div>
      </section>
    );
  }

  // Zone annoncée par les lecteurs d'écran : la réponse enregistrée (ou l'erreur) y est lue.
  return (
    <div aria-live="polite" className="mb-6 empty:hidden">
      {content}
    </div>
  );
}
