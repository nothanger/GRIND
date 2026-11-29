# Living Companion — intégration locale à valider

Branche : `feat/living-companion`. Aucune publication, aucun push ni fusion vers main autorisé pour ce prototype. Validation technique et artistique du manager requise avant toute production.

## Analyse du kit

Le README original est conservé dans `KIT-README.md`. Le moteur TypeScript et les deux PNG sont copiés **octet pour octet** ; aucun GIF ni personnage généré. `write.png` : RGBA 1260×1244, 16 cellules 315×311, 80 ms/image. `mobile-prototype.png` : RGBA 640×352, cellules 80×88 ; marche 0–7, lecture 8–11, boisson 12–17, repos 18–21, victoire 22–27. Ces poses restent provisoires et doivent être remplacées par les animations artistiques définitives avant publication.

La démo autonome originale est extraite dans `.companion-kit/` (ignoré de Git). Ses 11 assertions et ses contrôles Canvas Chromium passent : marche, lecture, boisson, gel, absence d’erreur JS et de réseau HTTP. Le chrono de la démo n’a pas été repris dans l’application.

## Architecture et isolation

`LivingCompanion` est monté une fois dans le layout authentifié, en dehors de l’Outlet. Son moteur reste en mémoire entre les cinq routes ; il est détruit à la déconnexion, sans persistance de données privées dans un nouveau stockage navigateur. Un reload reconstruit le compagnon à partir de la session existante, sans déplacer ni modifier cette session.

La projection `CompanionPresentation` lit uniquement les états des sessions déjà chargées : active → focus, paused → pause, aucune ouverte → idle. Une transition observée vers completed déclenche une seule célébration ; une ancienne session terminée au montage ou une annulation ne la déclenche pas. Aucun appel RPC, accès au registre, calcul de solde ou écriture de session dans ces modules.

L’atelier Canvas est une zone de circulation réservée, dans le flux du document. Le personnage se déplace uniquement entre les stations du moteur ; il ne traverse pas les formulaires, n’intercepte pas les clics et ne couvre pas les contrôles. La géométrie est réévaluée aux changements de route, aux redimensionnements et à la rotation.

## Rendu et Safari/iPad

requestAnimationFrame pour le mouvement ; cadence des sprites et décisions indépendante, sans accélération ×12 en application. Fonds statiques pré-rendus dans deux petits Canvas HTML ; aucun OffscreenCanvas requis, aucun setState React à chaque image. Peinture seulement lors d’un mouvement ou d’un changement de cellule. PNG chargés une seule fois par montage, validation des dimensions, lissage désactivé, DPR plafonné à 2.

Arrêt réel du RAF hors écran, quand document.hidden, sur pagehide et au démontage ; reprise sans rattrapage du temps caché, compatible avec le retour de page Safari. prefers-reduced-motion arrête le RAF et conserve une pose fixe ; ce réglage ne suspend jamais le chronomètre de focus. Les observers, listeners et RAF sont nettoyés. Une erreur de chargement affiche un état non bloquant ; les quêtes restent utilisables.

## Reproduction

Sous Node 22 :

```sh
npm run lint
npm test
npm run build
npm run test:e2e
npx playwright test --config playwright.companion.config.ts --project=ipad-chromium
```

Les E2E utilisent uniquement le backend HTTP mocké existant, jamais le compte réel. Vérifications : instance conservée entre routes, DPR/netteté, rotation, états focus/pause/fin, indépendance du chrono, réduction des mouvements, arrêt/reprise caché et hors écran, démontage, atlas absent et flux métier existants.

WebKit est téléchargé, mais l’hôte Arch Linux ne dispose pas des dépendances du binaire Ubuntu de Playwright. Ne pas considérer WebKit ou Safari physique comme validés. Sur un hôte Playwright compatible, installer les prérequis puis exécuter :

```sh
npx playwright install-deps webkit
npx playwright install webkit
npx playwright test --config playwright.companion.config.ts --project=ipad-webkit
```

Sur un iPad réel, Safari puis PWA : vérifier portrait/paysage, tactile, scroll, navigation, arrière-plan/retour, mouvement réduit, absence de saut du chrono réel et consommation mémoire. Cette recette et le remplacement artistique des poses mobiles restent des prérequis à la validation du manager.
