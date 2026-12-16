---
name: blackstart-prospect-hyper-realiste
description: Rendre le prospect vocal de BlackStart AI Closer Pro (sales/) hyper réaliste (voix, accent, comportement, mémoire, visage). À utiliser pour toute demande sur le prospect IA, sa voix, son accent, son avatar ou ses réactions pendant l'appel.
---

# Prospect hyper réaliste (BlackStart AI Closer Pro)

Le prospect vocal doit passer pour une vraie personne au téléphone : une voix de sa langue et de son pays, une
façon de penser, une humeur qui bouge, des souvenirs des appels précédents et un visage qui correspond à son métier.
L'appli vit dans `sales/` (Next.js 15, React 19, TypeScript, drizzle, ElevenLabs Agents, Claude). Elle est
déployée sur Render, service `blackstart-sales`, à chaque fusion dans `claude/sales-intelligence`.

## Les cinq couches du réalisme

| Couche | Où | Règles |
|---|---|---|
| Voix et accent | `lib/voice/voices.ts`, `assign.ts`, `catalog.ts`, `library.ts`, `place.ts` | Une voix par prospect, attribuée une fois puis gardée (table `prospect_voices`, clé `prospectKey`), la moins utilisée d'abord. Le genre vient du prénom (`gender.ts`). Les voix possibles : celles du compte ElevenLabs (My Voices) seulement. ElevenLabs refuse pour un agent une voix de la bibliothèque absente du compte (« voice_not_found ») et une voix à modération en direct (« voice_live_moderated_not_allowed », drapeau `moderated` lu dans `sharing`) : vu en production le 7 décembre 2026. Les 28 voix natives de `library.ts` sont la liste des voix à ajouter au compte (même identifiant une fois ajoutées) ; elles n'entrent dans le choix que si `ELEVENLABS_LIBRARY_VOICES=on`. Un francophone prend une voix qui parle français nativement : les voix toutes faites d'ElevenLabs sont anglaises et, même « vérifiées fr-FR », elles parlent avec un accent entendu comme québécois (`frenchVariant`). Un anglophone ne prend jamais une voix française. Puis l'accent du pays (`place.ts`, lu dans la société et le profil public) : Dakar, Abidjan, Douala → français d'Afrique ; Lagos → Nigeria ; Nairobi → Kenya ; Accra → Ghana ; Paris ou Londres → accent par défaut. Toute voix refusée par ElevenLabs est écartée 6 heures (`refused.ts`), le prospect prend la suivante (un seul essai par voix, pas les 4 configurations), puis la voix par défaut d'ElevenLabs après 3 refus : l'appel n'échoue jamais à cause d'une voix. Une voix de la bibliothèque refusée coupe toute la bibliothèque. Liste du compte pas encore lue (délai dépassé au démarrage) : `partial`, une voix du compte déjà attribuée reste, un prospect sans pays garde la voix par défaut de sa langue. |
| Esprit | `lib/voice/agent-config.ts` (consigne v6) | Personnalité, langage (`manners` : poli → insultant) et 3 comportements au plus (`traits`). Le prospect a une vie, réfléchit à voix haute, calcule de tête, pose ses propres questions, répond parfois à côté et décide comme un humain. `HARD_LIMITS` toujours actifs : jamais d'insulte sur l'origine, la religion ou le genre, jamais de menace. |
| Tours de parole | `agent-config.ts` (réglages « extras ») | « Euh… » après 1,5 s de silence du modèle (`soft_timeout_config`), les « oui », « d'accord » du vendeur ne le coupent pas (`interruption_ignore_terms`), phrases courtes de téléphone. Voix expressive `eleven_v4_turbo` avec balises d'émotion (`emotion.ts`), repli sur la voix rapide sans balises. Début d'appel jamais identique (`opening.ts`) : phrase pour décrocher tirée à chaque appel (surcharge `first_message`) et moment où le téléphone sonne (variable `{{call_moment}}`), dans un ordre propre au vendeur et au scénario, sans répétition ; première réaction sans « C'est à quel sujet ? » par défaut. |
| Mémoire | `lib/simulations/memory.ts` | Les 3 derniers appels du même vendeur, souvenirs qui s'estompent, colère et promesses retenues, oubli après un an, « Repartir de zéro ». Passée à l'ouverture de l'appel par la variable `{{prospect_memory}}`, jamais écrite dans la consigne (un seul agent sert tous les vendeurs d'une version de scénario). |
| Visage | `lib/avatars/*` (`faces.ts`, `personas.ts`, `assign.ts`, `prospect.ts`), `public/faces/hd1/`, `public/faces/hd1-160/`, `public/faces/v1/`, `components/avatars/*`, `components/vox/vox-screen.tsx` | 64 photos HD des 4 personas du propriétaire (15 décembre 2026 : The Friendly Buyer, The Skeptic, The Busy CEO, The Negotiator ; 16 chacun, n° 1001 à 1064, 480 px et 160 px, découpées par `scripts/faces/crop-hd.py`), puis 540 vraies photos (WebP 160 px, tirées de la mosaïque envoyée par le propriétaire le 10 décembre 2026, provenance dans `scripts/faces/`), toutes classées par genre, âge et teint. La personnalité de la fiche choisit le persona (`personas.ts` : ouvert et indécis → Friendly Buyer ; sceptique et fidèle à un concurrent → Skeptic ; pressé → Busy CEO ; sensible au prix et analytique → Negotiator) ; à âge égal, les photos HD du persona passent avant celles des personas voisins, puis la mosaïque. Jamais de sourire pour un sceptique ni de téléphone pour un prospect qui n'est pas pressé. Une photo par prospect, attribuée une fois puis gardée (table `prospect_faces`, même clé que la voix, avec l'organisation du scénario ; null : catalogue). Choix (`assign.ts`) : d'abord une photo que personne ne voit déjà chez les mêmes personnes (catalogue + organisation), puis la plus juste, puis la moins utilisée sur la plateforme : une équipe ne voit jamais deux fois la même photo tant qu'il en reste une libre. Genre d'après le prénom, âge d'après le poste (stagiaire : jeune ; directeur : adulte ou senior), peau foncée quand le lieu est en Afrique subsaharienne (`place.ts`, comme l'accent), jamais une autre pour lui ; les autres prospects prennent d'abord les teints clairs et moyens, car la mosaïque n'a que 27 visages à peau foncée (13 hommes, 14 femmes). Une photo choisie dans le scénario (`prospect.faceId`) passe avant ; l'ancien `avatarId` (visages dessinés, retirés) ne garde plus que le genre. Pendant l'appel, un halo suit la voix, teinté par le ton de la dernière réplique ; rien au repos, halo fixe si l'utilisateur réduit les animations. Une photo s'affiche toujours en cercle parfait de la taille demandée (`ProspectAvatar` fixe largeur et hauteur en style : sinon une rangée flex l'étire en ovale). Nouvelle série de photos : nouveau dossier (`v2`, `hd2`), car les photos sont en cache un an ; changer les règles d'attribution des photos déjà données demande une migration qui vide `prospect_faces` (comme `0017_visages_personas.sql`). |

## Règles qui ne bougent pas

1. **Inspecter avant de changer** : lire la consigne, les tests (`tests/simulations.test.ts`,
   `tests/avatars.test.ts`) et l'écran d'appel. Ne jamais refaire une fonction qui marche.
2. **Les comportements cachés restent cachés.** `publicContent` retire `traits` et les faits cachés de ce que voit
   l'apprenant ; le visage, le brief et l'écran d'appel n'en disent pas plus. Seul le langage (insultant…) est
   annoncé avant l'appel.
3. **Changer la consigne = monter `PROMPT_TEMPLATE_VERSION`** : les agents ElevenLabs sont recréés au prochain
   appel. Seul `first_message` peut être surchargé depuis le navigateur.
4. **Pas d'animation en boucle au repos** (préférence du propriétaire) ; le mouvement du visage est réservé à
   l'appel en cours. Textes en noir foncé, tout passe par `lib/i18n/fr.ts` et `en.ts`.
5. **Les clés restent côté serveur** (`ELEVENLABS_API_KEY`, `ANTHROPIC_API_KEY`) : jamais dans le code client,
   un commit, un message ou la mémoire.
6. **Honnêteté** : ne jamais présenter une voix, une analyse ou une mémoire simulée comme réelle. Si ElevenLabs
   ou Claude manquent, l'écran le dit (`/api/health` indique `voice` et `analysis`).

## Leviers par ordre d'effet

1. **Voix natives** : seules les voix ajoutées au compte ElevenLabs (Voices › Library › « Add to my voices ») servent
   aux prospects ; elles entrent dans le choix au prochain appel (liste relue toutes les 10 minutes), sans
   déploiement, avec l'accent de leur pays. Avant d'en conseiller une, vérifier qu'elle n'a pas la modération en
   direct (refusée pour les agents). `library.ts` liste les voix natives à ajouter (France, Afrique francophone,
   Nigeria, Ghana, Kenya). Pour un nouveau pays, ajouter ses villes à `place.ts` et 2 voix par genre à `library.ts`
   (chercher avec le connecteur ElevenLabs : langue, accent, usage « conversational »).
2. **Crédit Claude** sur le compte de la clé `ANTHROPIC_API_KEY` : sans crédit, pas de rapport ni de souvenir écrit
   par Claude (« credit balance too low » dans le journal Render).
3. **Scénarios précis** : poste, société et lieu réels (ils choisissent l'âge et le teint de la photo et nourrissent la voix),
   personnalité, langage et 1 à 3 comportements.
4. **Consigne** : ajouter un comportement humain = une entrée dans `lib/domain.ts` (`TRAITS`), sa règle dans
   `agent-config.ts`, ses libellés fr/en, un test, et la version de consigne montée.

## Vérifier un champ ElevenLabs

Le proxy du conteneur bloque `api.elevenlabs.io` : lire les types du SDK avec
`npm pack @elevenlabs/elevenlabs-js`, puis `api/types/*.d.ts` et `serialization/types/*.js` (noms snake_case).

## Avant de livrer

1. Dans `sales/` : `rm -rf .next/types && npx tsc --noEmit -p .`, ESLint sur les fichiers touchés, `npm test`,
   `npm run build`.
2. Lancer l'appli en local (`ALLOW_LOCAL_DB=1 PGLITE_DIR=<dossier> INSECURE_COOKIES=1 BS_PREVIEW=1 npm start`) et
   faire des captures de l'écran d'appel au repos, en cours (`/preview/vox`) et sur mobile (390 px).
3. PR vers `claude/sales-intelligence`, CI verte, fusion : Render redéploie `blackstart-sales` (ne jamais créer
   de nouveau service). Contrôler ensuite le déploiement et le journal (`[voice] voix du compte`, erreurs d'analyse).
