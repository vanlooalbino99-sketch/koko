# Système de design du CRM

Les couleurs, les tailles, les rayons, les ombres et les durées sont des variables, rangées dans `styles/jetons.css`, en
clair et en sombre. Le reste de l'interface se sert de ces variables : pour changer une couleur, c'est là, une seule fois.

| Pour | Variables |
|---|---|
| Fonds | `--bg` (page), `--surface` (carte), `--surface-2`, `--surface-3` |
| Textes | `--titre`, `--text`, `--text-2`, `--text-3`, tous lisibles sur ces fonds (contraste AA) |
| Bordures et ombres | `--border`, `--border-2`, `--shadow-xs` à `--shadow-lg` |
| Couleur principale | `--accent`, `--accent-text` (en texte), `--accent-soft` (en fond), `--on-accent` (texte posé dessus) |
| Menu | `--menu-1` (fond), `--menu-texte`, `--menu-icone`, `--menu-accent` |
| Graphiques | `--g-1`, `--g-2`… pour les séries, `--flux-1` à `--flux-5` pour l'entonnoir |
| États | `--good`, `--warn`, `--bad`, `--info` |
| Tailles de texte | `--t-page`, `--t-valeur`, `--t-carte`, `--t-petit`, `--t-note` |
| Espaces et formes | `--pad`, `--row-pad`, `--ecart` (grille de 4 px), `--radius-sm` à `--radius-xl` |

Le thème « BlackStart » est ce fichier. Les autres thèmes de Réglages › Apparence écrivent leurs couleurs sur `<html>`.

Une icône se dessine avec `window.bsIcones.icon('nom', taille)` : une seule famille au trait (`app/modules/bs-icones-ui.js`,
générée par `scripts/icones/phosphor.mjs`).

## Les trois versions

| Version | Dossier | Couleur principale | Ce qui la distingue |
|---|---|---|---|
| Actuelle | `app/` | `#0468FF` | Menu clair, graphiques à plat, un personnage par rubrique |
| Classique | `classique/` | celle du thème choisi | L'apparence d'avant décembre 2026 : graphiques en verre, icônes 3D |
| Violette | `violette/` | `#6C4EF1` | Menu sombre, entonnoir en ruban, icônes fixes, rien ne change au survol |

- `classique/` et `violette/` ne contiennent que leurs propres fichiers : un fichier absent vient de `app/`
  (`scripts/build.mjs`). Une correction faite dans `app/` est donc à reporter si le même fichier existe dans ces dossiers.
- Les couleurs de la version violette sont dans `violette/styles/jetons.css`, ses écarts de style dans
  `violette/styles/violette.css`.
- Ses icônes de menu sont la liste `FIXES` de `app/modules/bs-icones.js` : les choix d'icônes des réglages valent pour les
  deux autres versions, et la version violette n'y touche pas.
- Chaque version garde son thème (couleurs, arrondis) : en changer dans l'une ne touche pas les autres. Le mode clair ou
  sombre, la police et la densité valent pour les trois.
- Aucun effet au survol dans la version violette : `violette/modules/bs-sans-survol.js` retire les règles `:hover` et
  `:active` de toutes les feuilles, y compris celles ajoutées plus tard.
- Une image d'ambiance (Réglages › Ambiance) ne rend pas le menu violet translucide : ses textes sont clairs, son fond
  reste sombre. En mode clair, le voile posé sur l'image y vaut au moins 95 %. Vérifier chaque version avec une image.
- Dans les trois versions, ce voile monte tout seul au-delà du réglage quand l'image gêne la lecture (`ajusterVoile` dans
  `bs-ambiance.js`) : le texte le plus pâle (`--text-3`) garde un contraste de 4,5 avec ses zones les plus gênantes.
