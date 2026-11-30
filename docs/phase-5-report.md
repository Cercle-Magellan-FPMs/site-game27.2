# Rapport phase 5 — finances, billets et accueil

## Fonctionnalités

Registre financier manuel par édition, tarifs CMS approuvés et figés, entrée incluse par les tournois payants, modes joueur/équipe et remplaçants, ajustements transactionnels de participation, virements préparés avec QR EPC local, encaissements/affectations collectifs et partiels, trop-perçus, gratuités contrôlées, remboursements manuels et compensations immuables. Espace paiements/reçus et billet unique ; QR opaque, révocation/réémission, contrôle minimal et arrivée explicite, corrections, statistiques et exports scoped. Interfaces/notifications FR/EN, MFA et RBAC conservés.

## Schéma et rôles

Dix nouvelles tables (43 tables applicatives au total) : payment_configuration, financial_order, order_item, tournament_price_snapshot, payment_transaction, payment_allocation, financial_adjustment, refund, ticket et check_in_event. Migrations additives 0009–0013, contraintes, index uniques, contrôles différés et protections append-only. Pas de réinitialisation de données existantes. Treasurer et check-in sont des rôles administratifs spécialisés par édition ; le comité peut les attribuer/retirer dans ses propres périmètres.

## Livraison et vérifications

Validation locale : typage sans erreur, 24 tests unitaires (dont génération/décodage réel de QR), 79 tests d’intégration PostgreSQL, restauration chiffrée de toutes les tables et 38 parcours Playwright réussis, avec FR/EN, WCAG, mobile/desktop et refus caméra simulé. Le commit déployé, la CI et les mesures serveur sont consignés dans le rapport opérateur de livraison. Tests avec PostgreSQL 18 réel isolé game_test, encaissements fictifs et SMTP simulé ; jamais de banque ou utilisateur réel de recette. Le déploiement est conditionné à la CI verte, sauvegarde chiffrée cohérente DB/médias/paramètres et restauration isolée, puis migrations avec compte dédié et déploiement exclusivement GAME dev.

À la livraison, PAYMENTS_ENABLED, TICKETING_ENABLED et CHECK_IN_ENABLED restent false, ainsi que EVENT_REGISTRATIONS_ENABLED, NOTIFICATION_EMAILS_ENABLED et NOTIFICATION_WORKER_ENABLED. L’ouverture existante des comptes, Gmail, MFA, données et clés doivent rester inchangés. Aucun tarif officiel ni coordonnée bancaire n’est inventé ; aucune configuration financière n’est créée automatiquement par le seed.

## Limites et décisions restantes

Pas de paiement/prestataire en ligne, intégration bancaire, virement de remboursement, facture fiscale, comptabilité générale, bracket ou Discord. LFT hors périmètre. Scanner physique Android/iOS et réception Gmail réelle requièrent une recette métier séparée ; la simulation ne les remplace pas. Sauvegarde distante planifiée toujours sans destination, donc non opérationnelle. Lecture financière bornée à 10 000 dossiers/édition ; prévoir agrégations SQL pour une volumétrie supérieure.

Avant activation : fixer tarifs généraux et tournois, mode équipe partagé entre titulaires, frais de remplaçants, approbations, moyens de paiement, bénéficiaire/IBAN/BIC vérifiés, délai, paiements partiels/collectifs, gratuités/réductions, annulations/remboursements, tardifs, émission sur place, accès/retours, habilitations avec MFA et passation. Valider confidentialité, rétention et obligations fiscales ; mettre en place sauvegarde indépendante/supervision, recette physique scanner et procédure de secours.

## Recette

1. Environnement isolé : activer les trois verrous et les configurations fictives ; les comptes et inscriptions gardent leurs propres activations. Ne pas ouvrir GAME dev pour les tests automatiques.
2. Vérifier entrée seule, plusieurs tournois payants, gratuit avec/sans inclusion, inconnu, attente et promotion ; changer un tarif CMS et constater le gel de l’ancien.
3. Créer une équipe, répartir un total entre titulaires, ajouter un remplaçant ; régler plusieurs commandes par un seul reçu sans multiplier le total d’équipe.
4. Trésorerie : encaissement, affectations partielles, retry idempotent, trop-perçu, compensation, gratuité limitée, demande/approbation/exécution de remboursement et audit. Aucun virement réel.
5. Joueur : paiements privés, instructions/QR local, reçu non fiscal, billet unique. Accueil : contrôle sans présence, arrivée explicite, double scan, mauvaise édition, révocation/réémission et correction motivée.
6. Vérifier qu’un rôle accueil ne voit pas les finances et qu’un responsable ne voit que ses participants ; retirer une permission et refaire la requête. Tester FR/EN, mobile, desktop et exports minimisés.
7. Faire ensuite la recette caméra physique décrite dans check-in.md, avec accord du comité et données fictives.
