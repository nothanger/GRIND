# Validation technique V1.2

Aucun contenu éditorial ou capture de l’histoire réelle dans ce rapport. Les captures et traces navigateur utilisent des fixtures synthétiques et restent hors du dépôt.

| Vérification | Résultat |
|---|---|
| Validations privées fournies | Réussies, fichiers conservés hors dépôt |
| Vitest | 80 tests réussis |
| PostgreSQL local, fixtures synthétiques | 5 870 contrôles réussis |
| PostgreSQL local, référence privée | 23 131 contrôles réussis |
| Interface facultative mobile/desktop/tablette simulée | 28 scénarios distincts validés, dont WebKit Linux |
| Non-régression mobile/desktop | 38 scénarios réussis |
| Compagnon et économie sur tablette simulée | 20 scénarios réussis |
| Lint | Réussi sans avertissement |
| Builds de production avec/sans activation | Réussis |
| Contrôle de confidentialité des sources et des deux builds | Réussi contre la référence privée ; aucun source map |
| Garde de lancement Preview | Quatre configurations vérifiées |
| Refus de sortie privée dans le dépôt | Vérifié |

Les validations navigateur facultatives comprennent une matrice complète initiale, puis les reprises ciblées des scénarios de lecture, de mesures de rendu et de continuité de la session active après les derniers ajustements. Cela représente 86 scénarios distincts, et non 86 tests contre un service Supabase distant. Les E2E utilisent un HTTP simulé ; la persistance, les autorisations, l’isolation et les transactions sont testées séparément sur PostgreSQL réel jetable.

Le moteur SQL est testé contre les parcours complets, partiels et sans choix, les identités autorisées, les variantes retenues et les textes non révélés. Les contrôles comprennent les accès anon et intercomptes, les permissions héritées, les reprises concurrentes, les corrections et suppressions de résultats, les dates civiles/DST, les reports, les annulations, l’archivage et les événements non notés. La réinitialisation ne réexécute pas les créations antérieures ; elle invalide les réponses de lecture devenues inapplicables. Les journaux ont un ordre stable et les variantes de préparation sont bornées. Le registre économique reste inchangé par ces opérations.

## Observations de performances

Mesures de diagnostic sous Linux, build de production, données synthétiques et navigateur piloté. Pas de mesure sur iPad physique ni de certification de latence réseau en production.

| Mesure | Observation |
|---|---|
| SQL local avec référence privée | p95 18,74 ms, pendant la dernière matrice |
| Rendu après navigation, Chromium desktop/mobile/iPad simulé | p95 62,4–66,3 ms dans la page |
| Rendu après navigation, WebKit Linux | p95 472 ms dans la page |
| Navigation incluant le pilotage et HTTP simulé | p95 173–269 ms Chromium ; 1 896 ms WebKit Linux |
| Heap Chromium après cycles de navigation et GC | +729 224 à +785 368 octets ; sous la borne de recette de 8 MiB |
| Composant facultatif chargé à la demande | Environ 12,3 kB JS, 3,9 kB gzip, lorsqu’activé |

Le résultat WebKit Linux est plus lent et requiert une recette Safari sur appareil physique avant activation. Le moteur ne crée aucune nouvelle boucle d’animation ; il réutilise le compagnon existant. Les bornes de mémoire sur une courte recette ne constituent pas une preuve d’absence de fuite sur une session longue.

## Limites et activation

Aucune migration V1.2 distante, aucun import du dossier privé, aucune activation et aucun déploiement de production n’ont été effectués. Les interfaces historiques restent compatibles sans le nouveau schéma grâce à la désactivation par défaut. L’activation exige une validation explicite du manager, un contrôle des permissions sur l’instance cible, une recette de l’intégration Auth/PostgREST réelle et une recette iPad physique. Une revue externe reste à effectuer ; elle n’est pas remplacée par les tests automatisés.
