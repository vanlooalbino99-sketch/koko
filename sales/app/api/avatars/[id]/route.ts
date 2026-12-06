import { getAvatar, isAvatarId } from '@/lib/avatars/catalog';
import { MOODS, OUTFITS, renderAvatar } from '@/lib/avatars/render';

// Portrait d'un prospect en SVG. Public : ce sont des visages dessinés, aucune donnée de personne. Les mêmes
// paramètres donnent toujours la même image : le navigateur et le CDN la gardent un an (la version du dessin
// est dans l'adresse, voir avatarUrl).
const pick = <T extends string>(list: readonly T[], value: string | null, fallback: T): T =>
  list.includes(value as T) ? (value as T) : fallback;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id;
  const id = /^\d{1,4}$/.test(raw) ? Number(raw) : NaN;
  if (!isAvatarId(id)) return new Response(null, { status: 404 });
  const query = new URL(request.url).searchParams;
  const svg = renderAvatar(getAvatar(id), {
    outfit: pick(OUTFITS, query.get('outfit'), 'shirt'),
    mood: pick(MOODS, query.get('mood'), 'neutral'),
  });
  return new Response(svg, {
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'cache-control': 'public, max-age=31536000, immutable',
      // Une image SVG ouverte seule ne peut rien charger ni exécuter.
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
      'x-content-type-options': 'nosniff',
    },
  });
}
