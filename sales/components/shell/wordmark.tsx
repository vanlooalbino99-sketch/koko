import { BsMark } from '@/components/landing/mark';
import { cn } from '@/lib/utils';

// Logo de l'application claire : monogramme « B » en dégradé, « BlackStart » en encre et le nom du produit
// (« AI Closer Pro ») en petites capitales violettes dessous, comme sur l'accueil.
export function Wordmark({ product, className }: { product: string; className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <BsMark className="size-8" />
      <span className="leading-none">
        <span className="block font-display text-[19px] font-bold tracking-[-0.02em] text-bs-ink">BlackStart</span>
        <span className="mt-1 block text-[10.5px] font-bold tracking-[0.12em] whitespace-nowrap text-bs-violet uppercase">{product}</span>
      </span>
    </span>
  );
}
