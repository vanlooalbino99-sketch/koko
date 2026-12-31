import type { Career } from '@/lib/analysis/career';
import type { Locale } from '@/lib/domain';
import { format, type Dictionary } from '@/lib/i18n';
import type { LevelUpCopy } from '@/components/niveaux/level-up-modal';

// Textes de la montée de niveau, calculés côté serveur avec les vrais chiffres de la personne.
export function levelUpCopy(career: Career, t: Dictionary, locale: Locale): LevelUpCopy {
  const c = t.career;
  const xp = new Intl.NumberFormat(locale === 'fr' ? 'fr-FR' : 'en-GB').format(career.xp);
  const avg = career.recentAverage ?? 0;
  return {
    kicker: c.levelUpKicker,
    title: format(c.levelUpTitle, { level: c.names[career.level] }),
    description: c.descriptions[career.level],
    text: career.next ? format(c.levelUpText, { xp, avg, next: c.names[career.next] }) : format(c.levelUpTop, { xp, avg }),
    continue: c.continue,
    viewProgress: c.viewProgress,
  };
}
