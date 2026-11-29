# Design GRIND
Figma : https://www.figma.com/design/i91P6EvFSlU9b5V11B7EdO
Vue 1:57; Accueil 1:60; Quêtes 1:128; Notes 1:184; Boutique 1:233; Profil 1:288; composants 1:15. L'illustration de concept dans reference/ est une direction artistique, pas un écran à utiliser comme fond raster. Le design Figma éditable est la référence de structure; implémenter avec HTML/CSS et SVG originaux. Aucune utilisation de marque ou assets Habitica. Si MCP Figma indisponible, ne pas bloquer: ci-dessous contient toutes les directives essentielles. Ne pas récupérer les cinq écrans un par un si la vue suffit.

## Tokens CSS
--bg #201735; --panel #312448; --raised #493365; --line #69528A; --gold #FFD477; --white #FAF3FF; --muted #BEAED5; --green #79DBA7; --paper #F5E3C3; --ink #372742; --purple #A87AF0; --dark #160F29. Rouge accessible #FF9A9A (erreurs, pas de honte). Font Inter ou fallback système sans fetch réseau; titres 28/34 bold, section 18/24 bold, corps 14/20, caption 12/16; timer 60–68 tabular-nums. Rayons 8–12; grille 4/8/12/16/24. Contraste clair; gold sur fonds sombres et ink sur parchemin. Boutons dorés/violets avec bordure supérieure 3 px gold; cible 44+ px. Pas de néons ni glassmorphism excessifs. Avatar SVG pixels nets, paysage de quête SVG local. Lucide SVG pour navigation si package déjà utilisé, sinon SVG maison simples. Préférer icônes et labels accessibles aux emojis. Animation XP courte CSS, respecter prefers-reduced-motion.

## Layout mobile (390 × 844 référence, responsive)
Marge 24 px (16 sur petits appareils), gaps 12–16. Entête « GRIND / SAISON I » 11 gold; titre 28; sous-titre muted. Navigation fixe basse 76 px + safe-area, 5 onglets, accent gold sur actif. Scroll vertical sans contenu masqué. Desktop >=768: max-width ~1120, grille 2 colonnes si logique, pas de téléphone dessiné autour de l'app.
- Accueil: carte avatar/XP, 2 cartes solde + gains, quêtes parchemin, moyenne et barre objectif, CTA focus, dernières transactions.
- Quête: paysage pixel, minuteur large, matière/tâche, bouton start/pause, butin affiché estimé, fin avec preuve. Minuteur ne doit pas dépendre du nombre de ticks.
- Notes: carte moyenne, CTA ajouter, liste résultats, priorité (matière avec plus faible moyenne, ou aucun conseil si pas de notes).
- Boutique: bourse en haut, cartes récompenses avec pictogramme/prix, confirmation et ticket; rappel que loisir de base gratuit.
- Profil: avatar, rang et barre XP, solde, statistiques, historique, déconnexion.

États vides: « Aucune note », « Première quête à accomplir », « Aucun mouvement ». Les 340 G, 1240 XP, 14,2 et autres valeurs Figma sont FICTIFS, jamais injectés dans les données réelles. Moyenne vers objectif = min(100, moyenne/15*100), avec label explicite. Les formulaires et états d'erreur non dessinés dans Figma utilisent les mêmes tokens. Ne pas copier les coquilles du concept.
