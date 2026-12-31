import { APPARENCES, type Apparence } from '@/lib/apparence';
import { cn } from '@/lib/utils';

type Textes = { title: string; current: string; currentText: string; blue: string; blueText: string };

// Réglages > Apparence : deux cartes à choisir, envoyées par un formulaire classique vers /api/apparence (rechargement
// complet, comme la langue). Chaque carte montre un aperçu de sa couleur et de son style d'icône.
export function ChoixApparence({ apparence, textes }: { apparence: Apparence; textes: Textes }) {
  const choix: Record<Apparence, { nom: string; texte: string; apercu: React.ReactNode }> = {
    actuelle: {
      nom: textes.current,
      texte: textes.currentText,
      apercu: (
        // Aperçu gardé tel quel dans la version bleue (pas de teinte : il montre l'autre visuel).
        <span aria-hidden="true" data-sans-teinte="" className="flex items-center gap-2">
          <span className="h-7 w-12 rounded-lg" style={{ background: 'linear-gradient(100deg,#3457f5,#5b3df0 55%,#7138e8)' }} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/verre/v1/i/sparkles-128.webp" alt="" width={34} height={34} className="size-[34px]" />
        </span>
      ),
    },
    bleue: {
      nom: textes.blue,
      texte: textes.blueText,
      apercu: (
        <span aria-hidden="true" className="flex items-center gap-2">
          <span className="h-7 w-12 rounded-lg bg-[#0468ff]" />
          <span className="block size-[34px] bg-[#1f5fd6] [mask:url(/icones/v1/sparkles.svg)_center/64%_no-repeat]" />
        </span>
      ),
    },
  };
  return (
    <form method="post" action="/api/apparence" aria-label={textes.title} className="grid gap-3 sm:grid-cols-2">
      {APPARENCES.map((a) => (
        <button
          key={a}
          type="submit"
          name="apparence"
          value={a}
          aria-pressed={a === apparence}
          className={cn(
            'flex items-center justify-between gap-4 rounded-xl bg-white p-4 text-left ring-1 transition-colors',
            a === apparence ? 'ring-2 ring-bs-ink' : 'ring-bs-line hover:ring-[#cfcfe0]',
          )}
        >
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-bs-ink">{choix[a].nom}</span>
            <span className="mt-0.5 block text-xs text-bs-ink-2">{choix[a].texte}</span>
          </span>
          {choix[a].apercu}
        </button>
      ))}
    </form>
  );
}
