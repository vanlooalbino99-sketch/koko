import type { z } from 'zod';

// État renvoyé par une action serveur à son formulaire (useActionState).
export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string | string[]>;
  ok?: string;
};

export const initialFormState: FormState = {};

// Erreurs Zod → { "prospect.name": "message" }, au premier problème par champ.
export function fieldErrorsFrom(error: z.ZodError, message: (issue: z.core.$ZodIssue) => string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.');
    out[key] ??= message(issue);
  }
  return out;
}

// Valeurs saisies renvoyées au formulaire pour ne rien perdre après une erreur (jamais les mots de passe).
export function echo(formData: FormData, omit: string[] = []): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const key of new Set(formData.keys())) {
    if (omit.includes(key) || key.startsWith('$')) continue;
    const all = formData.getAll(key).filter((v): v is string => typeof v === 'string');
    out[key] = all.length > 1 ? all : (all[0] ?? '');
  }
  return out;
}

// Adresse de retour après connexion ou inscription : un chemin interne seulement, jamais un autre site.
export function safeNext(value: unknown): string | null {
  return typeof value === 'string' && /^\/(?!\/)[\w\-/?=&]*$/.test(value) ? value : null;
}

// Hôtes sous lesquels le site reçoit la requête : celui que transmet le proxy de l'hébergeur et celui de la
// connexion (même règle que les actions serveur de Next).
export function requestHosts(headers: Headers): string[] {
  const forwarded = headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  return [forwarded, headers.get('host')].filter((h): h is string => !!h);
}

// Le formulaire vient-il de ce site ? L'en-tête Origin (envoyé par les navigateurs sur un POST) doit désigner
// l'un de ces hôtes ; sans en-tête exploitable, on accepte, comme Next.
export function sameOrigin(origin: string | null, hosts: string[]): boolean {
  if (!origin || origin === 'null') return true;
  try {
    return hosts.includes(new URL(origin).host);
  } catch {
    return false;
  }
}

// Page d'où vient un formulaire (en-tête Referer), si elle est sur ce site : on y revient après l'envoi.
export function sameOriginPath(referer: string | null, hosts: string[]): string | null {
  if (!referer) return null;
  try {
    const url = new URL(referer);
    if (!hosts.includes(url.host)) return null;
    return safeNext(url.pathname + url.search) ?? safeNext(url.pathname);
  } catch {
    return null;
  }
}
