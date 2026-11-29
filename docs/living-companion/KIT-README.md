# GRIND Living Companion — prototype technique

Ouvrir `demo.html` dans un navigateur. Le fichier est autonome et ne communique avec aucun serveur. Mode accéléré ×12 pour observer les décisions rapidement ; la vitesse de marche et la cadence des images restent indépendantes. Le chronomètre est uniquement démonstratif.

## Fichiers
- `engine.ts` : moteur autonome, décisions pondérées, marche vers les destinations, états focus/pause/idle et célébration.
- `engine.js` : compilation ES2022.
- `engine.test.ts` : tests du moteur (`node --experimental-strip-types engine.test.ts`).
- `assets/write.png` : véritable atlas RGBA 1260 × 1244, 16 images de 315 × 311, 4 × 4, dans l'ordre validé, 80 ms/image.
- `assets/mobile-prototype.png` : atlas provisoire RGBA 640 × 352, cellules de 80 × 88, 8 colonnes. Index base zéro : marche 0–7, lecture 8–11, boisson 12–17, repos 18–21, victoire 22–27. Les poses non validées sont dessinées à partir du portrait original et doivent être remplacées avant production.
- `demo-template.html` : source du rendu Canvas et des contrôles ; les marqueurs ENGINE, WRITE_DATA, MOBILE_DATA sont remplacés dans la démo autonome.

## Intégration Codex
Créer une branche `feat/living-companion`, inspecter le layout et les états du minuteur réels. Réutiliser le moteur TypeScript, isoler le rendu dans un composant React monté une seule fois dans le layout authentifié. Copier les PNG dans `public/companion`. Utiliser requestAnimationFrame pour les déplacements, 12,5 images/s pour l'écriture, cadence indépendante pour les autres sprites, `imageSmoothingEnabled=false`, gestion de DPR, ResizeObserver, arrêt au démontage et quand document.hidden, mode réduit. Le rendu ne doit jamais intercepter les clics ni recouvrir les contrôles. Préférer des zones de circulation autorisées, réévaluer la géométrie à chaque changement de page et de taille. L'état reste persistant entre routes. Ne pas modifier Supabase, le registre G/XP, les sessions ou la sécurité. Ne jamais utiliser le chrono de démonstration comme source de vérité. Remplacer les poses provisoires par les assets artistiques définitifs avant publication. Exécuter lint, tests et build puis recette sur iPad Safari/PWA. Pas de push production avant validation artistique et technique.

Validation locale : compilation TypeScript stricte, tests de transitions/destinations, vérification de syntaxe JS. Test Chromium automatisé : écriture, déplacements, lecture, boisson, bouton de gel, aucune erreur JavaScript. Le test sur iPad réel et l'intégration au dépôt réel restent à faire.
