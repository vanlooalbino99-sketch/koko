'use client';

import { useEffect, useState } from 'react';
import { browserAsksNotToTrack, MEASUREMENT_EVENT, measurementOff, setMeasurement } from '@/lib/analytics/measurement';
import { cn } from '@/lib/utils';

// Interrupteur de la politique de cookies : couper ou rallumer la mesure des visites pour ce navigateur. Texte anglais,
// comme le document qui l'entoure.
export function VisitMeasurementToggle() {
  const [on, setOn] = useState<boolean | null>(null);
  const [dnt, setDnt] = useState(false);

  useEffect(() => {
    const read = () => setOn(!measurementOff());
    read();
    setDnt(browserAsksNotToTrack());
    window.addEventListener(MEASUREMENT_EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      window.removeEventListener(MEASUREMENT_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, []);

  const state = on === null ? 'Checking this browser…' : on ? 'On: your visits are measured as described above.' : 'Off: your visits are not measured, whether you are signed in or not.';
  return (
    <div className="rounded-2xl border border-bs-line bg-white p-5 shadow-[var(--bs-shadow-sm)]">
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0">
          <p id="visit-measurement-label" className="text-[16px] font-semibold text-bs-ink">
            Visit measurement in this browser
          </p>
          <p id="visit-measurement-state" className="mt-1 text-[14.5px] leading-relaxed text-bs-ink-2" aria-live="polite">
            {state}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on === true}
          aria-labelledby="visit-measurement-label"
          aria-describedby="visit-measurement-state"
          disabled={on === null}
          onClick={() => setMeasurement(!on)}
          className={cn(
            'relative mt-0.5 inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bs-blue disabled:opacity-50',
            on ? 'border-bs-blue bg-bs-blue' : 'border-bs-line bg-bs-soft',
          )}
        >
          <span
            aria-hidden="true"
            className={cn('inline-block size-5 rounded-full bg-white shadow-sm ring-1 ring-black/5 transition-transform', on ? 'translate-x-6' : 'translate-x-1')}
          />
        </button>
      </div>
      {dnt && (
        <p className="mt-4 border-t border-bs-line pt-4 text-[14px] leading-relaxed text-bs-ink-2">
          Your browser sends a Global Privacy Control or Do Not Track signal: we do not measure your visits while you are not signed in, and nothing is stored in your browser for it.
        </p>
      )}
    </div>
  );
}
