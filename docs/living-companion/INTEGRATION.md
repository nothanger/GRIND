# GRIND V1.1 — livraison de branche

Branche `feat/living-companion`, version 1.1.0. Aucune fusion vers main ni mise en production avant validation du manager.

## Réalisé

Compagnon Canvas global persistant dans le layout authentifié, zones autorisées issues du DOM, obstacles couvrant les textes/contrôles/chrono et trajets vérifiés pour toute l’enveloppe du personnage. En-tête réservé, marges accessibles sur grand écran et salle immersive ; il attend ou se masque si aucun passage sûr n’existe. Les changements de géométrie effacent immédiatement le calque ; réancrage masqué et fondu au retour, jamais traversée d’un contrôle. Les surfaces mobiles sont volontairement restreintes pour préserver la lecture et les interactions.

Machine à états avec transitions lever/asseoir/prendre/reposer, choix pondérés selon focus/pause/idle, mémoire des trois dernières activités, durées variables, délais, mode calme. Écriture/lecture très majoritaires en focus. Une fin observée de session déclenche une célébration sans appel économique.

Vue immersive activable sur /focus : même composant minuteur, mêmes handlers, mêmes timestamps serveur. Aucun deuxième comptage de session. Bureau, bibliothèque, eau, repos, lumière douce. Objets portés retirés du décor pendant leur utilisation. Réglages locaux non sensibles : activation, taille, calme, image fixe et immersion ; prefers-reduced-motion prioritaire, fallback statique si atlas absent.

RAF séparé des cadences de sprites, DPR ≤2, pixels nets, fonds statiques pré-rendus, régions sales, absence de setState par image, suspension quand caché/pagehide et reprise sans rattrapage. Observers/listeners/RAF nettoyés. Le moteur et les services métier restent indépendants.

## Art

Atlas original write.png conservé octet pour octet, 16 images de 315×311 à 80 ms. Figma 7:132 annonce un autre atlas non présent dans le fichier ; aucun remplacement de l’écriture validée ni nouvelle trajectoire de plume n’a été fabriqué.

Deux nouvelles planches générées avec image_gen à partir du personnage existant, normalisées en cellules 96×112, point de pieds (48,104), échelle constante. Métadonnées dans src/features/companion/animations.ts et public/companion/animations.json. Les 15 nouvelles séquences couvrent idle, walk, sit_down, stand_up, pick_up_book, read, put_down_book, pick_up_cup, drink, put_down_cup, stretch, rest, sleep, celebrate et observe. Ce sont des **candidates artistiques**, pas des assets annoncés définitifs. Validation d’identité/continuité requise du manager. Les prototypes mobiles du kit sont retirés du runtime et conservés uniquement comme source de comparaison. L’écriture reste liée à certains accessoires dans l’original ; séparation partielle assumée pour ne pas retoucher cette animation.

Sources, prompts exacts et rapports de normalisation : art-source/. Planche animée publique de recette sans compte : /companion/review.html. Captures et vidéos synthétiques : media/.

## Résultats et réserves

Lint et build réussis ; 60 tests unitaires, dont 24 h de moteur simulées ; 28 E2E mobile/desktop ; première matrice iPad Chromium/WebKit 12/12 ; 203 contrôles SQL locaux. Une seconde matrice après raffinements a passé 11/12 : stress WebKit 25 routes interrompu à 30 s ; délai porté à 60 s, relance finale non effectuée à la demande de pousser immédiatement. Les derniers raffinements ne sont donc pas présentés comme intégralement recettés.

Tas JavaScript Chromium : delta observé +875612 octets après 25 routes et GC forcé dans la première matrice ; pas de mesure de tas WebKit. Coût JS maximal de frame observé 2,1 ms Chromium / 3 ms WebKit dans ce scénario ; ces nombres excluent le rendu GPU et ne prouvent ni absence absolue de fuite ni 60 FPS sur iPad. Les intervalles RAF ont subi des pauses de navigation/automatisation. Ne pas transposer ces mesures à un appareil réel.

WebKit utilise des bibliothèques locales isolées sur cet hôte Arch ; aucune dépendance applicative ajoutée. Sur un hôte Playwright compatible :

```sh
npm ci
npx playwright install chromium webkit
npx playwright install-deps webkit
npm run lint
npm test
npm run build
npm run test:e2e
npx playwright test --config playwright.companion.config.ts
GRIND_SQL_TOOLS=/tmp/grind-sql node supabase/tests/integration.mjs
```

Le runner SQL nécessite l’outil PostgreSQL jetable décrit dans le README racine. Sur cet hôte uniquement, GRIND_WEBKIT_EXECUTABLE peut désigner le wrapper local ignoré de Git. Aucun accès Supabase distant utilisé pendant les tests, les E2E utilisent le mock explicite existant.

## Avant production — NO-GO

Approuver ou corriger les 15 candidates artistiques, terminer la passe finale navigateur et le contrôle du cache après mise à jour PWA, puis effectuer sur iPad physique Safari et PWA : portrait/paysage, clavier tactile, rotations, scroll/navigation, longue session, arrière-plan/retour, mouvement réduit, mémoire/CPU/chauffe/batterie et cadence réelle. Aucun 60 FPS matériel n’est revendiqué. Vérifier aussi la Preview sans utiliser les données personnelles pour les écritures de recette. Seul le manager autorise la fusion et la production.
