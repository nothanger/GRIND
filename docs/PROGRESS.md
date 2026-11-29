# Suivi
- [x] A — Socle Vite/React/TS strict, Tailwind, Router, client Supabase, PWA et scripts. Test initial (1), lint et build réussis sous Node 22.16.0. Audit des dépendances en correction avant recette finale.
- [x] B — Migration CLI complète ; 44 contrôles PostgreSQL réel réussis (rôles Auth/RLS reproduits, concurrence achats), 22 tests unitaires, lint réussi.
- [x] C — Auth, shell responsive, cinq écrans, services RPC typés et assets Figma locaux. Lint, 22 tests et build réussis.
- [x] D — Manifeste/icônes/SW statique, mise à jour confirmée, offline/reload, rewrite, README. 12 E2E avec HTTP mock explicite passent (390×844 et 1280×800), captures vérifiées, labels et overflow contrôlés ; contrastes 6,09:1 minimum sur 18 paires.
- [x] E — npm ci reproductible, lint, 22 tests unitaires, 63 contrôles PostgreSQL et 16 E2E mockés réussis. Build normal, audit zéro vulnérabilité, scan sans clé privilégiée ; diff/whitespace vérifiés.

Décisions : clone réel `/home/nothangerr/GRIND` (origin nothanger/GRIND) ; kit parent copié sans écrasement. Node système 26 : Node 22.16.0 téléchargé dans /tmp, aucune installation globale. Aucun accès distant effectué.

B : PostgreSQL 18 jetable via outil temporaire hors dépendances applicatives ; locale C nécessaire. Supabase local/Docker absent : intégration Auth HTTP réelle et advisors Supabase restent à vérifier manuellement.

D : audit npm zéro vulnérabilité après versions corrigées et overrides exacts glob/minimatch (outils de build). RPC init idempotente utilisée à la resynchronisation pour permettre une reprise après erreur initiale. Pending request UUID persistés en sessionStorage par compte jusqu’à réponse certaine, effacés à la déconnexion. SQL étendu : 63 contrôles réussis, dont double fin concurrente et compensation du net négatif.

E : aucune publication, aucun commit/push/merge, aucune écriture Supabase distante. Configuration .env.local publique à renseigner pour le compte réel ; commandes exactes dans README. Auth/PostgREST réel, advisors et installation iOS physique non exécutés ici. La validation PostgreSQL reproduit Auth/RLS, sans prétendre remplacer ces vérifications. Les E2E ne font aucun login réel. Une espace finale du kit TESTS.md a été supprimée sans changer les critères.

## Correctif de sécurité — permissions RPC
- [x] Remplacement du bloc ACL générique par 14 signatures publiques explicites et le seul dispatcher privé nécessaire aux wrappers SECURITY INVOKER ; aucun filtrage de fonctions par LIKE.
- [x] recalculate_grades/evaluate_quests exécutables uniquement par leur propriétaire ; revue des trois SECURITY DEFINER : search_path vide, auth.uid() obligatoire, verrou par utilisateur et références propriétaires conservés.
- [x] Tests de régression des témoins grind_private.audit_unrelated() et public.grindXaudit_unrelated() : ACL préexistantes inchangées, appels clients refusés. Vérification des droits effectifs PUBLIC/anon/authenticated, héritage de rôles et privilèges de création permissifs simulés.
- [x] 203 contrôles PostgreSQL local réussis (ACL/RLS/RPC, missions via focus_finish, isolation A/B, idempotence, achats et fins concurrents), 22 tests unitaires, 16 E2E HTTP mockés, lint et build réussis ; git diff --check et assemblage starter + RPC vérifiés.
Fermeture complémentaire : EXECUTE hérité de PUBLIC/anon/authenticated révoqué sur les fonctions privées, sans GRANT générique ; USAGE privé accordé avec les ACL finales dans la même transaction. Troisième témoin à EXECUTE PUBLIC par défaut et contrôle de non-exposition entre les deux transactions de migration réussis.
Décision : aucun changement métier ou de design ; aucune base distante contactée. Verdict GO pour le correctif local. Les réserves Auth/PostgREST réel et advisors précédemment documentées restent applicables.

## V1.0.1 — identité PWA officielle
- [x] Export SVG officiel récupéré via MCP Figma (fichier i91P6EvFSlU9b5V11B7EdO, nœud 5:135), conservé dans docs/reference ; rasterisation reproductible dans scripts/generate-pwa-icons.mjs. Aucune illustration générée.
- [x] Six PNG dans public/icons : 192, 512, maskable 512, Apple 180, favicons 32/16. Dimensions réelles et identité binaire public/dist contrôlées ; masque opaque et emblème dans le disque sûr (rayon mesuré 188,50 px ≤ 204,8 px), inspection visuelle effectuée.
- [x] Manifeste GRIND/standalone/couleurs #201735, purposes any/maskable distincts, liens HTML, anciennes icônes retirées. Test navigateur réel : anciennes entrées de précache supprimées à l’activation ; six nouveaux assets présents. Prompt de mise à jour existant conservé.
- [x] npm run lint, npm test (22 tests), npm run build réussis (build relancé après une première interruption). Version npm 1.0.1, dépendances inchangées. Aucune modification de src/, de Supabase, de l’économie ou des menus.
Décision : marge maskable de 32 px sur 512, fond opaque #201735 ; fond de l’export standard #211238 conforme au cadre Figma. Publication sur main explicitement autorisée avec le message demandé.

## Living Companion — préparation locale
- [x] Kit analysé, README original archivé ; moteur et atlas copiés octet pour octet. Démo autonome Chromium testée (marche/lecture/boisson/gel, zéro réseau HTTP et zéro erreur JS) ; les 11 assertions originales passent.
- [x] Intégration isolée dans src/features/companion et montage unique dans Shell authentifié, en dehors de l’Outlet. Atelier réservé sans interception des clics ; état conservé entre routes, lecture seule des sessions, aucune reprise du chrono démonstratif.
- [x] RAF, écriture 80 ms/image, cadence indépendante, fonds pré-rendus, DPR ≤2, ResizeObserver, arrêt caché/hors écran/pagehide/démontage, reprise pageshow sans rattrapage et prefers-reduced-motion. Atlas manquant non bloquant. Personnage original et PNG inchangés, aucun GIF.
- [x] Lint, 27 tests unitaires et build réussis ; 24 E2E mobile/desktop HTTP mockés et 4 scénarios iPad Chromium tactiles réussis. Persistance, rotation, compteurs indépendants, célébration unique, modes réduits, visibilité/pageshow et nettoyage vérifiés. Captures locales inspectées.
- [ ] Validation WebKit/Safari/PWA sur iPad réel : WebKit téléchargé mais lancement refusé (bibliothèques système Ubuntu requises absentes sur hôte Arch). Procédure exacte dans docs/living-companion/INTEGRATION.md ; ne pas présenter ces tests comme passés.
- [ ] Remplacer les poses mobiles provisoires par les animations artistiques définitives, puis obtenir la validation du manager avant toute production.
Décisions : branche feat/living-companion locale, aucun commit/push/merge/déploiement ; Supabase, économie, services réseau et chronomètre de focus inchangés. Démo extraite dans .companion-kit ignorée de Git/ESLint, aucun paquet ajouté. Les tests de visibilité mettent réellement l’atelier hors écran plutôt que supposer qu’une page courte remplit l’iPad.

## V1.1 — mission complète du manager (en cours)
- [x] Audit : branche feat/living-companion, prototype local existant préservé ; référence officielle Figma 7:132 consultée.
- [x] Écriture validée conservée ; 15 nouvelles animations candidates générées, normalisées et inspectées avec métadonnées (validation artistique du manager toujours requise).
- [x] Moteur enrichi, zones globales sûres, vue immersive avec le chrono existant et réglages persistants implémentés.
- [ ] Recette fonctionnelle, responsive, animation et performances navigateur ; captures/vidéo.
- [ ] Commits, branche GitHub, PR et Preview si accessible ; aucune fusion/production.
Décision : la référence Figma décrit un atlas 1228×1156 / 400 ms mais ne contient pas ce PNG (import manuel requis). Le kit fourni contient write.png 1260×1244 / 80 ms, identifié comme validé par son README : conservation binaire de cet atlas, aucune reconstruction de la plume. Les nouveaux assets seront qualifiés uniquement après inspection visuelle.

### Livraison demandée sans prolonger les vérifications
Le manager demande de pousser maintenant pour limiter le crédit. Code V1.1 implémenté, aucun changement Supabase/économie/authentification ; les handlers et le calcul du chrono réel sont conservés. Vérifications déjà exécutées : lint/build, 60 tests unitaires dont 24 h de moteur simulées, 28 E2E mobile/desktop, une matrice complète de 12 tests iPad émulés Chromium/WebKit et 203 contrôles SQL locaux réussis. Après les derniers raffinements visuels, une seconde matrice a passé 11/12 tests ; le stress WebKit de 25 routes a dépassé 30 s sur cet hôte. Son budget est maintenant 60 s mais cette ultime passe n’a pas été relancée. Les raffinements récents (accessoires portés, compaction immersive et effacement immédiat lors des changements de géométrie) ont passé lint/tests/build, sans répétition intégrale de la matrice.
WebKit Linux a été débloqué par bibliothèques Ubuntu extraites localement dans .companion-kit, sans installation système ; ce n’est pas Safari sur un iPad physique. Captures et vidéos avec données synthétiques enregistrées et inspectées. Écriture originale seule héritée comme validée ; les autres poses restent candidates à approbation artistique. Verdict production NO-GO en attente de cette approbation, du contrôle final et de l’iPad réel. Branche et PR uniquement ; aucune fusion/production.


## Réforme économique v1.1 — 29 novembre 2026
- [x] A — audit RPC/registre/UI ; branche `feat/progressive-school-pay`, arbre initial propre.
- [x] B — migration additive CLI `20261129164241_progressive_school_pay.sql` : paliers marginaux 1/0,5/0,25, registre/XP/agrégats/deltas numeric exacts, verrou/idempotence/ACL conservés. Historique inchangé, cumul admissible basé sur worked_seconds, pas sur paid_minutes historique.
- [x] C — estimation en direct, taux et prochain seuil, règlement profil et contrats normatifs actualisés ; design existant conservé.
- [x] D — 36 tests navigateur mockés mobile/desktop : paliers pendant session, pause/reload, minuit Paris, non-régression de toutes les pages et du compagnon.
- [x] E — revue ciblée du dispatcher, droits RPC et RLS inchangés, fractions exactes de bout en bout ; scan secret des 15 fichiers et git diff --check réussis.
- [x] Publication — branche `feat/progressive-school-pay` et [PR #2](https://github.com/nothanger/GRIND/pull/2) publiées ; [Preview Vercel](https://grind-3eclm929c-nothangers-projects.vercel.app) READY. Accord du manager reçu ; migration appliquée et vérifiée, PR #2 fusionnée dans main (`2d872925695ee7faa032f4a6ad76ca39501944e7`). Déploiement Vercel production READY : https://grind-two-mu.vercel.app.
Validation intermédiaire : lint et 74 tests unitaires réussis, build réussi, 247 contrôles SQL/RLS/RPC/concurrence réussis, dont achats concurrents avec solde fractionnaire.
Décision : XP conserve la correspondance avec les gains positifs de travail, désormais au quart de G. Aucun bonus, note, prix ni récompense de mission modifié. Les transactions antérieures et les résultats d’idempotence sont conservés.

Prépublication : le schéma distant est bien la V1 attendue (hash du dispatcher identique à la source versionnée), aucune vue dépendante supplémentaire ; autorisation explicite de migration distante demandée avant application. Advisors préexistants : table privée sans policy volontairement inaccessible ; rls_auto_enable retourne event_trigger (non invocable comme une RPC ordinaire) ; protection des mots de passe compromis désactivée, hors réforme ([documentation](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)).

Recette finale : lint, 74 unitaires, 247 contrôles SQL, 36 E2E mobile/desktop et 20 E2E tablette simulée Chromium/WebKit réussis ; build de production réussi. Les tests couvrent aussi la stabilité après 25 navigations du compagnon sous WebKit. Fixtures économiques : service worker bloqué uniquement dans les tests HTTP (le test PWA dédié le conserve), lecture du minuteur après confirmation de pause. iPad physique non testé.

Publication autorisée : migration serveur appliquée, version MCP `20261129164241` ; fichier local renommé pour aligner l’historique et éviter une application en double. Contenu SQL testé inchangé. Dispatcher distant identique au fichier, numeric exact, RLS de la vue conservée, anon interdit et authenticated autorisé. Exemples du barème vérifiés en lecture seule ; empreinte du registre antérieur inchangée.


## V1.2 — intégration confidentielle
- [x] A — archive intégralement chargée et analysée en répertoire privé hors dépôt. Validations fournies réussies ; aucun contenu éditorial dans les fichiers publics.
- [x] B — inventaire du dépôt et audit du schéma distant en lecture seule. Calendrier absent ; tables/RPC isolées ajoutées sans modifier les écritures ni les politiques métier existantes. Dépôt public confirmé.
- [x] C — moteur serveur, calendrier et interface sur `feat/narrative-v1.2` ; accès désactivé par défaut, import privé préparé, calibrage conservateur fondé sur le barème natif sans récompense additionnelle.
- [x] D — 80 tests unitaires, 5 870 contrôles SQL synthétiques et 23 131 contrôles SQL avec référence privée réussis ; 86 scénarios navigateur distincts validés, lint et builds avec/sans activation réussis. Contrôle de confidentialité sur sources et les deux builds réussi ; aucun source map.
- [x] E — branche `feat/narrative-v1.2` publiée et [PR #3](https://github.com/nothanger/GRIND/pull/3) ouverte, sans contenu éditorial. Contrôles de confidentialité et secrets réussis sur les fichiers publiés. Aucun import distant, aucune activation ni production ; garde de lancement Preview en place.
Décisions techniques : clés des références existantes conservées ; garde d’appartenance sur les nouvelles références privées. Aucun stockage de fiction en navigateur, aucune précopie de scènes futures, réponses autorisées seulement. La génération privée refuse les chemins du dépôt et garde la campagne désactivée. Compagnon existant réutilisé, réaction neutre seulement pour l’événement choisi hors session active.

Recette V1.2 : garde des réponses après réinitialisation/préférences, idempotence du calendrier préservée, ordre déterministe des journaux, préparation bornée et reports sans duplication, corrections de résultats sans gains. Calibrage vérifié avec la rémunération native seule ; source approuvée intégralement conservée. Observations locales : SQL privé p95 18,74 ms ; rendu après navigation 62–67 ms Chromium simulé, 472 ms WebKit Linux ; heap Chromium +0,70 à +0,75 MiB après cycles de navigation et GC. Les mesures réseau réelles, l’iPad physique et la revue externe restent distincts et non réalisés. Voir docs/NARRATIVE-VALIDATION.md.

## Incident économique — 29/11/2026 18:49:37
- [x] A — lecture serveur : session 90 min, gains 90+5+15+10 ; justificatifs « Non », aucune correction existante. Modifications V1.2 préservées. `git switch feature/grind-v1` refusé pour éviter leur écrasement ; travail conservé sur la branche courante, sans merge ni déplacement de branche.
- [x] B — migration locale : corrections liées aux écritures originales, unicité, bonus réattribuables après annulation, durée effective bornée côté serveur, contrat explicite des bonus. Aucune migration distante appliquée.
- [x] C — UI Oui/Non (Non par défaut), justificatif uniquement pour Oui, minutes effectives obligatoires sans valeur préremplie ; contrats et règles normatives mis à jour. SQL administratif ciblé, sans identifiant personnel dans le dépôt.
- [x] D — lint, 81 tests unitaires, build et 5 896 contrôles PostgreSQL locaux réussis : correction complète/partielle, concurrence, rejouage, XP, registre inchangé, bonus réattribuables et unicité, validation serveur de la durée, RLS/ACL. 30 E2E de régression et 4 E2E ciblés mobile/desktop réussis. Une assertion ciblée lisait les requêtes avant leur envoi : attente de confirmation ajoutée, 4 scénarios ciblés repassés. Labels accessibles explicites corrigés pendant la recette. `git diff --check` réussi.
- [x] E — autorisation générale explicite reçue ; migration distante `20261129180829_economic_incident` appliquée, réparation transactionnelle exécutée. Publication et contrôle final en cours. Branche `feature/grind-v1` préparée dans un worktree isolé depuis main, sans écraser le travail initial.
Décisions : colonne correction_of liée au même propriétaire ; plusieurs corrections partielles possibles, reliquat calculé sous verrou commun aux RPC, clé d’incident unique. Les bonus annulés sont exclus des préparations hebdomadaires. La réparation refuse une cible ambiguë, un surdébit préalable et les sessions/missions nécessitant un recalcul supplémentaire. Aucun solde mutable ni gain calculé par le navigateur. Les tests historiques confirment explicitement leur temps synthétique ; l’ancienne signature RPC est retirée pour imposer le nouveau contrat. Livrer le frontend et la migration de façon coordonnée : les anciens clients doivent recharger la nouvelle version pour terminer une session. Dernière lecture distante : 120 G/XP, 90 min, une seule session du jour, aucune colonne de correction ; aucune régularisation appliquée. Advisors lus : constats préexistants déjà documentés, non modifiés par cet incident. Les modifications V1.2 initiales ont été commitées par un autre travail pendant la session ; aucune de ces modifications n’a été écrasée.


## Activation production V1.2 — 29 novembre 2026
- [x] Fusion narrative sur main vérifiée ; production reconstruite sur `70507ca`, en conservant la réparation économique parallèle. Les deux projets Vercel sont READY et leurs assets publics activés sont vérifiés.
- [x] Seule la migration narrative a été appliquée dans cette intervention, version serveur `20261129181152` ; renommage local à contenu identique pour aligner l’historique. Import privé hors Git/bundle, puis activation serveur après contrôles.
- [x] RLS/ACL, refus anonymes/JWT invalide, authentification réelle dans le tableau de bord protégé et premier déclenchement serveur sous rôle authentifié en transaction annulée vérifiés. Empreintes des sept tables métier inchangées.
- [x] Procédure de désactivation immédiate versionnée et exécutée avec succès avant activation ; aucune lecture utilisateur créée par les tests distants.
- [ ] Premier affichage narratif dans la PWA réelle : confirmation manuelle attendue après blocage du contrôle navigateur pendant la mise à jour ; ne pas assimiler le test serveur au parcours HTTP complet.
Décision : worktree isolé pour préserver les modifications économiques parallèles ; aucune donnée confidentielle dans les fichiers de livraison, les commits ou les rapports. Voir docs/NARRATIVE-ACTIVATION.md.
Validation après alignement de l’historique : lint, 81 tests unitaires, build activé et 5 896 contrôles PostgreSQL synthétiques réussis (RLS, RPC, idempotence, concurrence économique et transitions narratives). Contrôle de confidentialité du dépôt et de dist avec la référence privée réussi.
Recette privée après alignement : 23 157 contrôles PostgreSQL réussis, 27 chemins validés, p95 SQL local 19,06 ms ; aucune donnée narrative journalisée.
