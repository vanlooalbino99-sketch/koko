import { LOCALES, isOneOf, type Locale } from '../domain.ts';
import { en } from './en.ts';
import { fr, type Dictionary } from './fr.ts';

export type { Dictionary };
export const LOCALE_COOKIE = 'bs_locale';

const DICTIONARIES: Record<Locale, Dictionary> = { fr, en };

export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale];
}

export { format, timeAgo } from './format.ts';

// Pays où le site s'affiche en français : France et outre-mer, Monaco, Afrique francophone, Maghreb, Haïti.
export const FRENCH_COUNTRIES: ReadonlySet<string> = new Set([
  'FR', 'MC', 'GP', 'MQ', 'GF', 'RE', 'YT', 'PM', 'BL', 'MF', 'NC', 'PF', 'WF',
  'SN', 'CI', 'ML', 'BF', 'NE', 'TG', 'BJ', 'GN', 'GA', 'CG', 'CD', 'CF', 'TD', 'DJ', 'KM', 'MG', 'BI',
  'MA', 'DZ', 'TN', 'MR', 'HT',
]);

// Pays bilingues : la langue du navigateur départage, le français par défaut.
export const BILINGUAL_COUNTRIES: ReadonlySet<string> = new Set(['BE', 'CH', 'LU', 'CA', 'CM', 'RW', 'MU', 'SC', 'VU', 'LB']);

function browserLocale(acceptLanguage?: string | null): Locale | null {
  const accepted = (acceptLanguage ?? '')
    .split(',')
    .map((part) => part.split(';')[0].trim().slice(0, 2).toLowerCase());
  return accepted.find((lang): lang is Locale => isOneOf(LOCALES, lang)) ?? null;
}

// Langue d'après le pays du visiteur (code ISO à deux lettres), ou null si le pays est inconnu.
export function localeForCountry(country: string | null | undefined, acceptLanguage?: string | null): Locale | null {
  const cc = country?.toUpperCase();
  if (!cc || !/^[A-Z]{2}$/.test(cc)) return null;
  if (FRENCH_COUNTRIES.has(cc)) return 'fr';
  if (BILINGUAL_COUNTRIES.has(cc)) return browserLocale(acceptLanguage) ?? 'fr';
  return 'en';
}

// Langue du site quand le visiteur n'a rien choisi : l'anglais, pour le marché américain (demande d'albino du
// 2026-12-17). Mettre LOCALE_BY_COUNTRY=1 sur le serveur pour revenir au choix selon le pays (français dans les pays
// francophones).
export const DEFAULT_LOCALE: Locale = 'en';

export function localeByCountryEnabled(): boolean {
  return process.env.LOCALE_BY_COUNTRY === '1';
}

// Choix de la langue : préférence du compte, sinon choix manuel (cookie), sinon (si LOCALE_BY_COUNTRY=1) pays du
// visiteur puis langue du navigateur, sinon anglais.
export function resolveLocale(options: {
  user?: string | null;
  cookie?: string | null;
  country?: string | null;
  acceptLanguage?: string | null;
  byCountry?: boolean;
}): Locale {
  if (isOneOf(LOCALES, options.user)) return options.user;
  if (isOneOf(LOCALES, options.cookie)) return options.cookie;
  if (!(options.byCountry ?? localeByCountryEnabled())) return DEFAULT_LOCALE;
  return localeForCountry(options.country, options.acceptLanguage) ?? browserLocale(options.acceptLanguage) ?? DEFAULT_LOCALE;
}

export function formatDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}
