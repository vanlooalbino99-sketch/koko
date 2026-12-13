'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

// Traceur des visites (mesure d'audience maison, sans service extérieur ni cookie) : envoie à /api/t la page
// affichée, puis un signal de présence toutes les 25 secondes tant que l'onglet est visible. L'identifiant du
// navigateur est un nombre aléatoire gardé 13 mois dans le stockage local ; la visite, dans le stockage de session.
// Les navigateurs qui demandent à ne pas être suivis (Global Privacy Control, Do Not Track) ne sont pas comptés
// tant qu'ils ne sont pas connectés à un compte (voir lib/analytics/collect.ts).

const VISITOR_KEY = 'bs_vid';
const SESSION_KEY = 'bs_sid';
const VISITOR_DAYS = 395;
const SESSION_GAP_MS = 30 * 60_000;
const PING_MS = 25_000;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function randomId(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b & 63]).join('');
}

let memoryVisitor: string | null = null;
let memorySession: { id: string; last: number } | null = null;

function visitorId(): string {
  try {
    const [id, born] = (localStorage.getItem(VISITOR_KEY) ?? '').split('.');
    if (id && /^[A-Za-z0-9_-]{16,40}$/.test(id) && Date.now() - Number(born) < VISITOR_DAYS * 86_400_000) return id;
    const fresh = randomId(22);
    localStorage.setItem(VISITOR_KEY, `${fresh}.${Date.now()}`);
    return fresh;
  } catch {
    return (memoryVisitor ??= randomId(22));
  }
}

function sessionId(): string {
  const now = Date.now();
  let s: { id: string; last: number } | null = null;
  try {
    s = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null');
  } catch {
    s = memorySession;
  }
  if (!s || typeof s.id !== 'string' || !/^[A-Za-z0-9_-]{8,40}$/.test(s.id) || now - Number(s.last) > SESSION_GAP_MS) s = { id: randomId(16), last: now };
  s.last = now;
  memorySession = s;
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
  } catch {}
  return s.id;
}

function optOut(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.globalPrivacyControl === true || navigator.doNotTrack === '1';
}

type Event = 'view' | 'ping' | 'leave';

function send(e: Event, extra: Record<string, unknown> = {}) {
  const body = JSON.stringify({ e, v: visitorId(), s: sessionId(), p: location.pathname, g: optOut() || undefined, ...extra });
  const blob = new Blob([body], { type: 'text/plain' });
  if (e === 'leave' && navigator.sendBeacon?.('/api/t', blob)) return;
  fetch('/api/t', { method: 'POST', body: blob, keepalive: true, credentials: 'same-origin' }).catch(() => {});
}

export function VisitTracker() {
  const pathname = usePathname();
  const first = useRef(true);

  // Une page vue à chaque navigation. Le titre est lu un instant plus tard (il change après le rendu).
  useEffect(() => {
    const isFirst = first.current;
    first.current = false;
    const timer = window.setTimeout(() => {
      const extra: Record<string, unknown> = { t: document.title, l: navigator.language };
      if (isFirst) {
        const q = new URLSearchParams(location.search);
        if (document.referrer) extra.r = document.referrer;
        if (q.get('utm_source')) extra.us = q.get('utm_source');
        if (q.get('utm_campaign')) extra.uc = q.get('utm_campaign');
      }
      send('view', extra);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  // Présence : signal régulier tant que l'onglet est visible ; départ quand il est caché ou fermé.
  useEffect(() => {
    const ping = window.setInterval(() => {
      if (document.visibilityState === 'visible') send('ping');
    }, PING_MS);
    const onVisibility = () => send(document.visibilityState === 'visible' ? 'ping' : 'leave');
    const onHide = () => send('leave');
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onHide);
    return () => {
      window.clearInterval(ping);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onHide);
    };
  }, []);

  return null;
}
