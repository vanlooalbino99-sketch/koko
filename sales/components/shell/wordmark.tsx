import { BsMark } from '@/components/landing/mark';
import { cn } from '@/lib/utils';

// Logo de l'application claire : monogramme « B » en dégradé, « BlackStart » en encre et le nom du produit
// (« AI Closer Pro ») en petites capitales violettes dessous, comme sur l'accueil.
// Version bleue (classes bs-logo-*, app/bs-apparence.css) : « B » blanc dans une tuile bleue, dernier mot du produit
// (« Pro ») en pastille, comme sur le modèle d'albino du 2026-12-24.
export function Wordmark({ product, className }: { product: string; className?: string }) {
  const mots = product.trim().split(/\s+/);
  const fin = mots.length > 1 ? mots.pop() : undefined;
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <span className="bs-logo-tuile grid shrink-0 place-items-center">
        <BsMark className="size-8" />
      </span>
      <span className="bs-logo-texte leading-none">
        <span className="bs-logo-nom block font-display text-[19px] font-bold tracking-[-0.02em] text-bs-ink">BlackStart</span>
        <span className="bs-logo-produit mt-1 flex items-center gap-[0.35em] text-[10.5px] font-bold tracking-[0.12em] whitespace-nowrap text-bs-violet uppercase">
          {mots.join(' ')}
          {fin && <span className="bs-logo-fin">{fin}</span>}
        </span>
      </span>
    </span>
  );
}
