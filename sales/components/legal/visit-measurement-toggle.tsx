'use client';

import { useEffect, useState } from 'react';
import { browserAsksNotToTrack, MEASUREMENT_EVENT, measurementOff, setMeasurement } from '@/lib/analytics/measurement';
import { Switch } from './switch';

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
        <Switch
          on={on === true}
          disabled={on === null}
          labelledBy="visit-measurement-label"
          describedBy="visit-measurement-state"
          onToggle={() => setMeasurement(!on)}
        />
      </div>
      {dnt && (
        <p className="mt-4 border-t border-bs-line pt-4 text-[14px] leading-relaxed text-bs-ink-2">
          Your browser sends a Global Privacy Control or Do Not Track signal: we do not measure your visits, and nothing is stored in your browser for it, except, if you agreed to it, the visits linked to your account.
        </p>
      )}
    </div>
  );
}
