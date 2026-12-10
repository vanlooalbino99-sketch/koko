import 'server-only';
import type { VoxNavItem, VoxStatic } from '@/components/vox/vox-screen';
import type { AuthContext } from '@/lib/auth/service';
import { prospectFaceId } from '@/lib/avatars/assign';
import { creditStatus } from '@/lib/billing/credits';
import type { Db } from '@/lib/db/client';
import { can, type Difficulty, type Family, type Locale } from '@/lib/domain';
import { format, timeAgo, type Dictionary } from '@/lib/i18n';
import type { ScenarioDetail } from '@/lib/scenarios/service';
import { listSimulations, type DrillRequest } from '@/lib/simulations/service';
import { recalledCalls } from '@/lib/simulations/memory';
import type { SimulationDrill } from '@/lib/db/schema';
import { voiceProviderFromEnv } from '@/lib/voice/provider';

const DAY = 86_400_000;

// « il y a 3 jours », « la semaine dernière », « il y a 2 mois » : date du dernier appel dont le prospect se souvient.
function lastCallLabel(at: Date, now: Date, tag: string): string {
  const days = (now.getTime() - at.getTime()) / DAY;
  if (days < 7) return timeAgo(new Date(Math.min(at.getTime(), now.getTime() - 60_000)), now, tag);
  const rtf = new Intl.RelativeTimeFormat(tag, { numeric: 'auto' });
  if (days < 30) return rtf.format(-Math.round(days / 7), 'week');
  if (days < 365) return rtf.format(-Math.max(1, Math.round(days / 30)), 'month');
  return rtf.format(-1, 'year');
}

// Données de l'écran d'appel. Seuls des champs visibles par l'apprenant sont copiés : jamais les faits
// cachés ni les conditions de fin du scénario.
export async function voxData(
  db: Db,
  auth: AuthContext,
  t: Dictionary,
  locale: Locale,
  detail: ScenarioDetail,
  voiceName: string | null,
  drill: { ref: DrillRequest; data: SimulationDrill } | null = null,
): Promise<VoxStatic> {
  const c = t.call;
  const { scenario, content } = detail;
  const configured = voiceProviderFromEnv() !== null;
  // Souvenirs du prospect (appel normal seulement : un exercice ciblé n'en a pas, une reprise garde l'appel coupé).
  const language = scenario.language as Locale;
  const [credits, recents, remembered, face] = await Promise.all([
    creditStatus(db, auth.organization),
    listSimulations(db, auth, 5),
    drill || auth.demo ? null : recalledCalls(db, auth, language, content.prospect).catch(() => null),
    prospectFaceId(db, language, content.prospect, content.context, scenario.organizationId),
  ]);
  const now = new Date();
  const tag = locale === 'fr' ? 'fr-FR' : 'en-GB';

  const nav: VoxNavItem[] = [
    { href: '/scenarios', label: t.nav.scenarios, icon: 'scenarios' },
    { href: '/simulations', label: t.nav.history, icon: 'history' },
    { href: '/dashboard', label: t.nav.dashboard, icon: 'dashboard' },
    ...(can(auth.role, 'scenario:create') ? [{ href: '/scenarios/new', label: t.nav.newScenario, icon: 'new' as const }] : []),
  ];
  const more: VoxNavItem[] = [
    { href: '/settings', label: t.nav.settings, icon: 'settings' },
    ...(can(auth.role, 'team:view') ? [{ href: '/team', label: t.nav.team, icon: 'team' as const }] : []),
    { href: '/billing', label: t.nav.billing, icon: 'billing' },
    ...(auth.user.isPlatformAdmin ? [{ href: '/admin', label: t.nav.admin, icon: 'admin' as const }] : []),
  ];
  const plans: Record<string, string> = t.enums.plan;
  const statuses: Record<string, string> = t.enums.status;

  return {
    appName: t.common.appName,
    nav,
    more,
    recents: recents.map((r) => ({
      id: r.id,
      title: r.scenarioTitle,
      meta: [
        r.durationSeconds ? format(c.recentMinutes, { n: Math.max(1, Math.round(r.durationSeconds / 60)) }) : null,
        r.overallScore !== null ? format(c.recentScore, { n: r.overallScore }) : r.status !== 'completed' ? (statuses[r.status] ?? r.status) : null,
      ]
        .filter(Boolean)
        .join(' · '),
    })),
    user: { name: auth.user.name, plan: plans[auth.organization.plan] ?? auth.organization.plan },
    scenario: {
      id: scenario.id,
      family: scenario.family,
      familyLabel: t.enums.family[scenario.family as Family],
      language,
      estimatedMinutes: scenario.estimatedMinutes,
      objective: content.objective,
      context: content.context,
      inbound: scenario.direction === 'inbound',
      chips: [
        ...(scenario.direction === 'inbound' ? [t.enums.direction.inbound] : []),
        t.enums.difficulty[scenario.difficulty as Difficulty],
        t.enums.personality[content.prospect.personality],
        t.enums.decisionPower[content.prospect.decisionPower],
      ],
      warning:
        content.prospect.manners === 'abusive' || content.prospect.manners === 'foul_mouthed' ? c.rudeWarning[content.prospect.manners] : null,
      prospect: {
        name: content.prospect.name,
        role: content.prospect.role,
        company: content.prospect.company,
        publicProfile: content.prospect.publicProfile,
        // Sa photo, la même dans les listes et d'un appel à l'autre (jamais rien de ses comportements cachés).
        face,
      },
      offer: { name: content.offer.name, price: content.offer.price },
      // Fiche mémo consultable pendant l'appel : trame du type d'appel et critères de réussite.
      memo: { steps: c.outline[scenario.family as Family] ?? [], criteria: content.successCriteria },
    },
    drill: drill && {
      ref: drill.ref,
      kind: drill.data.kind,
      prospectLine: drill.data.prospectLine,
      said: drill.data.said,
      better: drill.data.better,
    },
    memory: remembered && {
      calls: remembered.length,
      when: remembered[0] ? lastCallLabel(remembered[0].at, now, tag) : null,
    },
    voiceName,
    remaining: !configured
      ? null
      : credits.unlimited
        ? c.remainingUnlimited
        : credits.trialCalls !== null
          ? format(c.remainingTrial, { n: credits.trialCallsLeft ?? 0, total: credits.trialCalls, minutes: credits.maxCallMinutes })
          : format(c.remaining, { n: credits.remaining }),
    blocked: auth.demo
      ? { message: t.demo.callBlocked, link: { href: '/demo', label: t.demo.callBlockedLink } }
      : !configured
        ? { message: c.notConfigured }
        : credits.remaining < 1
          ? { message: credits.trialCalls !== null ? c.quotaTrial : c.quotaExceeded, link: { href: '/billing', label: c.upgrade } }
          : null,
    locale,
    labels: c,
  };
}
