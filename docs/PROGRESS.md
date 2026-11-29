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
