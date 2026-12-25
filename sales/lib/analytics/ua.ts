// Lecture de l'agent utilisateur et de la provenance d'une visite. Rien n'est envoyé à un service extérieur.

export type Device = 'desktop' | 'mobile' | 'tablet';

const BOT = /bot\b|bot\/|crawl|spider|slurp|mediapartners|facebookexternalhit|embedly|quora link|whatsapp\/|telegrambot|preview|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|curl\/|wget\/|python|axios|node-fetch|undici|go-http|java\/|okhttp|httpclient|scrapy|headless|phantomjs|puppeteer|playwright/i;

export function isBot(ua: string): boolean {
  return !ua || BOT.test(ua);
}

export function parseUserAgent(ua: string): { device: Device; browser: string | null; os: string | null } {
  const device: Device = /iPad|Tablet|PlayBook|Silk|Kindle|Android(?!.*Mobile)/i.test(ua) ? 'tablet' : /Mobi|iPhone|iPod|Android|Windows Phone/i.test(ua) ? 'mobile' : 'desktop';
  const browser = /Edg(e|A|iOS)?\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /SamsungBrowser/.test(ua)
        ? 'Samsung Internet'
        : /Firefox\/|FxiOS/.test(ua)
          ? 'Firefox'
          : /CriOS|Chrome\//.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : null;
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /iPhone|iPad|iPod/.test(ua)
      ? 'iOS'
      : /Android/.test(ua)
        ? 'Android'
        : /CrOS/.test(ua)
          ? 'ChromeOS'
          : /Mac OS X|Macintosh/.test(ua)
            ? 'macOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : null;
  return { device, browser, os };
}

const KNOWN: [RegExp, string][] = [
  [/(^|\.)google\./, 'Google'],
  [/(^|\.)bing\.com$/, 'Bing'],
  [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo'],
  [/(^|\.)yahoo\./, 'Yahoo'],
  [/(^|\.)ecosia\.org$/, 'Ecosia'],
  [/(^|\.)qwant\.com$/, 'Qwant'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'Facebook'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'LinkedIn'],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'X (Twitter)'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'WhatsApp'],
  [/(^|\.)pinterest\./, 'Pinterest'],
  [/(^|\.)reddit\.com$/, 'Reddit'],
  [/(^|\.)(chatgpt\.com|openai\.com)$/, 'ChatGPT'],
  [/(^|\.)perplexity\.ai$/, 'Perplexity'],
  [/(^|\.)claude\.ai$/, 'Claude'],
  [/(^|\.)gemini\.google\.com$/, 'Gemini'],
  [/(^|\.)(mail\.google\.com|outlook\.(live|office)\.com)$/, 'E-mail'],
];

export const DIRECT = 'Accès direct';

// Provenance lisible : la campagne (utm_source) si elle est indiquée, sinon le site d'où vient le visiteur.
// null : navigation interne (le visiteur vient d'une autre page du site).
export function sourceOf(referrer: string | null | undefined, utmSource: string | null | undefined, ownHost: string | null): string | null {
  const utm = (utmSource ?? '').trim().slice(0, 60);
  if (utm) return utm.charAt(0).toUpperCase() + utm.slice(1);
  if (!referrer) return DIRECT;
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase().replace(/^www\.|^m\.|^l\./, '');
  } catch {
    return DIRECT;
  }
  if (!host) return DIRECT;
  if (ownHost && host === ownHost.toLowerCase().replace(/^www\./, '')) return null;
  for (const [re, name] of KNOWN) if (re.test(host)) return name;
  return host.slice(0, 80);
}

// Chemin enregistré : jamais la requête (?…), et les jetons secrets d'une adresse (invitation, réinitialisation)
// remplacés. Les identifiants de fiches deviennent « :id ».
export function cleanPath(path: string): string {
  let p = String(path || '/').split(/[?#]/)[0] || '/';
  if (!p.startsWith('/')) p = '/' + p;
  p = p
    .split('/')
    .map((seg) => {
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg)) return ':id';
      if (seg.length >= 20 && /^[A-Za-z0-9_-]+$/.test(seg) && /\d/.test(seg)) return ':jeton';
      return seg;
    })
    .join('/');
  return p.slice(0, 200) || '/';
}

export function cleanTitle(title: string | null | undefined, appName: string): string | null {
  let t = (title ?? '').replace(/\s+/g, ' ').trim();
  for (const sep of [' · ', ' | ', ' — ', ' - ']) if (t.endsWith(sep + appName)) t = t.slice(0, -(sep + appName).length);
  return t ? t.slice(0, 120) : null;
}
