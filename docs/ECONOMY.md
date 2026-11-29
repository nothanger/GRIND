# Barème économique V1.0 (stable pendant 7 jours)
Monnaie G entière, XP = G positifs gagnés pour le travail, notes, primes et missions (pas pour remboursements). Solde et XP initiaux zéro. XP ne diminue pas lors d'un achat. Les corrections de primes erronées rectifient aussi les XP; XP affichés min 0. Aucun achat réel, dette contractuelle, intérêt, lootbox, pénalité d'absence ou retrait de besoin personnel. Solde disponible max(0, somme des transactions). Si une note corrigée a déjà financé un achat, registre net peut devenir négatif: correction comptable signalée, pas de nouveau débit ni d'amende; futurs gains compensent le trop-perçu. Choix de conception pour empêcher la duplication sans falsifier la note. Pas d'expiration. Ne pas récompenser des minutes de travail déclarées en double.

## Travail
1 G/min complète réellement chronométrée, minimum de validation 5 min. Bonus de démarrage +5 G une fois par jour lors de la première session validée >=5 min. 25 min =25 G (+5 si première), 50=50, 90=90. Plafond de minutes payées 150 par jour Europe/Paris; durée max payée 90/session, max durée murale session 12h; au-delà arrêter/annuler proprement, pas de gain supplémentaire. Temps de travail complet reste enregistré si au-delà du plafond journalier. Attribuer au jour de fin (règle simple V1). Bonus facultatifs déclaratifs liés à une session validée: devoir difficile +10, contrôle préparé en avance +15, correction expliquée +10, organisation cours +10. Chacun au plus une fois/jour; même travail peut avoir plusieurs bonus différents si justificatifs distincts, pas de double salaire. Bonus de tâche nécessite preuve courte (3–300 caractères) et pas de crédit si tout fait par IA. Pas de pénalité si pause/annulation. Boutons anti-double-clic; API doit rester sûre si double requête.

## Notes
Normaliser note/barème*20, comparer valeur non arrondie. Barème par borne inférieure incluse: >=20:100 G; >=18:80; >=16:60; >=15:40; >=14:25; >=12:15; >=10:5; sinon 0. Coefficient seulement pour moyenne, pas pour gain. Bonus progression +25 G si au moins +2/20 vs précédente évaluation chronologique dans la même matière, tri date puis identifiant stable. Pas de prime de progression pour première note. Un enregistrement par évaluation (matière+date+libellé normalisé unique parmi notes actives). La saisie d'anciennes notes est possible, mais seules notes évaluées à partir du jour de lancement de saison initiale gagnent des G; les anciennes servent de référence. Toute modification/suppression recalcule la prime cible de toutes les notes affectées par changement chronologique; journal de delta immuable. Répéter la même modification = delta nul. Suppression logique conserve audit. L'authenticité des notes est déclarative, une capture facultative est hors V1.

## Missions hebdomadaires
Semaine ISO lundi–dimanche Europe/Paris. +50 G : >=25 min sur 5 jours différents. +60 : >=300 min validées. +30 : sessions >=5 min dans 3 matières différentes. +40 : bonus préparation de contrôle sur 2 jours différents. Calculer sur sessions validées (temps réel dans les limites par session, pas seulement G). Attribution automatique au seuil atteint, une fois par mission/semaine. Ne pas retirer les récompenses si semaine suivante. Les quêtes ne sont pas requises pour les besoins personnels. Aucun streak ne donne de monnaie en V1.

## Catalogue fixe (supplément de loisir)
- gaming30 : 30 min gaming, 30 G
- project60 : 1 h projet informatique libre, 40 G
- episode : 1 épisode, 25 G
- social15 : 15 min réseaux sociaux, 20 G
- movie : soirée cinéma (~2h), 100 G
- gaming180 : après-midi gaming (3h, week-end uniquement pour usage), 150 G
Le catalogue est public dans l'interface après authentification; prix décidés côté SQL. Pas d'achat si disponible insuffisant. Remboursement ticket non utilisé: prix original, XP inchangés. Horaires de sommeil, études prioritaires et temps libre de base ne sont pas marchandisés. Pas de récompense intime.

## Rangs (XP cumulés corrigés)
Bronze 0, Argent 500, Or 1500, Platine 3000, Diamant 5000, Master 10000, Légende 20000. Niveau visuel = 1+floor(XP/100), indépendant des rangs. Le rang peut être recalculé après correction d'erreur. Pas de fausse progression ni de bonus de rang.
