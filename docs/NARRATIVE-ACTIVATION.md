# Activation technique V1.2

La migration narrative est appliquée sous la version serveur 20261129181152, alignée dans le dépôt. L’import privé est effectué séparément, sans contenu dans Git ou les assets. Les données métier ont été contrôlées par empreintes avant/après cette préparation, sans modification détectée.

Activation autorisée et effectuée le 29 novembre 2026. Les deux projets Vercel GRIND sont READY sur main `70507caa180890cd436599e1ce08bb478fdd1d91`, avec VITE_NARRATIVE_ENABLED=true en production ; la source privée est active côté serveur. Le paramètre client rend uniquement l’interface disponible et ne contourne pas la désactivation serveur.

Contrôles distants : empreintes des sept tables métier identiques avant/après migration, import et activation ; RLS et privilèges des sept tables privées et douze fonctions vérifiés ; appels anonymes et JWT invalide rejetés ; tables privées absentes de l’API publique. Authentification réelle confirmée par l’accès au tableau de bord protégé dans la PWA. Premier déclenchement exécuté sous rôle authenticated avec l’identité réelle, en transaction annulée : aucune lecture ni progression enregistrée par ce test. Ce test serveur ne constitue pas un appel HTTP narratif avec le JWT du navigateur.

Les assets publics des deux productions contiennent l’interface activée et la bonne destination Supabase. La confirmation visuelle du premier affichage narratif reste en attente : le contrôle automatique du navigateur s’est bloqué pendant la mise à jour PWA. Aucun contenu confidentiel n’a été capturé. Le test de désactivation serveur a réussi avant activation. Les avertissements préexistants des advisors (fonction event_trigger publique et protection des mots de passe compromis désactivée) n’ont pas été modifiés.

## Désactivation immédiate

Exécuter `supabase/disable-narrative.sql` en tant qu’administrateur sur l’instance GRIND autorisée. Cette opération ne touche qu’au drapeau serveur de présentation. Elle bloque immédiatement les nouveaux accès au contenu, y compris les réponses d’actions enregistrées.

Pour un arrêt durable de l’interface, remettre VITE_NARRATIVE_ENABLED=false dans les environnements de production concernés et reconstruire. Une page déjà ouverte peut conserver les passages autorisés dans sa mémoire jusqu’à la prochaine synchronisation ; aucune donnée future n’y est chargée.

Aucun changement économique, de notes, de sessions ou de politiques métier ne fait partie de cette procédure. Les modifications parallèles doivent être conservées dans le commit de production déployé.
