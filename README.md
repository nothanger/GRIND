# GRIND V1

Application personnelle française : React 19, TypeScript strict, Vite, Tailwind 4, Supabase Auth/PostgreSQL. Cinq onglets, focus, notes, missions et tickets. Pas d’inscription publique. Références normatives dans `docs/`.

## Local

Node **22.x >=22.12**, npm. Si nécessaire dans cette session : `export PATH=/tmp/node-v22.16.0-linux-x64/bin:$PATH` (installation temporaire, à refaire après nettoyage de /tmp).

```sh
npm ci
cp -n .env.example .env.local
# Renseigner localement URL et publishable key ; ne jamais coller une clé privilégiée.
npm run dev
```

Le dépôt ignore `.env.local`, ses sauvegardes, `node_modules`, `dist` et `.vercel`. Sans configuration publique valide, l’écran de connexion explique les variables manquantes. Aucun compte de démonstration n’est créé. Le client refuse les clés secrètes/legacy service_role ; toute variable VITE est publique : ne jamais y placer un secret.

## Base locale et migrations

`supabase/migrations/20261129112031_grind_v1.sql` a été créée par CLI et contient le starter puis les RPC complètes. `schema-starter.sql` est conservé ; `rpc.sql` est la source complémentaire. **Installation neuve : appliquer toutes les migrations versionnées dans l’ordre, une fois.** Les deux fichiers starter/RPC sont des références V1 historiques, pas des scripts de mise à jour. Pour une base V1 déjà installée, appliquer seulement `supabase/migrations/20261129164241_progressive_school_pay.sql` : paliers 150/240 min, fractions exactes, aucun recalcul historique. Appliquer la migration serveur avant de publier l’interface correspondante. `grind_snapshot` fournit le registre entier et le solde agrégé ; achats et récompenses restent décidés en SQL, sous verrou par utilisateur. RLS interdit toute écriture directe. Request UUID persisté jusqu’à réponse certaine, rejouable avec contenu identique.

Avec Docker/Supabase CLI disponibles, dans un environnement local jetable :

```sh
npx supabase init
npx supabase start
npx supabase db reset --local
```

Ne pas utiliser ces commandes sur le projet distant. Pour reproduire les tests réalisés sans Docker (PostgreSQL 18 jetable ; émulation des rôles/Auth, pas de service HTTP Supabase) :

```sh
npm install --prefix /tmp/grind-sql --save-exact embedded-postgres@18.1.0-beta.15
GRIND_SQL_TOOLS=/tmp/grind-sql node supabase/tests/integration.mjs
```

Ces outils de test ne sont pas des dépendances de l’application. Port local dédié 55439 ; cluster neuf supprimé en fin de test. Les fixtures sont synthétiques, indépendantes du compte réel. Aucun identifiant distant accepté par ce runner. Le répertoire privé n’est pas exposé par l’API ; les helpers privilégiés vérifient `auth.uid()`, les wrappers publics sont SECURITY INVOKER. Ne pas exposer `grind_private` dans Supabase.

## Vérification

```sh
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Les E2E `grind-mocked.spec.ts` utilisent exclusivement `https://grind.test` intercepté : ils vérifient les interactions de l’interface, pas Auth/PostgREST réel. Les règles économiques/RLS/concurrence sont vérifiées séparément sur PostgreSQL. Le serveur E2E compile avec des variables publiques factices. Une compilation normale utilise votre `.env.local`. Les captures se trouvent dans `test-results` après exécution.

PWA : seuls HTML/JS/CSS/SVG/icônes publics sont précachés. Aucun cache Auth/API ni file d’attente économique. Hors ligne, actions désactivées ; reconnexion et retour au premier plan resynchronisent. Une mise à jour demande confirmation avant rechargement ; les quêtes restent stockées côté serveur. Le temps affiché est extrapolé depuis l’heure serveur, hors pauses, jamais source de paiement.

## Étapes manuelles, après autorisation

1. Tester Auth et PostgREST sur Supabase local : créer un utilisateur synthétique, renseigner les variables locales puis parcourir les cinq onglets ; ce service n’est pas installé dans l’environnement utilisé ici.
2. Relire la migration et les résultats SQL, puis seulement après accord explicite : `npx supabase link --project-ref otmukffhhktlebkooqja`, `npx supabase db push --dry-run`, vérifier la liste puis `npx supabase db push`. Ne pas mélanger SQL Editor et historique CLI.
3. Dans Supabase Auth, désactiver les inscriptions, créer/confirmer le compte personnel, activer email/password ; vérifier les advisors et les permissions de l’API. Ne partager aucun mot de passe.
4. Déployer seulement après validation : Vite, Node 22.x, `npm ci`, `npm run build`, sortie `dist`, deux variables publiques. `vercel.json` assure le rewrite SPA. Vérifier les liens profonds et installer via Safari « Ajouter à l’écran d’accueil ».

Les notes et le travail restent déclaratifs. GRIND garantit la cohérence comptable, pas la concentration réelle. Les loisirs de base, le repos et les besoins personnels restent gratuits.

Réforme économique : les tests de paliers, Paris/minuit, pause et rechargement sont inclus dans `npm run test:e2e`. Pour la recette tablette simulée Chromium/WebKit (navigateurs installés), exécuter `npm exec playwright -- test --config playwright.companion.config.ts`. Les résultats sur machine Linux ne remplacent pas un test sur iPad physique.

## Intégration facultative V1.2

Le module est livré sur branche dédiée, désactivé par défaut. Le contenu reste exclusivement privé et séparé du dépôt public. [Guide technique sans contenu éditorial](docs/NARRATIVE.md). Ne pas activer, importer de contenu distant ou lancer une Preview sans validation du manager.
