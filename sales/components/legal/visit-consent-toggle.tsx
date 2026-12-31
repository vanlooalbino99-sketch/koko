'use client';

import { useEffect, useState } from 'react';
import { MEASUREMENT_EVENT, measurementOff } from '@/lib/analytics/measurement';
import { Switch } from './switch';

type Status = { signedIn: boolean; consent: boolean | null };

// Second interrupteur de la politique de cookies, pour un compte connecté : donner ou retirer l'accord pour que ses
// visites soient reliées à son compte (la question posée une fois dans l'application). Rien hors connexion. Texte
// anglais, comme le document qui l'entoure.
export function VisitConsentToggle() {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [withdrawn, setWithdrawn] = useState(false);
  const [browserOff, setBrowserOff] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch('/api/visit-consent', { cache: 'no-store' })
      .then((res) => (res.ok ? (res.json() as Promise<Status>) : null))
      .then((data) => alive && data && setStatus(data))
      .catch(() => {});
    const read = () => setBrowserOff(measurementOff());
    read();
    window.addEventListener(MEASUREMENT_EVENT, read);
    window.addEventListener('storage', read);
    return () => {
      alive = false;
      window.removeEventListener(MEASUREMENT_EVENT, read);
      window.removeEventListener('storage', read);
    };
  }, []);

  if (!status?.signedIn) return null;
  const on = status.consent === true;

  async function toggle() {
    const accept = !on;
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch('/api/visit-consent', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ accept }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setStatus({ signedIn: true, consent: accept });
      setWithdrawn(!accept);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const state = on
    ? 'On: you agreed that our team sees your activity in the Service with your account, as described in our Privacy Policy.'
    : withdrawn
      ? 'Off: your visits are counted only in anonymous statistics, and the history linked to your account has been deleted.'
      : status.consent === null
        ? 'Not answered yet: until you agree, your visits are counted only in anonymous statistics.'
        : 'Off: your visits are counted only in anonymous statistics.';
  return (
    <div className="rounded-2xl border border-bs-line bg-white p-5 shadow-[var(--bs-shadow-sm)]">
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0">
          <p id="visit-consent-label" className="text-[16px] font-semibold text-bs-ink">
            Visits linked to your account
          </p>
          <p id="visit-consent-state" className="mt-1 text-[14.5px] leading-relaxed text-bs-ink-2" aria-live="polite">
            {failed ? 'Your choice could not be saved. Please try again in a moment.' : state}
          </p>
        </div>
        <Switch on={on} disabled={busy} labelledBy="visit-consent-label" describedBy="visit-consent-state" onToggle={toggle} />
      </div>
      {browserOff && on && (
        <p className="mt-4 border-t border-bs-line pt-4 text-[14px] leading-relaxed text-bs-ink-2">
          Visit measurement is off in this browser, so nothing is recorded from it, even with your consent.
        </p>
      )}
    </div>
  );
}
