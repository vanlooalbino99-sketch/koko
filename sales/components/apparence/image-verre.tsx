import { getApparence } from '@/lib/server/context';

// Image de verre décorative (public/verre/v1 : onde, souffle, orgue). Dans la version bleue (Réglages > Apparence),
// la même image recolorée en bleu (public/verre/v1/bleu, scripts/icones/verre-bleu.mjs). Composant serveur : le
// navigateur ne demande qu'une des deux images.
export async function ImageVerre({ src, srcSet, alt = '', ...props }: React.ComponentProps<'img'> & { src: string }) {
  const bleue = (await getApparence()) === 'bleue';
  const v = (s?: string) => (bleue && s ? s.replaceAll('/verre/v1/', '/verre/v1/bleu/') : s);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={v(src)} srcSet={v(srcSet)} alt={alt} {...props} />;
}
