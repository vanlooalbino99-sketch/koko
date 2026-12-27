# Blackstart AI — CRM

CRM de prospection : file d'appels, agenda, prospects, **générateur de vrais leads** (base officielle Sirene, un lot neuf à chaque fois), pipeline, devis et factures, paiements, tableau de bord,
rapports avec courbes de tendance et **suivi de niche** (client idéal), **carte des clients sur une planète 3D**, **formations en motion design**, ambiances
animées (globe interactif), icônes du menu personnalisables.

Le projet fournit **deux façons de l'utiliser, à partir des mêmes sources** :

| | Version autonome | Version équipe (serveur) |
|---|---|---|
| Ce que c'est | Un seul fichier HTML | Un serveur Node.js qui sert le CRM |
| Données | Dans le navigateur, sur l'appareil | Sur le serveur (SQLite), partagées |
| Comptes | — | Administrateurs et membres |
| Travail à plusieurs | — | Synchronisation en direct, fusion des modifications simultanées |
| Sauvegardes | Export JSON manuel | 100 dernières versions, restauration en un clic |
| Ambiances, icônes | Pour ce navigateur | Partagées par l'équipe |

---

## Site internet de l'agence

Le dossier [`site/`](site/) contient le site vitrine (Next.js 15) : accueil, services, à propos, contact et prise
de rendez-vous. Les messages et les rendez-vous arrivent dans le CRM comme leads à rappeler, via
`/api/site` (clé `SITE_API_KEY`, voir la configuration). Détails dans [`site/README.md`](site/README.md).

---

## CRM métier de démonstration

Le dossier [`demos/`](demos/) contient trois CRM de démonstration prêts à montrer à un prospect, chacun dans un
seul fichier HTML qui s'ouvre sans installation ni connexion. Les données sont fictives et générées par rapport à
la date du jour, la marque (nom, couleur) se change dans Réglages, et « Réinitialiser la démo » remet tout à zéro.
[`demos/index.html`](demos/index.html) les présente côte à côte.

| Fichier | Secteur | Module phare |
|---|---|---|
| `demos/immobilier.html` | Agences immobilières | Rapprochement automatique biens ↔ acquéreurs, alertes fin de mandat |
| `demos/renovation.html` | Rénovation énergétique | Simulateur d'aides et reste à charge, relances de devis J+5 / J+12, planning |
| `demos/courtage.html` | Courtage assurance et crédit | Échéancier J-45, ventes croisées, conformité devoir de conseil |

Les barèmes d'aides de la démo rénovation sont des valeurs d'exemple, modifiables dans Réglages. `e2e/demos.test.js`
vérifie chaque démo dans Chromium : vues, pipeline, persistance, affichage à 390 px. Ajouter `?visite=0` à l'adresse
masque la visite guidée.

---

## Version autonome

`npm run build` produit `dist/Blackstart_CRM_App.html`, à ouvrir dans n'importe quel navigateur.
Les versions livrées sont aussi rangées dans [`versions/`](versions/), et chaque étiquette `v*` publie le fichier
dans les **Releases** GitHub.

## Version équipe

### Démarrage rapide

```bash
npm install
npm start            # http://localhost:3000
```

Au premier lancement, la page de connexion propose de **créer le compte administrateur**.
Il invite ensuite l'équipe dans **Réglages › Équipe & compte**.

### Sur Windows (CMD)

Prérequis : [Node.js LTS](https://nodejs.org/fr/download) (22.5 ou plus récent).

```bat
cd chemin\vers\koko
demarrer
```

`demarrer.cmd` (double-clic possible) vérifie Node.js, installe les dépendances la première fois, lance le serveur
et ouvre http://localhost:3000. Les données sont rangées dans le dossier `data\` du projet.
Équivalent manuel : `npm install` puis `npm start`.

### Avec Docker

```bash
docker compose up -d                  # construit l'image et garde les données dans un volume
# ou, avec l'image publiée par GitHub Actions :
docker run -d -p 3000:3000 -v blackstart-data:/data ghcr.io/vanlooalbino99-sketch/koko:latest
```

### Configuration

Variables d'environnement (voir [`.env.example`](.env.example)) :

| Variable | Rôle | Par défaut |
|---|---|---|
| `PORT` | Port HTTP | `3000` |
| `DATA_DIR` | Base SQLite (données, fichiers et images) | `./data` (`/data` dans Docker) |
| `TRUST_PROXY` | Nombre de proxys HTTPS devant le serveur (Nginx, Caddy, hébergeur) | désactivé |
| `COOKIE_SECURE` | `1` : cookies de session réservés au HTTPS | `0` |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Crée le premier administrateur au démarrage (déploiement sans écran) | — |
| `SITE_API_KEY` | Clé partagée avec le site internet (`site/`) pour déposer contacts et rendez-vous dans le CRM | désactivé |
| `SITE_TIMEZONE` | Fuseau des dates de rappel créées par le site | `Europe/Paris` |
| `SUPABASE_DB_URL` | Base PostgreSQL de Supabase (adresse « Session pooler ») à la place de SQLite | SQLite |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Mots de passe vérifiés par Supabase Auth (sinon par le serveur) | désactivé |
| `COPIER_SQLITE` | `1` : au premier démarrage sur Supabase, recopie la base SQLite de `DATA_DIR` (seulement si Supabase n'a aucun compte) | `0` |

### Déploiement

N'importe quel hébergement qui fait tourner une image Docker **avec un disque persistant** monté sur `/data` :
un VPS (Docker Compose + Caddy ou Nginx pour le HTTPS), Railway, Fly.io, Render (avec disque)…
Derrière un proxy HTTPS, mettre `TRUST_PROXY=1` et `COOKIE_SECURE=1`.

**Render, en un clic** : le fichier [`render.yaml`](render.yaml) décrit le service (image Docker, région Francfort,
disque de 1 Go sur `/data`, contrôle `/healthz`, HTTPS). Ouvrir
<https://render.com/deploy?repo=https://github.com/vanlooalbino99-sketch/koko/tree/claude/crm-connexion-verre>,
se connecter à Render avec GitHub, puis remplir les valeurs demandées : `ADMIN_EMAIL` et `ADMIN_PASSWORD` (premier
administrateur) et, pour la voix off de la Formation et les voix réalistes des Simulations IA, `ELEVENLABS_API_KEY`
(une clé collée dans le CRM passe avant elle). Ces valeurs restent dans Render, jamais dans le dépôt. Le disque
demande l'offre payante « Starter » : sans disque, les données seraient perdues à chaque redémarrage. Le script de
démarrage de l'image rend le disque au compte `node`, sous lequel tourne le serveur.

### Supabase (base de données et comptes)

Le serveur reste sur Railway ; avec `SUPABASE_DB_URL`, toutes les données passent dans PostgreSQL chez Supabase
(mêmes tables que SQLite, sécurité au niveau des lignes activée sans règle : seul le serveur y accède).
Avec `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`, chaque membre a un compte Supabase Auth : les anciens comptes
y sont recopiés à leur première connexion, sans changer de mot de passe. Les images d'ambiance sont dans la base elles aussi :
un hébergement sans disque ne les efface plus à chaque redémarrage.

- Copier une base existante : `COPIER_SQLITE=1` au premier démarrage, ou
  `SUPABASE_DB_URL=… node scripts/copie-vers-supabase.mjs data/blackstart.db` (le fichier SQLite n'est pas modifié).
- Tests sur PostgreSQL : `BS_TEST_PG=postgres://… npm test` (une base neuve par fichier de tests).

### Sauvegardes

- Dans l'application : **Réglages › Équipe & compte › Sauvegardes** (administrateurs) liste les 100 dernières
  versions des données et les restaure.
- Sur le serveur : tout est dans `DATA_DIR` (`blackstart.db`, et la clé de chiffrement `mail.key` si `MAIL_SECRET` n'est
  pas défini). Pour une copie à chaud :
  `sqlite3 data/blackstart.db ".backup sauvegarde.db"`, ou arrêter le conteneur et copier le volume.

---

## Comment ça marche

```
app/                      Le CRM (navigateur), découpé en fichiers
  index.html              Coquille : chaque <script src> / <link> marqué data-inline est intégré au build
  core/app.min.js         Interface principale (Preact, déjà compilée)
  core/pre-theme.js       Thème appliqué avant l'affichage (pas de flash)
  modules/bs-formation.js Formations en motion design : lecteur, chapitres, voix off, quiz, certificat
  modules/bs-globe.js     Globe 3D interactif (canevas) et annuaire hors ligne des villes
  modules/bs-carte-map.js Carte de « Carte clients » et de « Visiteurs en direct » (plan, satellite, globe), la même dans
                          les trois versions ; contours et villes : scripts/gen-carte-geo.mjs et gen-carte-villes.mjs
  modules/bs-carte.js     Rubrique « Carte clients » : clients et prospects sur la planète, activité en direct
  modules/bs-serveur.js   Version équipe : synchronisation + Réglages › Équipe & compte
  modules/bs-ambiance.js  Images d'ambiance animées, mode immersion
  modules/bs-galerie.js   Galerie d'ambiances dessinées dans le navigateur
  modules/bs-anim.js      Apparition animée des graphiques, mode présentation
  modules/bs-tendance.js  Courbes de tendance des graphiques en barres
  modules/bs-icones*.js   Icônes du menu (≈ 1 000 icônes, styles, couleurs) ; bs-icones-avant.js : celles d'avant la refonte,
                          au choix dans Réglages › Apparence (tracés dans icones/pleines*.js, images dans verre/v1).
                          La version violette a les siennes, fixes
  modules/bs-reglement.js Règlement des devis et factures, QR codes
  modules/bs-saisie.js    Redessine une page sans effacer ce qu'on est en train de taper
  modules/bs-messages.js  Messagerie d'équipe (v5.10) : Messages, Groupes et Visio (WebRTC, signalisation par le serveur)
  modules/bs-aujourdhui.js Page « Aujourd'hui » : chiffres du jour, Mes prospects (score IA), performance, activités
  modules/bs-assistants.js Équipe d'assistants IA (Claude) : assistant de l'équipe, CEO, VP Sales, Production…
  modules/bs-automatisations.js Rubrique Automatisations : règles automatiques (tâches, relances, check-lists) et historique
  modules/bs-version.js   Réglages › Apparence : passer d'une version à l'autre (actuelle, classique, violette)
  styles/*.css            Styles ; jetons.css : toutes les couleurs, en clair et en sombre
classique/                Version classique : l'apparence d'avant la refonte de décembre 2026. Seulement ses propres fichiers,
                          le reste vient de app/. Même serveur, mêmes données ; choisie par le cookie bs_version
violette/                 Version violette : menu sombre, boutons violets, entonnoir en ruban, et rien qui change au survol. Rangée
                          comme classique/ : seulement ses propres fichiers, le reste vient de app/
docs/                     Système de design : variables, versions, icônes (systeme-de-design.md)
scripts/build.mjs         Assemble app/ en un seul fichier HTML
server/src/               Serveur Express
  app.js                  Routes, page de connexion, CRM servi avec sa configuration
  auth.js                 Mots de passe (scrypt), sessions, CSRF, limitation des essais
  db.js                   SQLite (node:sqlite) et migrations
  merge.js                Fusion à trois voies des données
  routes/                 auth, users, data, ambiance, formation, site (passerelle du site internet), chat (messagerie, flux temps réel, visio), ia (Claude)
  assistants.js           Assistants IA : rôle, 6 compétences métier chacun (méthode, consigne), accès membre par membre
server/test/              Tests de l'API et de la fusion (node --test)
e2e/                      Tests de bout en bout dans Chromium (serveur à deux sessions, CRM de démonstration)
demos/                    CRM métier de démonstration (immobilier, rénovation, courtage), un fichier chacun
site/                     Site internet de l'agence (Next.js 15), relié au CRM
legacy/                   Sources des versions 3 et 4 (historique)
versions/                 Fichiers HTML livrés
```

**Synchronisation.** Le serveur injecte `window.BS_SERVER` dans la page ; `bs-serveur.js` fournit alors
`window.storage`, que l'interface utilise à la place du stockage du navigateur. Chaque enregistrement part en
arrière-plan avec la version sur laquelle il s'appuie. Si quelqu'un a enregistré entre-temps, le serveur fusionne
(`server/src/merge.js`) : prospects, devis, factures, tâches et historiques sont fusionnés élément par élément puis
champ par champ ; rien n'est perdu quand une même fiche est supprimée d'un côté et modifiée de l'autre. Les
modifications des collègues arrivent toutes seules (vérification toutes les 20 s et au retour sur l'onglet).
Hors connexion, les modifications attendent dans le navigateur et partent au retour du réseau.
Si la page se ferme avant la réponse du serveur, l'empreinte de cet envoi part avec le suivant : le serveur sait que la
suite part de là, et rien ne se perd ni ne revient.

**Sécurité.** Mots de passe hachés avec scrypt ; session dans un cookie `HttpOnly` / `SameSite=Lax` (seule son
empreinte est en base) ; toute écriture sur l'API exige l'en-tête `X-Requested-With: blackstart` (protection CSRF) ;
10 essais de connexion par quart d'heure ; seuls les administrateurs gèrent l'équipe, les ambiances, les icônes et
les restaurations.

## Développement

```bash
npm run dev        # serveur qui ré-assemble app/ à chaque chargement de page
npm run build      # dist/Blackstart_CRM_App.html
npm test           # API et fusion
npm run test:e2e   # navigateur (installer d'abord : npx playwright install chromium)
npm run chargeur   # redessine le chargement animé (courbe, flèche, nom) après un changement de géométrie
```

**Chargement animé** (`app/core/chargeur.js`, `app/styles/chargeur.css`, `window.BlackStartLoader`). Une page qui attend
affiche `BlackStartLoader.zone('Chargement des mails…')`, un bouton au travail `BlackStartLoader.mini('Envoi…')`. À
l'ouverture, le pourcentage suit le vrai travail : scripts lus (70 %), données reçues (22 %), écran affiché. Quand la
durée est inconnue, aucun chiffre n'est montré. Si l'hébergeur a endormi le serveur, le service worker
(`app/core/sw.js`) affiche ce même chargement (`/ouverture`) dès la deuxième visite, puis le CRM s'ouvre seul.

`app/core/app.min.js` est du code compilé (ses sources ne sont pas dans ce dépôt) : les nouveautés s'ajoutent de
préférence dans `app/modules/`, branchées sur les points d'accroche prévus (`window.bsAmbiance`, `window.bsIcones`,
`window.bsTendance`, `window.bsEquipe`…).

## GitHub

- **CI** (`.github/workflows/ci.yml`) : à chaque push, build, tests de l'API et test de bout en bout ;
  le fichier HTML autonome est joint au résultat.
- **Publication** (`.github/workflows/release.yml`) : image Docker sur `ghcr.io/vanlooalbino99-sketch/koko` à chaque
  push sur la branche par défaut ; pour une étiquette `v5.6.5` par exemple, une Release avec le fichier HTML.
- Les workflows s'activent une fois arrivés sur la branche par défaut du dépôt.

## Versions

- **5.8.0** — Carte clients : planète 3D animée qui tourne, se manipule à la souris (élan, zoom), montre clients et
  prospects par ville, arcs depuis le siège, activité récente en direct ; localisation hors ligne (villes, codes
  postaux) et OpenStreetMap à la demande. L'ambiance « Globe connecté » devient un vrai globe 3D (immersion : à la
  souris). Formations : progression enregistrée par compte et suivi de l'équipe (version serveur).
- **5.7.0** — Formations en motion design (7 modules animés, lecteur, voix off, quiz, certificat). Logo retiré.
- **5.6.5** — Projet full-stack : serveur d'équipe (comptes, synchronisation, fusion, sauvegardes, ambiances
  partagées), Docker, CI GitHub. Couleurs des icônes du menu (personnalisée, par rubrique). Menu blanc en mode sombre.
- **5.6.4** — Courbes de tendance (graphiques plats), images d'ambiance animées.
- **5.6.3** — Graphiques plats (retrait des colonnes 3D).
- **4 / 3 Premium** — voir `legacy/` et `versions/`.
