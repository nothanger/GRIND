# Intégration facultative — guide technique sans contenu éditorial

La branche dédiée contient uniquement du code, des migrations vides de contenu et des fixtures synthétiques. La source approuvée, les rapports, les scripts éditoriaux et les exports privés restent hors du dépôt public. Aucune copie dans public, src, les captures, les PR, les journaux ou les artefacts de build.

## Contrat

- Migration additive dans grind_private ; aucune modification des tables, politiques, RPC ou gains métier existants. Les références aux données scolaires ont des vérifications d’appartenance dans l’API et des gardes sur les tables privées.
- Toutes les lectures et écritures passent par deux wrappers SECURITY INVOKER, avec une seule fonction SECURITY DEFINER authentifiée, verrou utilisateur identique au registre existant, search_path vide et signatures autorisées explicites.
- RLS sans politique et absence de privilèges client sur les tables d’auteur, les sauvegardes et les journaux. Les helpers internes ne sont pas exécutables par les clients. Aucun endpoint de catalogue, d’énumération ou de lecture arbitraire de scène.
- Le serveur lit les XP officiels et conserve le déblocage acquis. Les références de présentation sont opaques. Aucun dictionnaire global, texte futur, titre non ouvert, variante non choisie ou information éditoriale ne quitte le serveur. Les étiquettes de dialogue sont calculées selon l’état antérieur à l’ouverture.
- Choix facultatifs, confirmation stable, fermeture avant un effet déjà révélé, ordre de lecture explicite. Les sauvegardes sont indépendantes des gains. Une réinitialisation invalide les anciennes réponses de lecture mais conserve l’idempotence des opérations de calendrier.
- Calendrier manuel en jours civils Europe/Paris, heure locale informative facultative ; aucun ordonnanceur de notifications. Liens explicites vers sessions admissibles et évaluations propriétaires. Une association multiple nécessite confirmation et ne multiplie ni temps total ni gains. Les corrections remplacent un résultat sans recréditer le registre.
- Le composant global est conservé entre les pages ; la lecture ne pilote pas le chronomètre. La réaction neutre du compagnon ne concerne que l’événement sélectionné hors session active. Aucun nouvel atlas ou système d’animation.
- Aucun cache de contenu : réponses RPC no-store, pas de chargement anticipé, pas de stockage narratif navigateur. Seuls les identifiants d’actions en attente sont conservés par utilisateur ; ils sont effacés à la déconnexion. Les captures de recette utilisent exclusivement des fixtures synthétiques.

## Import privé et activation

Le client et le serveur sont désactivés par défaut. Aucun contenu n’est livré dans la migration. L’import ne se fait qu’après autorisation du manager et vérification de l’instance cible ; l’activation est une étape distincte. Une nouvelle version de contenu ne remplace jamais silencieusement une version existante ; toute transition de sauvegardes doit être revue avant changement de source active.

Après application autorisée de la migration, préparer un fichier SQL privé **hors du dépôt**, dans un répertoire personnel protégé :

```sh
npm run narrative:prepare -- /chemin/prive/campaign.json /chemin/prive/import.private.sql 1
```

La commande ne contacte aucun service. Elle valide le format, calibre des seuils fixes à partir de la rémunération native (sans compter notes, bonus ou missions), vérifie les chemins et écrit avec permissions 0600. Le script produit vérifie RLS et ACL avant l’import et laisse la source désactivée. Ne jamais joindre ce script à la PR, le publier ni le journaliser. Les validations éditoriales privées doivent rester hors du dépôt. Aucun besoin de consultation du scénario par le joueur.

Avant activation, vérifier la migration, l’intégrité de l’historique, l’authentification et la confidentialité sur l’instance autorisée. L’activation client requiert VITE_NARRATIVE_ENABLED=true ; elle ne donne aucun droit sans activation serveur. Les previews de la branche confidentielle sont ignorées par défaut ; GRIND_NARRATIVE_PREVIEW_APPROVED=true autorise leur lancement après accord. Les autres branches gardent leur comportement de build existant ([configuration Vercel](https://vercel.com/docs/project-configuration/vercel-json)).

## Vérification reproductible

```sh
npm run lint
npm test
npm run build
GRIND_SQL_TOOLS=/tmp/grind-sql node supabase/tests/integration.mjs
npm run test:e2e
npm exec playwright -- test --config playwright.narrative.config.ts
npm exec playwright -- test --config playwright.companion.config.ts
```

Le runner SQL est exclusivement local et jetable. Il utilise des fixtures publiques synthétiques par défaut. Pour la validation privée, fournir GRIND_NARRATIVE_FIXTURE et, facultativement, GRIND_NARRATIVE_PROVISION vers des fichiers externes protégés ; aucun contenu n’est imprimé. Les erreurs éventuelles sont enregistrées hors du dépôt, dans un fichier privé.

Après le build, exécuter `GRIND_NARRATIVE_FIXTURE=/chemin/prive/campaign.json node scripts/check-narrative-boundary.mjs` pour contrôler les sources et artefacts contre la référence privée. Sans référence, le contrôle se limite à la structure. Le build n’émet pas de source maps.

Les mesures navigateur sont des observations locales sous Linux, avec appels HTTP simulés. WebKit Linux et les tailles iPad simulées ne certifient ni Safari sur iPad physique, ni la latence réseau en production. Une recette physique et une revue externe restent distinctes de ces tests.

Dans cette recette Linux, WebKit est lancé via GRIND_WEBKIT_EXECUTABLE (wrapper local avec bibliothèques de compatibilité hors dépôt). Sans cette variable, la configuration narrative exécute seulement les projets Chromium ; les navigateurs et dépendances système doivent être disponibles pour reproduire les mesures.
