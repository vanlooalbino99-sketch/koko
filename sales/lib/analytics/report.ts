import { sql, type SQL } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { LIVE_SECONDS } from './collect.ts';

// Lectures pour l'onglet « Visiteurs » du CRM (route app/api/analytics). Requêtes SQL directes : agrégats sur
// les tables site_visitors et site_pageviews, plus le nom, l'e-mail et l'espace des comptes connectés.

type Row = Record<string, unknown>;

async function rows(db: Db, query: SQL): Promise<Row[]> {
  const res = (await db.execute(query)) as unknown as { rows?: Row[] } | Row[];
  return Array.isArray(res) ? res : (res.rows ?? []);
}

const num = (v: unknown) => (v == null ? 0 : Number(v));
const iso = (v: unknown) => (v == null ? null : v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());
const optNum = (v: unknown) => (v == null ? null : Number(v));

export function validTimeZone(tz: string | null | undefined): string {
  if (tz) {
    try {
      new Intl.DateTimeFormat('en', { timeZone: tz });
      return tz;
    } catch {}
  }
  return 'UTC';
}

// Compte connecté : nom, e-mail et le premier espace dont il est membre (nom et forfait).
const USER_FIELDS = sql`
  u.id as user_id, u.name as user_name, u.email as user_email, u.created_at as user_created_at,
  (select o.name from memberships m join organizations o on o.id = m.organization_id where m.user_id = u.id order by m.created_at limit 1) as org_name,
  (select o.plan from memberships m join organizations o on o.id = m.organization_id where m.user_id = u.id order by m.created_at limit 1) as org_plan`;

function user(r: Row) {
  return r.user_id
    ? { id: String(r.user_id), name: String(r.user_name ?? ''), email: String(r.user_email ?? ''), org: (r.org_name as string) ?? null, plan: (r.org_plan as string) ?? null, createdAt: iso(r.user_created_at) }
    : null;
}

function place(r: Row) {
  return { country: (r.country as string) ?? null, region: (r.region as string) ?? null, city: (r.city as string) ?? null, lat: optNum(r.lat), lon: optNum(r.lon) };
}

export async function liveVisitors(db: Db, now = new Date()) {
  const since = new Date(now.getTime() - LIVE_SECONDS * 1000);
  const list = await rows(
    db,
    sql`select v.*, ${USER_FIELDS},
      (select count(*) from site_pageviews p where p.visitor_id = v.id and p.session_id = v.current_session) as session_pages,
      (select p.source from site_pageviews p where p.visitor_id = v.id and p.session_id = v.current_session and p.source is not null order by p.created_at limit 1) as session_source
    from site_visitors v left join users u on u.id = v.user_id
    where v.last_seen_at > ${since} and not v.away
    order by v.session_started_at desc nulls last
    limit 500`,
  );
  const visitors = list.map((r) => ({
    id: String(r.id),
    user: user(r),
    path: String(r.current_path ?? '/'),
    title: (r.current_title as string) ?? null,
    ...place(r),
    device: (r.device as string) ?? null,
    browser: (r.browser as string) ?? null,
    os: (r.os as string) ?? null,
    source: (r.session_source as string) ?? null,
    sessionStartedAt: iso(r.session_started_at),
    lastSeenAt: iso(r.last_seen_at),
    sessionPages: num(r.session_pages),
    sessions: num(r.sessions),
    firstSeenAt: iso(r.first_seen_at),
    demo: Boolean(r.demo),
  }));
  return {
    at: now.toISOString(),
    total: visitors.length,
    loggedIn: visitors.filter((v) => v.user).length,
    visitors,
  };
}

export async function overview(db: Db, days: number, timeZone: string, now = new Date()) {
  const d = Math.min(Math.max(Math.round(days) || 1, 1), 395);
  const tz = validTimeZone(timeZone);
  // Période : depuis minuit (fuseau du CRM) il y a d-1 jours.
  const [{ start }] = await rows(db, sql`select (date_trunc('day', (${now}::timestamptz at time zone ${tz})) - make_interval(days => ${d - 1})) at time zone ${tz} as start`);
  const from = new Date(String(start instanceof Date ? start.toISOString() : start));
  const range = sql`p.created_at >= ${from} and p.created_at <= ${now}`;

  const [totals] = await rows(
    db,
    sql`select count(distinct p.visitor_id) as visitors, count(distinct p.visitor_id || ':' || p.session_id) as sessions, count(*) as pageviews,
      count(distinct coalesce(p.user_id, v.user_id)) as members, coalesce(avg(nullif(p.duration_s, 0)), 0) as avg_page_s
    from site_pageviews p join site_visitors v on v.id = p.visitor_id where ${range}`,
  );
  const [{ signups }] = await rows(db, sql`select count(*) as signups from users where created_at >= ${from} and created_at <= ${now}`);
  const [{ returning }] = await rows(
    db,
    sql`select count(*) as returning from site_visitors v where v.first_seen_at < ${from} and exists (select 1 from site_pageviews p where p.visitor_id = v.id and ${range})`,
  );
  // Courbe : par heure pour une seule journée, sinon par jour.
  const hourly = d === 1;
  const series = await rows(
    db,
    hourly
      ? sql`select to_char(date_trunc('hour', p.created_at at time zone ${tz}), 'YYYY-MM-DD"T"HH24') as day, count(distinct p.visitor_id) as visitors, count(*) as pageviews
        from site_pageviews p where ${range} group by 1 order by 1`
      : sql`select to_char(date_trunc('day', p.created_at at time zone ${tz}), 'YYYY-MM-DD') as day, count(distinct p.visitor_id) as visitors, count(*) as pageviews
        from site_pageviews p where ${range} group by 1 order by 1`,
  );
  const pages = await rows(
    db,
    sql`select p.path, (array_agg(p.title order by p.created_at desc) filter (where p.title is not null))[1] as title, count(*) as views, count(distinct p.visitor_id) as visitors
    from site_pageviews p where ${range} group by p.path order by views desc limit 12`,
  );
  const sources = await rows(
    db,
    sql`select p.source, count(*) as sessions, count(distinct p.visitor_id) as visitors from site_pageviews p where ${range} and p.source is not null group by p.source order by sessions desc limit 12`,
  );
  const countries = await rows(
    db,
    sql`select p.country, count(distinct p.visitor_id) as visitors, count(*) as pageviews from site_pageviews p where ${range} and p.country is not null group by p.country order by visitors desc limit 20`,
  );
  const cities = await rows(
    db,
    sql`select v.city, v.country, round(avg(v.lat)::numeric, 2) as lat, round(avg(v.lon)::numeric, 2) as lon, count(distinct v.id) as visitors, count(distinct v.user_id) as members
    from site_visitors v where v.city is not null and v.lat is not null and exists (select 1 from site_pageviews p where p.visitor_id = v.id and ${range})
    group by v.city, v.country order by visitors desc limit 300`,
  );
  const devices = await rows(
    db,
    sql`select coalesce(v.device, 'desktop') as device, count(distinct v.id) as visitors from site_visitors v
    where exists (select 1 from site_pageviews p where p.visitor_id = v.id and ${range}) group by 1 order by 2 desc`,
  );
  return {
    days: d,
    from: from.toISOString(),
    to: now.toISOString(),
    timeZone: tz,
    unit: hourly ? 'hour' : 'day',
    totals: {
      visitors: num(totals?.visitors),
      sessions: num(totals?.sessions),
      pageviews: num(totals?.pageviews),
      members: num(totals?.members),
      signups: num(signups),
      returning: num(returning),
      avgPageSeconds: Math.round(num(totals?.avg_page_s)),
    },
    series: series.map((r) => ({ day: String(r.day), visitors: num(r.visitors), pageviews: num(r.pageviews) })),
    pages: pages.map((r) => ({ path: String(r.path), title: (r.title as string) ?? null, views: num(r.views), visitors: num(r.visitors) })),
    sources: sources.map((r) => ({ source: String(r.source), sessions: num(r.sessions), visitors: num(r.visitors) })),
    countries: countries.map((r) => ({ country: String(r.country), visitors: num(r.visitors), pageviews: num(r.pageviews) })),
    cities: cities.map((r) => ({ city: String(r.city), country: (r.country as string) ?? null, lat: optNum(r.lat), lon: optNum(r.lon), visitors: num(r.visitors), members: num(r.members) })),
    devices: devices.map((r) => ({ device: String(r.device), visitors: num(r.visitors) })),
  };
}

// Personnes : un compte (tous ses navigateurs réunis) ou un visiteur anonyme. Plus récentes d'abord.
export async function people(db: Db, opts: { q?: string; kind?: 'all' | 'members' | 'anonymous'; limit?: number; offset?: number } = {}) {
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const offset = Math.max(opts.offset ?? 0, 0);
  const q = (opts.q ?? '').trim().slice(0, 80);
  const like = `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
  const filters: SQL[] = [sql`not v.demo`];
  if (opts.kind === 'members') filters.push(sql`v.user_id is not null`);
  if (opts.kind === 'anonymous') filters.push(sql`v.user_id is null`);
  if (q) filters.push(sql`(u.name ilike ${like} or u.email ilike ${like} or v.city ilike ${like} or v.country ilike ${like} or v.first_source ilike ${like})`);
  const where = sql.join(filters, sql` and `);
  const list = await rows(
    db,
    sql`select coalesce(v.user_id::text, v.id) as key, max(v.last_seen_at) as last_seen_at, min(v.first_seen_at) as first_seen_at,
      sum(v.sessions) as sessions, sum(v.pageviews) as pageviews, count(*) as devices,
      (array_agg(v.city order by v.last_seen_at desc))[1] as city, (array_agg(v.country order by v.last_seen_at desc))[1] as country,
      (array_agg(v.device order by v.last_seen_at desc))[1] as device, (array_agg(v.current_path order by v.last_seen_at desc))[1] as last_path,
      (array_agg(v.first_source order by v.first_seen_at))[1] as first_source,
      bool_or(v.last_seen_at > now() - make_interval(secs => ${LIVE_SECONDS}) and not v.away) as live,
      max(u.id::text) as user_id, max(u.name) as user_name, max(u.email) as user_email
    from site_visitors v left join users u on u.id = v.user_id
    where ${where}
    group by 1 order by max(v.last_seen_at) desc limit ${limit + 1} offset ${offset}`,
  );
  return {
    more: list.length > limit,
    people: list.slice(0, limit).map((r) => ({
      key: String(r.key),
      user: r.user_id ? { id: String(r.user_id), name: String(r.user_name ?? ''), email: String(r.user_email ?? '') } : null,
      lastSeenAt: iso(r.last_seen_at),
      firstSeenAt: iso(r.first_seen_at),
      sessions: num(r.sessions),
      pageviews: num(r.pageviews),
      devices: num(r.devices),
      city: (r.city as string) ?? null,
      country: (r.country as string) ?? null,
      device: (r.device as string) ?? null,
      lastPath: (r.last_path as string) ?? null,
      firstSource: (r.first_source as string) ?? null,
      live: Boolean(r.live),
    })),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Traçabilité d'une personne : son compte, ses appareils et ses 400 dernières pages vues (regroupées en visites
// par le CRM). La clé est l'identifiant du compte ou, pour un visiteur anonyme, celui de son navigateur.
export async function person(db: Db, key: string) {
  const isUser = UUID.test(key);
  if (!isUser && !/^[A-Za-z0-9_-]{16,40}$/.test(key)) return null;
  const visitors = await rows(
    db,
    isUser
      ? sql`select v.* from site_visitors v where v.user_id = ${key} order by v.last_seen_at desc`
      : sql`select v.* from site_visitors v where v.id = ${key}`,
  );
  let account = null;
  if (isUser) {
    const [u] = await rows(
      db,
      sql`select ${USER_FIELDS}, u.last_login_at,
        (select count(*) from simulations s where s.user_id = u.id) as simulations,
        (select count(*) from simulations s where s.user_id = u.id and s.status = 'completed') as completed
      from users u where u.id = ${key}`,
    );
    if (u) account = { ...user(u)!, lastLoginAt: iso(u.last_login_at), simulations: num(u.simulations), completedCalls: num(u.completed) };
  }
  if (!visitors.length && !account) return null;
  const ids = visitors.map((v) => String(v.id));
  const views = ids.length
    ? await rows(
        db,
        sql`select p.visitor_id, p.session_id, p.path, p.title, p.source, p.campaign, p.country, p.city, p.duration_s, p.created_at, p.user_id
        from site_pageviews p where p.visitor_id in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)}) order by p.created_at desc limit 400`,
      )
    : [];
  return {
    key,
    user: account,
    live: visitors.some((v) => !v.away && Date.now() - new Date(String(iso(v.last_seen_at))).getTime() < LIVE_SECONDS * 1000),
    devices: visitors.map((v) => ({
      id: String(v.id),
      ...place(v),
      device: (v.device as string) ?? null,
      browser: (v.browser as string) ?? null,
      os: (v.os as string) ?? null,
      language: (v.language as string) ?? null,
      firstSeenAt: iso(v.first_seen_at),
      lastSeenAt: iso(v.last_seen_at),
      firstSource: (v.first_source as string) ?? null,
      firstPath: (v.first_path as string) ?? null,
      sessions: num(v.sessions),
      pageviews: num(v.pageviews),
      currentPath: (v.current_path as string) ?? null,
    })),
    views: views.map((r) => ({
      device: String(r.visitor_id),
      session: String(r.session_id),
      path: String(r.path),
      title: (r.title as string) ?? null,
      source: (r.source as string) ?? null,
      campaign: (r.campaign as string) ?? null,
      country: (r.country as string) ?? null,
      city: (r.city as string) ?? null,
      seconds: num(r.duration_s),
      at: iso(r.created_at),
      // Page vue avant la connexion au compte (visiteur encore anonyme).
      anonymous: !r.user_id,
    })),
  };
}
