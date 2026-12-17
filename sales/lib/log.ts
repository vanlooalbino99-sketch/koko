// Journal structuré : une ligne JSON par événement, lisible et filtrable dans les journaux de Render
// (recherche sur "level":"error" ou sur l'identifiant de requête). Aucune valeur de secret n'y est écrite.
export type LogLevel = 'info' | 'warn' | 'error';

const SECRET = /(sk_[A-Za-z0-9]{8,}|sk-ant-[A-Za-z0-9_-]{8,}|whsec_[A-Za-z0-9]{8,}|postgres(?:ql)?:\/\/[^\s"']+)/g;

export function redact(text: string): string {
  return text.replace(SECRET, '[masqué]');
}

export function formatLog(level: LogLevel, event: string, fields: Record<string, unknown> = {}, now = new Date()): string {
  const entry: Record<string, unknown> = { time: now.toISOString(), level, event };
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    entry[key] = value instanceof Error ? { name: value.name, message: value.message, stack: value.stack?.split('\n').slice(0, 6).join('\n') } : value;
  }
  return redact(JSON.stringify(entry));
}

export function log(level: LogLevel, event: string, fields?: Record<string, unknown>) {
  const line = formatLog(level, event, fields);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}
