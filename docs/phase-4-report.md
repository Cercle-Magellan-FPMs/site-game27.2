# Rapport phase 4 — équipes et inscriptions

## Périmètre réalisé

Espace participant FR/EN, inscriptions GAME indépendantes des comptes, équipes par édition, invitations ciblées acceptées personnellement, transfert atomique du capitaine, logos privés, compositions titulaires/remplaçants, inscriptions solo/collectives, formulaires versionnés et réponses privées, règlements, quotas/FIFO transactionnels, notifications/outbox, planning CMS et administration des participants avec MFA/RBAC, décisions motivées, exports minimisés et audit.

Aucun paiement, check-in, billet, bracket ou Discord opérationnel. Le module facultatif Looking For Team est seulement préparé dans le modèle et reste inactif ; son interface de recherche/contact est reportée.

## Schéma et compatibilité

Migrations additives 0005 à 0008 : onze nouvelles tables, soit 33 tables applicatives au total. `event_registration`, `team`, `team_membership`, `team_invitation`, `tournament_entry`, `entry_player`, `form_response`, `regulation_acceptance`, `registration_history`, `notification`, `notification_outbox`. UUID/FK composées, unicités, index, contraintes différées de capitaine et cohérence des compositions ; preuves/réponses/historique append-only. Les tables de comptes/MFA/Gmail/CMS existantes ne sont pas remplacées. Seed idempotent étend les permissions des rôles existants sans changer leurs affectations.

## Vérifications et livraison

Validation locale : typage sans erreur, 16 tests unitaires, 56 tests d’intégration PostgreSQL et 34 parcours Playwright réussis, incluant CMS, Better Auth, MFA, formulaires privés, FR/EN, WCAG et absence de débordement mobile/desktop. Restauration chiffrée réelle de toutes les tables réussie. Le commit déployé et les mesures serveur sont consignés dans le rapport opérateur de livraison ; la publication est conditionnée à la CI verte puis aux contrôles réels de déploiement. Les tests utilisent exclusivement une base isolée game_test, des identités fictives et SMTP simulé. La CI ne déploie rien. L’intervention serveur réutilise uniquement GAME dev, sa base PG18 et son volume média ; les clés et la configuration Gmail restent conservées. Les sauvegardes chiffrées ponctuelles et la restauration isolée sont distinctes d’une sauvegarde distante planifiée, toujours absente.

À la livraison : `EVENT_REGISTRATIONS_ENABLED=false`, `NOTIFICATION_EMAILS_ENABLED=false`, `NOTIFICATION_WORKER_ENABLED=false`. La création de comptes de bêta et la collecte de profils déjà autorisées restent inchangées. Les activations ajoutées au CMS sont fausses par défaut et la duplication les réinitialise. Counter-Strike n’est pas confirmé par le seed.

## Recette métier

1. Sur l’environnement isolé, exécuter les suites documentées dans README ; parcourir FR/EN, mobile et desktop.
2. Avec un compte fictif : compléter les champs requis, accepter le règlement GAME, s’inscrire sans tournoi puis préparer une inscription solo.
3. Deux comptes fictifs : créer une équipe, inviter par identifiant, refuser/renvoyer/accepter ; chaque joueur confirme son formulaire personnel, le capitaine complète le collectif et soumet. Vérifier la confidentialité entre membres.
4. Avec des permissions scoped et MFA : accepter/refuser, comparer deux tournois/éditions, exporter les seules colonnes nécessaires, motiver une exception après verrouillage et vérifier les nouvelles confirmations.
5. Quota un : lancer des soumissions depuis plusieurs connexions, annuler et observer FIFO ; mode manuel exige une décision. Modifier le quota depuis le CMS sans perdre les inscrits.
6. Simuler SMTP indisponible, vérifier inscription conservée, reprise sans tâche dupliquée et notifications internes. Tester restauration isolée de DB et médias.

Sur GAME dev livré, les inscriptions restent fermées : recette lecture/authentification/CMS et contrôle des refus, sans création d’inscription réelle ni notification aux utilisateurs existants. L’activation de la collecte événementielle doit être une décision explicite ultérieure.

## Conditions avant ouverture

Valider règlements et traductions, modalités/mineurs/annulations, prix ou gratuité, horaires et dates, champs nécessaires, critères d’éligibilité, effectifs/remplaçants, quotas facultatifs et incompatibilités, responsables/MFA, confidentialité et conservation. Définir sauvegarde indépendante, fréquence/rétention, alertes et responsabilités ; valider restauration et passation. Préparer/publier l’édition et les tournois puis activer explicitement chacun et le verrou opérateur. Activer les emails/worker après contrôle de la file et recette Gmail autorisée. Aucun changement de ces drapeaux ne doit être confondu avec l’ouverture des comptes.
