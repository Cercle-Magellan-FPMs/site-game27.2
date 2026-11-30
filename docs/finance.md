# Registre financier et tarification

## Règle d’entrée incluse

Un tournoi payant accepté couvre obligatoirement l’entrée générale de chacun de ses joueurs sélectionnés. Plusieurs tournois payants donnent la somme de leurs frais, sans ajouter l’entrée générale. Un tournoi gratuit n’inclut l’entrée que si le comité l’a explicitement approuvé. Draft/pending/waitlisted n’accordent aucune inclusion. Un tarif inconnu reste inconnu et bloque l’éligibilité financière, sans devenir zéro. L’inscription administrative au GAME demeure nécessaire et indépendante.

Le CMS du tournoi porte la proposition de prix, le mode par joueur/par équipe, le tarif par remplaçant, les conditions FR/EN et l’inclusion gratuite. Toute modification de ces paramètres retire l’approbation ; le comité doit réapprouver puis publier. Le responsable ne peut approuver son propre tarif avec son seul rôle de tournoi. Les prix d’exemple ne sont jamais importés comme prix officiels.

En mode joueur, chaque titulaire doit le prix approuvé et chaque remplaçant son prix spécifique connu. En mode équipe, le **total d’équipe est partagé entre les titulaires**, avec reste en centimes distribué par UUID triés ; il n’est jamais multiplié par l’effectif. Les remplaçants ajoutent chacun leur tarif explicite. Ce mode est affiché dans le CMS et approuvé par le comité ; tous les sélectionnés du tournoi payant bénéficient individuellement de l’entrée incluse. Une personne peut payer ces commandes via un même reçu collectif, si autorisé.

## Tarifs figés et compensation

Les tarifs de l’édition sont figés lorsqu’une ligne générale est créée ; une première acceptation de tournoi fige TournamentPriceSnapshot. Modifier ensuite un prix CMS ne réécrit pas ces obligations. Les remplacements utilisent le tarif de tournoi figé, redistribuent le total d’équipe selon l’effectif concerné et enregistrent les variations comme ajustements. L’ancien joueur conserve son historique ; aucun paiement n’est déplacé silencieusement.

OrderItem est append-only, avec source et instantané. FinancialAdjustment enregistre les variations automatiques de participation et les corrections manuelles. Le verrou PostgreSQL par édition est partagé avec les inscriptions et le CMS ; le calcul s’exécute dans leur transaction. Un paiement d’entrée antérieur reste un crédit reçu dans le nouveau solde lorsqu’un tournoi est ajouté. Annuler le dernier tournoi incluant l’entrée réintroduit la ligne générale si la participation GAME reste acceptée ; les éventuels frais d’annulation dépendent de la politique choisie. S’il reste un tournoi incluant l’entrée, aucune nouvelle entrée générale.

Les annulations/disqualifications ne déclenchent aucun remboursement bancaire. Les montants en surplus restent à régulariser par la trésorerie. Les réductions sont limitées par configuration ; une gratuité totale nécessite l’autorisation du comité. Les corrections génériques exigent finance.configure afin que le rôle trésorier ne puisse contourner les limites de gratuité/réduction. Les remises ne constituent pas une créance payable en espèces si elles excèdent les charges futures : le dû est borné à zéro.

## États et dossiers

Inscription, finances, billet et présence sont séparés. Les états dérivés sont unpriced, not_required, pending, partially_paid, paid, overpaid, partially_refunded, refunded. Le solde est calculé à partir des obligations/ajustements, affectations et remboursements exécutés. Une simple demande de paiement ne vaut pas réception. Une exception review/dispute est distincte de ce statut et bloque l’émission/accès jusqu’à résolution motivée.

Le panel Finances propose recherche, filtres édition/tournoi/moyen/statut, pagination, affectations, réductions/gratuités autorisées, compensations, remboursements, rappels et exports sélectionnés. Les compteurs distinguent dû attendu, encaissements réels, remboursements exécutés, net encaissé, solde, trop-perçu et non rapproché. Les affectations ne s’additionnent pas aux reçus pour calculer les recettes. Répartition entrées/tournois avant remises manuelles, méthodes, états et chronologie sont disponibles. Limite de lecture : 10 000 dossiers par édition ; une volumétrie supérieure nécessite une agrégation/pagination SQL renforcée.

## Immutabilité, idempotence, remboursements

Transactions, affectations, lignes, tarifs figés, ajustements et présences sont protégés contre UPDATE/DELETE par triggers. Une erreur d’encaissement se corrige par une transaction négative référençant exactement le reçu initial et des affectations compensatoires, jamais par effacement. Une opération déjà remboursée ne peut être compensée au-delà des fonds restants.

Les remboursements suivent requested → approved/rejected → executed/rejected. L’approbation réserve les fonds dans le registre mais n’envoie rien. L’exécution est enregistrée seulement après l’opération externe réalisée par le trésorier. Montant positif borné aux fonds disponibles, verrou d’édition, contrôles SQL différés, clés uniques et audit empêchent les doubles approbations/exécutions. Un remboursement exécuté est immuable. Aucun IBAN personnel de participant n’est conservé.

## Permissions

Comité/superadmin : configuration et opérations dans leurs périmètres. Treasurer par édition : lecture, encaissements, rapprochements, ajustements autorisés, remboursements, exports ; pas de Gmail ni de gestion des comptes. Check-in : aucune transaction détaillée. Responsable de tournoi : indicateurs simples d’éligibilité et présence de ses joueurs, sans montants/transactions. Capitaine : seulement un booléen de complétude financière des joueurs sélectionnés. Chaque joueur consulte ses commandes, reçus et billets propres. MFA effective et réauthentification récente restent obligatoires pour les interventions sensibles ; retrait des permissions immédiat.

Les motifs d’intervention sensible (révocation/réémission, remboursement, litige et correction de présence) sont conservés dans l’audit, sans token ni copie de coordonnées. Les encaissements affichent leur référence et motif dans l’historique autorisé.
