import { chargementComplet } from './scene';

// Arrivée sur le site : le chargement BlackStart du CRM (courbe de croissance, flèche, nom) joue une seule fois par
// onglet, à la première page ouverte (accueil ou tableau de bord), puis s'efface ; la page fait alors son entrée
// (app/bs-arrivee.css). Rien ne tourne ensuite. Jamais si l'utilisateur a demandé moins d'animations.
//
// L'écran est rendu caché ; le petit script qui le suit le montre avant le premier affichage quand il doit jouer.
// Lors d'une navigation dans l'application, React n'exécute pas ce script : l'écran reste caché.

const INTRO = 1720; // durée de l'introduction du CRM (ms)
const VU = 'bs-introduction';

const SCRIPT = `(function(){try{var e=document.getElementById('bs-arrivee'),h=document.documentElement;if(!e)return;
var calme=matchMedia('(prefers-reduced-motion: reduce)').matches,vu=null;try{vu=sessionStorage.getItem('${VU}');sessionStorage.setItem('${VU}','1')}catch(x){}
if(calme||vu)return;e.hidden=false;h.setAttribute('data-bs-intro','');
setTimeout(function(){e.classList.add('bs-arrivee-fin');h.removeAttribute('data-bs-intro');setTimeout(function(){e.hidden=true},400)},${INTRO + 160});
}catch(x){var a=document.getElementById('bs-arrivee');if(a)a.hidden=true;document.documentElement.removeAttribute('data-bs-intro')}})();`;

export function Arrivee({ label }: { label: string }) {
  return (
    <>
      <div
        id="bs-arrivee"
        className="bs-arrivee"
        role="img"
        aria-label={label}
        hidden
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: chargementComplet() }}
      />
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
    </>
  );
}
