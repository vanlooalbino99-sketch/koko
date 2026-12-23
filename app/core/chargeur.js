/* BlackStartLoader : le chargement animé de Blackstart AI (courbe de croissance, flèche, nom, progression).
   Trois états : entrée (l'introduction complète, une seule fois), attente (une lumière douce) et fin (fondu).
   BlackStartLoader.demarrage suit le vrai démarrage de l'application : scripts lus, données reçues, écran affiché.
   BlackStartLoader.zone(texte) et .mini(texte) renvoient le HTML d'un chargement de page, et d'un bouton ou d'une ligne.
   D'une page à l'autre (connexion, réveil du serveur, application), relais() note où en est l'introduction : la page
   suivante la reprend au même instant. Elle n'est donc jamais rejouée ni coupée. */
(function () {
  'use strict';
  /* généré : début (npm run chargeur) */
  var G = {"trait":"M34 259.4C38.21 259.18 50.88 258.79 59.27 258.07C67.67 257.34 76.05 256.35 84.36 255.04C92.67 253.72 100.95 252.12 109.13 250.2C117.3 248.28 125.43 246.05 133.42 243.51C141.42 240.97 149.33 238.12 157.1 234.98C164.86 231.83 172.52 228.37 180.01 224.62C187.5 220.88 194.85 216.83 202.02 212.51C209.18 208.19 216.19 203.58 222.99 198.73C229.8 193.87 236.42 188.73 242.84 183.38C249.25 178.02 255.47 172.4 261.47 166.59C267.46 160.78 273.25 154.72 278.82 148.5C284.39 142.27 289.74 135.82 294.86 129.23C299.99 122.63 304.89 115.84 309.57 108.93C314.25 102.01 318.71 94.92 322.94 87.71C327.18 80.51 331.09 73.17 334.99 65.72C338.89 58.27 344.44 46.8 346.33 43.02L359.39 49.55C357.45 53.36 351.87 64.85 347.79 72.41C343.7 79.96 339.4 87.53 334.86 94.89C330.33 102.24 325.57 109.48 320.58 116.53C315.59 123.59 310.37 130.5 304.92 137.21C299.47 143.92 293.8 150.47 287.9 156.79C282.01 163.1 275.88 169.23 269.55 175.11C263.22 180.99 256.66 186.65 249.91 192.04C243.16 197.43 236.2 202.58 229.06 207.43C221.92 212.29 214.58 216.88 207.09 221.16C199.61 225.44 191.93 229.44 184.13 233.11C176.33 236.79 168.37 240.16 160.32 243.2C152.26 246.24 144.06 248.97 135.8 251.36C127.54 253.76 119.16 255.83 110.75 257.57C102.34 259.32 93.84 260.73 85.33 261.83C76.82 262.93 68.26 263.71 59.7 264.18C51.14 264.64 38.28 264.53 34 264.6A2.6 2.6 0 0 1 34 259.4Z","coeur":"M57.36 260.32C61.19 259.93 72.73 259.02 80.36 257.99C87.99 256.96 95.6 255.68 103.15 254.14C110.69 252.6 118.19 250.8 125.61 248.74C133.02 246.68 140.38 244.36 147.63 241.78C154.87 239.21 162.05 236.37 169.09 233.28C176.13 230.19 183.08 226.84 189.88 223.26C196.68 219.67 203.37 215.84 209.89 211.78C216.42 207.72 222.82 203.42 229.04 198.91C235.26 194.4 241.34 189.66 247.24 184.74C253.14 179.81 258.88 174.67 264.43 169.36C269.98 164.05 275.37 158.54 280.56 152.88C285.76 147.22 290.78 141.38 295.61 135.4C300.44 129.42 305.08 123.28 309.54 117.02C314 110.76 318.27 104.36 322.36 97.85C326.45 91.34 330.35 84.71 334.07 77.98C337.8 71.25 342.95 60.91 344.72 57.49L349.42 59.85C347.61 63.28 342.36 73.69 338.54 80.47C334.73 87.24 330.73 93.94 326.54 100.49C322.35 107.05 317.98 113.5 313.42 119.8C308.85 126.1 304.1 132.28 299.17 138.29C294.23 144.31 289.11 150.18 283.8 155.87C278.5 161.56 273.01 167.1 267.34 172.43C261.68 177.76 255.83 182.92 249.82 187.85C243.82 192.79 237.63 197.54 231.29 202.04C224.96 206.55 218.46 210.85 211.82 214.9C205.19 218.95 198.39 222.78 191.49 226.34C184.58 229.91 177.53 233.23 170.39 236.29C163.25 239.35 155.99 242.15 148.65 244.69C141.31 247.23 133.86 249.5 126.36 251.51C118.87 253.52 111.28 255.27 103.67 256.75C96.05 258.23 88.37 259.44 80.67 260.4C72.98 261.36 61.36 262.15 57.5 262.5A1.09 1.09 0 0 1 57.36 260.32Z","arete":"M41.77 259.93C45.66 259.67 57.37 259.16 65.13 258.41C72.89 257.65 80.64 256.65 88.33 255.38C96.01 254.11 103.67 252.58 111.24 250.79C118.81 248.99 126.34 246.93 133.75 244.61C141.17 242.28 148.53 239.69 155.75 236.84C162.98 233.99 170.12 230.87 177.11 227.51C184.11 224.14 191 220.51 197.73 216.65C204.46 212.79 211.06 208.67 217.49 204.34C223.92 200 230.21 195.42 236.32 190.65C242.42 185.87 248.37 180.86 254.13 175.68C259.89 170.49 265.48 165.09 270.88 159.53C276.28 153.96 281.49 148.21 286.52 142.3C291.55 136.4 296.38 130.33 301.03 124.12C305.68 117.92 310.13 111.55 314.4 105.08C318.66 98.61 322.74 91.99 326.62 85.28C330.51 78.58 335.87 68.24 337.71 64.83L339 65.49C337.14 68.91 331.74 79.27 327.83 85.99C323.91 92.72 319.81 99.35 315.52 105.83C311.23 112.32 306.74 118.69 302.07 124.91C297.39 131.12 292.52 137.21 287.47 143.12C282.41 149.03 277.16 154.8 271.73 160.37C266.31 165.94 260.68 171.34 254.89 176.54C249.1 181.73 243.12 186.74 236.99 191.52C230.85 196.29 224.53 200.87 218.07 205.21C211.61 209.54 204.97 213.66 198.21 217.51C191.45 221.37 184.54 224.99 177.51 228.35C170.49 231.71 163.32 234.82 156.07 237.66C148.81 240.5 141.44 243.08 133.99 245.39C126.55 247.71 119 249.75 111.41 251.53C103.81 253.31 96.14 254.82 88.43 256.07C80.73 257.32 72.96 258.3 65.19 259.03C57.41 259.77 45.68 260.24 41.78 260.48A0.28 0.28 0 0 1 41.77 259.93Z","haute":{"d":"M139.96 217.26C142.52 216.35 150.25 213.74 155.31 211.77C160.37 209.8 165.39 207.68 170.35 205.43C175.3 203.18 180.2 200.79 185.04 198.27C189.87 195.75 194.64 193.08 199.34 190.29C204.03 187.5 208.66 184.58 213.21 181.53C217.76 178.49 222.24 175.31 226.63 172.01C231.02 168.72 235.34 165.3 239.56 161.77C243.79 158.24 247.93 154.6 251.98 150.84C256.03 147.09 260 143.23 263.87 139.26C267.74 135.3 273.31 129.11 275.2 127.08","debut":[139.96,217.26],"fin":[275.2,127.08]},"basse":{"d":"M232.49 228.89C234.44 227.64 240.32 223.95 244.16 221.37C247.99 218.79 251.79 216.13 255.52 213.4C259.26 210.67 262.95 207.87 266.58 205C270.21 202.13 273.78 199.19 277.3 196.18C280.82 193.18 284.29 190.11 287.69 186.97C291.1 183.84 294.45 180.64 297.74 177.39C301.03 174.14 304.26 170.83 307.43 167.46C310.6 164.09 313.71 160.67 316.76 157.19C319.81 153.72 322.79 150.19 325.72 146.62C328.65 143.05 332.89 137.56 334.32 135.75","debut":[232.49,228.89],"fin":[334.32,135.75]},"barres":[{"x":150.5,"y":280.18,"h":7.82,"d":0.45},{"x":193.5,"y":263.56,"h":24.44,"d":0.49},{"x":236.5,"y":238,"h":50,"d":0.55},{"x":279.5,"y":200.37,"h":87.63,"d":0.63},{"x":322.5,"y":143.94,"h":144.06,"d":0.83}],"fleche":"M40.8 1.89Q45 0 40.8 -1.89Q17 -13.4 -6.03 -22.94Q-9.5 -24.5 -8.32 -20.89Q-4.1 -9.5 -1.5 -7.3L-1.5 7.3Q-4.1 9.5 -8.32 20.89Q-9.5 24.5 -6.03 22.94Q17 13.4 40.8 1.89Z","eclatFleche":"M35 -2.6Q15 -10.6 -4 -19.4","reduit":{"trait":"M34 242C40.37 241.54 59.62 240.9 72.23 239.26C84.84 237.62 97.4 235.26 109.66 232.15C121.92 229.05 134.05 225.18 145.78 220.61C157.52 216.03 169.03 210.68 180.08 204.69C191.12 198.69 201.85 191.95 212.06 184.63C222.28 177.31 232.09 169.29 241.36 160.79C250.63 152.29 259.44 143.16 267.7 133.63C275.96 124.1 283.71 114.01 290.92 103.62C298.14 93.22 304.68 82.46 310.98 71.26C317.28 60.05 325.77 42.21 328.73 36.4L375.24 59.66C371.93 65.84 362.68 84.61 355.39 96.79C348.11 108.97 340.11 121.18 331.55 132.74C322.99 144.29 313.81 155.52 304.03 166.11C294.26 176.71 283.84 186.87 272.9 196.29C261.96 205.72 250.39 214.6 238.39 222.64C226.39 230.69 213.79 238.08 200.89 244.57C188 251.07 174.58 256.79 161 261.62C147.42 266.44 133.43 270.41 119.4 273.52C105.38 276.62 91.07 278.83 76.84 280.25C62.61 281.66 41.14 281.71 34 282A20 20 0 0 1 34 242Z","fleche":"M104.05 4.81Q114.75 0 104.05 -4.81Q43.35 -34.17 -15.39 -58.5Q-24.22 -62.47 -21.22 -53.26Q-10.45 -24.22 -3.82 -18.61L-3.82 18.61Q-10.45 24.23 -21.22 53.26Q-24.22 62.47 -15.39 58.5Q43.35 34.17 104.05 4.81Z","mediane":"M2.76 262C11.79 261.88 38.97 262.66 56.93 261.29C74.89 259.91 92.99 257.68 110.53 253.75C128.08 249.82 145.56 244.44 162.22 237.69C178.89 230.94 195.2 222.67 210.52 213.25C225.83 203.83 240.52 192.95 254.12 181.18C267.73 169.42 280.48 156.35 292.15 142.65C303.82 128.95 314.48 114.18 324.16 98.99C333.84 83.8 345.89 59.43 350.24 51.52"},"fin":[345,62],"angle":-63.43,"mot":"M2.25 0H17.84C25.59 0 29.98 -4.08 29.98 -9.87C29.98 -14.81 26.62 -18 22.27 -18.28V-18.33C26.2 -19.2 28.76 -22.03 28.76 -26.06C28.76 -31.29 24.54 -34.92 16.78 -34.92H2.25ZM10.48 -6.47V-14.6H16.5C19.52 -14.6 21.38 -13.01 21.38 -10.48C21.38 -7.97 19.5 -6.47 16.45 -6.47ZM10.48 -20.74V-28.45H15.98C18.68 -28.45 20.34 -26.95 20.34 -24.61C20.34 -22.24 18.68 -20.74 15.98 -20.74ZM33.88 0H57.79V-7.17H42.32V-34.92H33.88ZM59.46 0H68.63L70.76 -6.73H83.16L85.22 0H94.64L82.57 -34.92H71.46ZM72.87 -13.31 73.5 -15.35C74.72 -19.24 75.85 -23.06 77.04 -27.35C78.21 -23.06 79.34 -19.24 80.49 -15.35L81.12 -13.31ZM111.23 0.56C119.76 0.56 125.95 -4.66 127 -12.68H118.52C117.77 -8.98 115.12 -6.8 111.37 -6.8C105.98 -6.8 102.93 -10.8 102.93 -17.44C102.93 -24.09 106 -28.12 111.37 -28.12C115.12 -28.12 117.79 -25.92 118.49 -22.2H127C125.97 -30.21 119.76 -35.48 111.23 -35.48C101.64 -35.48 94.45 -28.85 94.45 -17.44C94.45 -6.12 101.64 0.56 111.23 0.56ZM130.98 0H139.41V-8.88L143.84 -14.18L152.82 0H162.48L149.35 -19.88L161.98 -34.92H152.07L144.26 -25.36C142.65 -23.34 141.03 -21.35 139.41 -19.34V-34.92H130.98ZM177.51 0.56C186.51 0.56 191.86 -3.59 191.86 -10.62C191.86 -16.01 188.5 -19.08 180.77 -20.62L177.7 -21.23C173.72 -22.05 172.05 -23.11 172.05 -25.01C172.05 -27.19 174.28 -28.71 177.47 -28.71C180.79 -28.71 183.02 -26.93 183.25 -24.05H191.06C190.85 -31.2 185.72 -35.48 177.35 -35.48C169.15 -35.48 163.61 -31.1 163.61 -24.61C163.61 -19.52 167.11 -16.15 173.93 -14.74L177.51 -14.02C181.71 -13.15 183.51 -12 183.51 -10.01C183.51 -7.71 181.15 -6.21 177.58 -6.21C173.55 -6.21 171.09 -8.18 170.97 -11.53H162.93C162.93 -3.82 168.21 0.56 177.51 0.56ZM194.99 -27.75H205.28V0H213.71V-27.75H223.98V-34.92H194.99ZM220.97 0H230.13L232.27 -6.73H244.66L246.73 0H256.15L244.08 -34.92H232.97ZM234.38 -13.31 235.01 -15.35C236.23 -19.24 237.35 -23.06 238.55 -27.35C239.72 -23.06 240.84 -19.24 241.99 -15.35L242.63 -13.31ZM259.09 0H267.53V-11.6H272.97L278.66 0H287.57L280.87 -13.31C284.52 -15.21 286.65 -18.63 286.65 -23.11C286.65 -30.35 281.57 -34.92 273.48 -34.92H259.09ZM267.53 -18.23V-28.01H272.9C276.3 -28.01 278.4 -26.09 278.4 -23.11C278.4 -20.16 276.3 -18.23 272.92 -18.23ZM288.85 -27.75H299.14V0H307.57V-27.75H317.84V-34.92H288.85Z","ai":"M329.68 0H338.84L340.98 -6.73H353.38L355.44 0H364.86L352.79 -34.92H341.68ZM343.09 -13.31 343.72 -15.35C344.94 -19.24 346.06 -23.06 347.26 -27.35C348.43 -23.06 349.55 -19.24 350.7 -15.35L351.34 -13.31ZM376.24 -34.92H367.8V0H376.24Z","largeurMot":378.49,"xAi":329.56};
/* généré : fin */
  var TEXTES = {
    fr: { modules: 'Chargement des modules', donnees: 'Ouverture de votre espace', affichage: 'Préparation de l’écran', pret: 'C’est prêt', zone: 'Chargement…', nom: 'Chargement de Blackstart AI',
      connexion: 'Connexion…', serveur: 'Démarrage du serveur', reveil: 'Le serveur était en veille : jusqu’à une minute', long: 'Encore un peu de patience, le serveur termine son démarrage', coupe: 'Pas de connexion internet : reprise automatique' },
    en: { modules: 'Loading modules', donnees: 'Opening your workspace', affichage: 'Preparing your screen', pret: 'Ready', zone: 'Loading…', nom: 'Loading Blackstart AI',
      connexion: 'Signing in…', serveur: 'Starting the server', reveil: 'The server was asleep: up to one minute', long: 'Almost there, the server is finishing its start', coupe: 'No internet connection: resuming automatically' }
  };
  var INTRO = 1720; // durée de l'introduction (ms)
  var RELAIS = 'bs-chargement', VUE = 'bs-introduction'; // mémoire de l'onglet : relais entre deux pages, introduction déjà vue
  var compteur = 0;
  function langue() { try { return localStorage.getItem('bs-langue') === 'en' ? 'en' : 'fr'; } catch (e) { return 'fr'; } }
  function mot(cle) { return TEXTES[langue()][cle] || TEXTES.fr[cle] || cle; }
  function memoire(cle, valeur) { try { if (valeur === undefined) return sessionStorage.getItem(cle); if (valeur === null) sessionStorage.removeItem(cle); else sessionStorage.setItem(cle, valeur); } catch (e) { /* stockage bloqué */ } return null; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function calme() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.getAttribute('data-motion') === 'reduced'; } catch (e) { return false; } }
  function arret(couleur, position, opacite) { return '<stop offset="' + position + '" style="stop-color:var(--bscl-' + couleur + ')"' + (opacite == null ? '' : ' stop-opacity="' + opacite + '"') + '/>'; }
  var AXE = ' gradientUnits="userSpaceOnUse" x1="34" y1="262" x2="352" y2="52">';

  // Le dessin : ombre portée, courbe en relief, trajectoires, traînée, flèche.
  function scene(id) {
    var defs = '<defs>'
      + '<linearGradient id="' + id + 't"' + AXE + arret('c1', 0) + arret('c2', .18) + arret('c3', .47) + arret('c4', .75) + arret('c5', 1) + '</linearGradient>'
      + '<linearGradient id="' + id + 'c"' + AXE + arret('lueur', .1, 0) + arret('lueur', .45, .9) + arret('lueur2', .8, .9) + arret('lueur2', .97, 0) + '</linearGradient>'
      + '<linearGradient id="' + id + 'a"' + AXE + '<stop stop-color="#fff" stop-opacity=".12"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity=".72"/></linearGradient>'
      + '<filter id="' + id + 'o" x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="9"/></filter>'
      + '<filter id="' + id + 'f"><feGaussianBlur stdDeviation="1.1"/></filter></defs>';
    var courbe = '<svg class="bscl-droit" viewBox="0 0 400 300">' + defs
      + '<path d="' + G.trait + '" fill="url(#' + id + 't)" style="opacity:var(--bscl-ombre)" filter="url(#' + id + 'o)" transform="translate(2 17)"/>'
      + '<path d="' + G.trait + '" fill="url(#' + id + 't)"/>'
      + '<path d="' + G.coeur + '" fill="url(#' + id + 'c)" filter="url(#' + id + 'f)"/>'
      + '<path d="' + G.arete + '" fill="url(#' + id + 'a)"/></svg>';
    var voisines = '<svg class="bscl-droit" viewBox="0 0 400 300" fill="none" stroke-width="1.8" stroke-linecap="round"><defs>'
      + '<linearGradient id="' + id + 'h" gradientUnits="userSpaceOnUse" x1="' + G.haute.debut[0] + '" y1="' + G.haute.debut[1] + '" x2="' + G.haute.fin[0] + '" y2="' + G.haute.fin[1] + '">' + arret('c3', 0, 0) + arret('c3', .5, .45) + arret('c5', 1) + '</linearGradient>'
      + '<linearGradient id="' + id + 'b" gradientUnits="userSpaceOnUse" x1="' + G.basse.debut[0] + '" y1="' + G.basse.debut[1] + '" x2="' + G.basse.fin[0] + '" y2="' + G.basse.fin[1] + '">' + arret('c3', 0, 0) + arret('c5', 1, .75) + '</linearGradient></defs>'
      + '<path d="' + G.haute.d + '" stroke="url(#' + id + 'h)"/><path d="' + G.basse.d + '" stroke="url(#' + id + 'b)"/></svg>';
    var lumiere = '<svg class="bscl-droit" viewBox="0 0 400 300"><defs><linearGradient id="' + id + 'l"' + AXE + '<stop offset=".05" stop-color="#7FA8FF"/><stop offset=".5" stop-color="#CFE0FF"/><stop offset="1" stop-color="#D6FFFB"/></linearGradient>'
      + '<filter id="' + id + 'g" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="4"/></filter></defs>'
      + '<path d="' + G.trait + '" fill="url(#' + id + 't)" filter="url(#' + id + 'g)" opacity=".8"/><path d="' + G.coeur + '" fill="url(#' + id + 'l)" filter="url(#' + id + 'f)"/></svg>';
    var volet = function (dedans, classe) { return '<div class="bscl-fen' + (classe || '') + '"><div class="bscl-contre">' + dedans + '</div></div>'; };
    var point = function (p, retard, taille, opacite) { return '<i class="bscl-point" style="left:' + p[0] + 'px;top:' + p[1] + 'px;animation-delay:' + retard + 's;' + (taille ? 'width:' + taille + 'px;height:' + taille + 'px;margin:' + (-taille / 2) + 'px 0 0 ' + (-taille / 2) + 'px;' : '') + (opacite ? 'opacity:' + opacite : '') + '"></i>'; };
    return '<i class="bscl-halo"></i><i class="bscl-sol"></i>'
      + G.barres.map(function (b) { return '<i class="bscl-barre" style="left:' + b.x + 'px;top:' + b.y + 'px;height:' + b.h + 'px;animation-delay:' + b.d + 's"></i>'; }).join('')
      + '<div class="bscl-incline">' + volet(voisines, ' bscl-tardif') + volet(courbe) + '</div>'
      + '<div class="bscl-incline bscl-eclat">' + volet(lumiere) + '</div>'
      + point(G.haute.debut, .5, 4, .5) + point(G.haute.fin, 1.12) + point(G.basse.fin, 1.24, 6.4, .7)
      + '<div class="bscl-fleche"><svg viewBox="-24 -32 80 64"><defs><linearGradient id="' + id + 'p" gradientUnits="userSpaceOnUse" x1="-8" y1="-20" x2="24" y2="22">' + arret('f1', 0) + arret('f2', .55) + arret('f3', 1) + '</linearGradient></defs><path d="' + G.fleche + '" fill="url(#' + id + 'p)"/></svg>'
      + '<svg class="bscl-fleche-nuit" viewBox="-24 -32 80 64"><path d="' + G.fleche + '" style="fill:var(--bscl-c2)"/></svg><svg class="bscl-fleche-bleu" viewBox="-24 -32 80 64"><path d="' + G.fleche + '" style="fill:var(--bscl-c3)"/></svg>'
      + '<svg viewBox="-24 -32 80 64"><path d="' + G.eclatFleche + '" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.5" stroke-linecap="round"/></svg></div>';
  }
  function dessin() { return '<div class="bscl-cadre" aria-hidden="true"><div class="bscl-scene">' + scene('bscl' + (++compteur)) + '</div></div>'; }
  function nom() {
    var id = 'bscl' + (++compteur) + 'n', l = G.largeurMot, x = G.xAi - 4;
    return '<div class="bscl-nom" role="img" aria-label="Blackstart AI"><svg viewBox="0 -36 ' + x + ' 37"><path d="' + G.mot + '" style="fill:var(--bscl-encre)"/></svg>'
      + '<svg viewBox="' + x + ' -36 ' + (l - x + 1) + ' 37"><defs><linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + G.xAi + '" y1="0" x2="' + (l - 1) + '" y2="0">' + arret('c3', 0) + arret('c5', 1) + '</linearGradient></defs><path d="' + G.ai + '" fill="url(#' + id + ')"/></svg></div>';
  }

  // Symbole seul, pour un bouton, une ligne de tableau ou un chargement de fond. o : le texte, ou { texte, taille }.
  function mini(o) {
    o = typeof o === 'string' ? { texte: o } : o || {};
    var id = 'bscl' + (++compteur) + 'm', r = G.reduit;
    return '<span class="bscl-mini" role="status" style="--bscl-d:-' + phase(o.texte) + 'ms' + (o.taille ? ';--bscl-t:' + (+o.taille || 20) + 'px' : '') + '"' + (o.texte ? '' : ' aria-label="' + esc(mot('zone')) + '"') + '>'
      + '<svg viewBox="4 -66 430 372" aria-hidden="true" fill="none"><defs><linearGradient id="' + id + 'g"' + AXE + arret('m1', 0) + arret('m2', 1) + '</linearGradient><mask id="' + id + 'k" maskUnits="userSpaceOnUse" x="0" y="-60" width="440" height="380"><path class="bscl-m-masque" pathLength="100" d="' + r.mediane + '" stroke="#fff" stroke-width="84"/></mask></defs>'
      + '<path class="bscl-m-piste" d="' + r.mediane + '" stroke-width="44" stroke-linecap="round"/><path d="' + r.trait + '" fill="url(#' + id + 'g)" mask="url(#' + id + 'k)"/>'
      + '<g transform="translate(' + G.fin[0] + ' ' + G.fin[1] + ') rotate(' + G.angle + ')"><path class="bscl-m-fleche" d="' + r.fleche + '" style="fill:var(--bscl-m2)"/></g></svg>'
      + (o.texte ? '<span>' + esc(o.texte) + '</span>' : '') + '</span>';
  }
  // Un bouton redessiné pendant l'attente (compteur qui avance) garde son mouvement au lieu de le reprendre à zéro.
  var phases = {};
  function phase(texte) {
    var cle = String(texte || '').replace(/\d+/g, ''), ici = Date.now(), p = phases[cle];
    if (!p || ici - p.vu > 4000) p = phases[cle] = { debut: ici };
    p.vu = ici;
    return (ici - p.debut) % 1700;
  }
  // Page, panneau ou fenêtre qui attend ses données : le dessin sans le nom de la marque. Une page qui se redessine
  // pendant l'attente redemande la même zone (même texte) : le dessin continue, il ne recommence pas.
  var zones = {};
  function zone(texte) {
    texte = texte || mot('zone');
    var z = zones[texte];
    if (!z || !z.el || !z.el.isConnected) {
      z = zones[texte] = { id: 'bscl' + (++compteur), debut: 0, el: null };
      z.html = '<div class="bscl bscl-zone" id="' + z.id + '" role="status"><div class="bscl-corps">' + dessin() + '<div class="bscl-suivi"><div class="bscl-texte"><span>' + esc(texte) + '</span></div></div></div></div>';
    }
    function suivre() {
      var el = document.getElementById(z.id);
      if (!el || el === z.el) return;
      if (z.el) avancer(el, Date.now() - z.debut); else z.debut = Date.now();
      z.el = el;
    }
    Promise.resolve().then(suivre); requestAnimationFrame(suivre);
    return z.html;
  }
  // Place tous les mouvements d'un dessin au même instant (ms depuis le début de l'introduction).
  function avancer(el, instant) {
    if (el.getAnimations) el.getAnimations({ subtree: true }).forEach(function (a) { try { a.currentTime = instant; } catch (e) { /* navigateur ancien */ } });
  }

  // Relais : { debut, vu } écrit par la page qu'on quitte, lu une seule fois par la suivante, valable quelques secondes.
  function relais() {
    var r = null;
    try { r = JSON.parse(memoire(RELAIS)); } catch (e) { /* illisible */ }
    memoire(RELAIS, null);
    return r && Date.now() - r.vu < 9000 && r.debut <= Date.now() ? r.debut : 0;
  }

  // Chargement complet, piloté. retour : { el, progres(0..1, texte), inconnu(texte), relayer(), fin(quand) }
  function complet(hote) {
    var reprise = relais(), debut = reprise || Date.now(), sorti = false, reste;
    hote.innerHTML = '<div class="bscl"><div class="bscl-corps">' + dessin() + nom()
      + '<div class="bscl-suivi"><div class="bscl-jauge inconnue" role="progressbar" aria-label="' + esc(mot('nom')) + '" aria-valuemin="0" aria-valuemax="100"><i></i></div><div class="bscl-texte"><span class="bscl-etape"></span><span class="bscl-pct"></span></div></div></div></div>';
    var el = hote.firstChild, jauge = el.querySelector('.bscl-jauge'), etape = el.querySelector('.bscl-etape'), pct = el.querySelector('.bscl-pct');
    if (reprise) avancer(el, Date.now() - debut); // introduction commencée sur la page d'avant : elle reprend au même instant
    function texte(t) { if (t != null && etape.textContent !== t) etape.textContent = t; }
    function progres(v, t) {
      v = Math.max(0, Math.min(1, v)); jauge.classList.remove('inconnue'); jauge.style.setProperty('--bscl-p', v);
      jauge.setAttribute('aria-valuenow', Math.round(v * 100)); pct.textContent = Math.round(v * 100) + (langue() === 'en' ? '%' : ' %'); texte(t);
    }
    function inconnu(t) { jauge.classList.add('inconnue'); jauge.removeAttribute('aria-valuenow'); pct.textContent = ''; texte(t); }
    function relayer() { memoire(RELAIS, JSON.stringify({ debut: debut, vu: Date.now() })); }
    // Prêt avant la fin de l'introduction : à la première ouverture de l'onglet elle s'achève à son rythme (moins de deux
    // secondes en tout) ; ensuite, en accéléré (moins d'une demi-seconde), sans coupure ni attente.
    function fin(quand) {
      if (sorti) return; sorti = true;
      reste = calme() ? 0 : INTRO - (Date.now() - debut);
      var vue = memoire(VUE); memoire(VUE, '1');
      if (reste > 60 && vue && el.getAnimations) { var k = Math.max(1, reste / 440); el.getAnimations({ subtree: true }).forEach(function (a) { try { a.updatePlaybackRate(k); } catch (e) {} }); reste = reste / k; }
      setTimeout(quand, Math.max(0, reste));
    }
    return { el: el, progres: progres, inconnu: inconnu, relayer: relayer, fin: fin };
  }

  // Écran complet posé par-dessus la page qu'on quitte (connexion réussie, langue changée) ou qui attend le serveur.
  // Il est relayé à la page suivante au moment du départ.
  function plein(texte) {
    var hote = document.createElement('div');
    hote.id = 'splash'; hote.className = 'arrive'; document.body.appendChild(hote);
    var vue = complet(hote); vue.inconnu(texte || mot('zone'));
    window.addEventListener('pagehide', vue.relayer);
    return vue;
  }
  // Garde l'écran d'ouverture dans le navigateur (server/src/ouverture.js) : le CRM s'ouvre sur son chargement même
  // quand l'hébergeur doit d'abord réveiller le serveur.
  function garder() {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
    function inscrire() { navigator.serviceWorker.register('/sw.js').catch(function () { /* refusé par le navigateur : le CRM marche sans */ }); }
    if (document.readyState === 'complete') inscrire(); else window.addEventListener('load', inscrire);
  }

  /* Démarrage : trois étapes réelles. Les scripts comptent pour 70 % (au poids de chacun), les données pour 22 %,
     l'affichage pour le reste. Le pourcentage affiché est donc toujours du travail vraiment terminé. */
  var demarrage = (function () {
    var hote = document.getElementById('splash'), total = 0, lu = 0, vue = null, parti = false, rang = 0;
    if (hote) { vue = complet(hote); vue.inconnu(mot('modules')); }
    function sortir() {
      if (!hote || parti) return; parti = true;
      vue.fin(function () { hote.classList.add('hide'); setTimeout(function () { hote.remove(); }, 340); });
    }
    // Une erreur au démarrage ne doit jamais laisser le chargement en travers de la page.
    setTimeout(sortir, 25000);
    // Les étapes peuvent se croiser (données déjà là, dernier script encore en route) : l'affichage ne recule jamais.
    function etape(n, v, t) { if (!vue || n < rang) return; rang = n; vue.progres(v, t); }
    return {
      attendu: function (poids) { total = poids; },
      charge: function (poids) { lu += poids; if (total) etape(1, .7 * Math.min(1, lu / total), mot('modules')); },
      donnees: function () { etape(2, .7, mot('donnees')); },
      recues: function () { etape(3, .92, mot('affichage')); },
      pret: function () { etape(4, 1, mot('pret')); sortir(); }
    };
  })();

  window.BlackStartLoader = { dessin: dessin, mini: mini, zone: zone, complet: complet, plein: plein, garder: garder, mot: mot, demarrage: demarrage };
})();
