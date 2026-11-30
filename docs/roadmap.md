# Roadmap

## Phase 1 — Livrée

Site public FR/EN, fondation multi-éditions, design system, fiches tournois, états vides honnêtes pour les archives et photos non vérifiées, quatre maquettes, Docker, CI et documentation. Pas de collecte de coordonnées, compte, inscription ou paiement. Les contenus restent des fichiers structurés.

## Phase 2 — Identité et sécurité (bêta de comptes ouverte)

PostgreSQL, Drizzle et migrations ; Better Auth email/mot de passe indépendant de tout SSO ; SMTP traduit, vérification email, récupération, changement email, révocation, profils et E.164. RBAC serveur par scope, MFA administrative et bootstrap CLI sécurisé.

Acceptation : vérifications expirantes à usage unique, aucune élévation à l’inscription publique, sessions sécurisées, échec d’accès inter-édition/inter-tournoi, retrait immédiat des permissions, MFA obligatoire. Politique de conservation et contact responsable validés avant collecte.

## Phase 3 — Administration autonome

Adaptateur Drizzle du contrat de contenu ; CRUD éditions et contenus FR/EN, brouillons, publication et édition mise en avant, duplication sûre, tournois et responsables dynamiques, formulaires versionnés. Téléversements limités, contrôlés et optimisés ; médias avec preuves privées.

Acceptation : un comité prépare une nouvelle édition sans changement de code ni build ; traduction manquante visible ; doublage sans participants, finances ni permissions historiques. Un responsable ne touche que son tournoi.

## Phase 4 — Équipes et inscriptions

EventRegistration distinct de TournamentEntry, invitations acceptées individuellement, remplaçants, transfert atomique, départ/exclusion/dissolution selon règlement, verrouillage de composition, quotas transactionnels, listes d’attente et notifications FR/EN.

Acceptation : courses simultanées sur dernière place, double inscription, invitation rejouée/expirée, départ du capitaine, modification après échéance, promotion de liste d’attente et changement de quota sans corruption.

## Phase 5 — Opérations

Suivi manuel des paiements, gratuités, remboursements et audit ; exports CSV protégés (neutraliser les cellules pouvant être interprétées comme formules), check-in, billets éventuels, statistiques. Le fournisseur et les règles financières attendent validation.

Acceptation : montants exacts en centimes, états indépendants, écritures idempotentes, aucun paramètre financier global accessible au responsable tournoi, exports minimisés et audités.

## Phase 6 — Production et passation

Staging, accessibilité et tests responsive, tests de charge/concurrence, revue des permissions, sauvegarde/restauration, supervision, politique de confidentialité finalisée, procédures d’incident et formation du comité. Déploiement manuel via Dokploy sans modification du réseau ou du proxy existants.

## État après phase 2

Comptes Better Auth, profils facultatifs, emails FR/EN, sessions, MFA par session, permissions UUID, panel utilisateurs/permissions/audit, bootstrap et récupération CLI sont implémentés. PostgreSQL 18 est dédié à Site GAME dev. À la demande du porteur du projet, la bêta accepte toutes les adresses sans invitation ni liste ; chaque compte public reçoit seulement user et doit vérifier son email. Le lien de vérification valide automatiquement le compte à son ouverture. Gmail est configurable par le comité dans le périmètre de ses éditions ; Mailpit est arrêté. Gmail a été configuré depuis le panel ; le contrôle du 30 novembre 2026 confirme la connexion SMTP via /ready à 200. La réception finale en boîte reste à contrôler lors de la recette métier.

La capacité de sauvegarde chiffrée et une restauration réelle de test sont livrées. La planification et le stockage indépendant sont reportés, conformément à la décision du porteur du projet. Ne pas présenter les sauvegardes hors site comme opérationnelles.

La phase 3 CMS/éditions/tournois est décrite ci-dessous ; la validation confidentialité/conservation reste nécessaire. Équipes, inscriptions et finances demeurent hors périmètre.

## État phase 3

CMS PostgreSQL, brouillons/publication, éditions et duplication contrôlée, tournois/rôles transactionnels, formulaires versionnés, contenus FR/EN, programme, sponsors/niveaux, médias privés/autorisés et archives dynamiques sont implémentés. Voir cms.md et phase-3-report.md pour la livraison et sa recette. Aucun compte, MFA, attribution ou secret Gmail ne doit être réinitialisé.

La phase 4 implémente désormais inscriptions et équipes avec activation réelle fermée. Avant son activation : validation confidentialité/conservation, complétude des règlements/modalités, recette des rôles avec le comité et décision de sauvegarde indépendante. Aucun paiement, check-in, bracket ou Discord dans cette livraison.

## État phase 4

Équipes, invitations, inscriptions GAME et tournois, compositions, formulaires privés versionnés, quotas/FIFO transactionnels, notifications/outbox et administration des participants sont implémentés. Voir phase-4-report.md et les quatre guides métier. LFT facultatif est reporté, faux par défaut. Aucun paiement/check-in/billet. Les trois drapeaux événementiels restent fermés à la livraison ; la création de comptes de bêta reste ouverte. Les étapes suivantes sont recette métier, validation confidentialité/conservation/modalités et sauvegardes indépendantes avant ouverture, puis phase 5 après décisions financières.


## Backlog complémentaire — à planifier après la phase 5

Demandes du porteur du projet. Les priorités et les modalités ci-dessous sont proposées et restent à valider. Ne pas retarder la phase 5 en cours ; conserver le CMS multi-éditions, FR/EN, le RBAC par périmètre et les verrous de mise en service.

### Ergonomie et administration (priorité proposée : haute, avant production)

- [ ] **UI/UX plus interactive** : barre de navigation supérieure fixe/sticky, retours explicites après enregistrement (succès, erreur, chargement), prévention des doubles soumissions, indication des modifications non enregistrées et confirmations pour les actions sensibles. Tester mobile, clavier, accessibilité et absence de masquage du contenu.
- [ ] **Améliorer la gestion des utilisateurs** : recherche et filtres combinables, pagination, fiche utilisateur centralisant profil, statut, rôles par édition/tournoi, sessions et participations autorisées ; faciliter les actions administratives sans contourner MFA, permissions, audit ni minimisation. Examiner les parcours déjà implémentés avant de les modifier.
- [ ] **Téléversement direct depuis l’édition d’un tournoi** : ajouter le chargement, la sélection et la prévisualisation des médias (logo, illustration, règlement PDF selon le champ) dans le formulaire d’édition du tournoi. Réutiliser la médiathèque, ses règles de publication, son stockage persistant et ses contrôles de périmètre ; pas de deuxième système de fichiers.
- [ ] **Création administrative de comptes sans adresse email** : permettre à un administrateur explicitement autorisé de créer un compte local avec un identifiant unique et un mécanisme sécurisé d’activation/remise des accès. Étudier l’intégration avec Better Auth sans fausse adresse email, sans affaiblir la vérification des comptes publics et sans récupération par email pour ces comptes. Imposer un changement de mot de passe initial si un secret temporaire est utilisé ; prévoir la récupération administrative auditée et la MFA obligatoire pour tout rôle administratif. Définir les usages et l’éligibilité de ces comptes aux inscriptions avant activation.

### Restauration (module complémentaire)

- [ ] **Onglet Restauration FR/EN** : menu administrable par édition avec catégories, descriptions, prix, disponibilité, horaires et informations allergènes à valider ; consultation publique.
- [ ] **Commandes** : panier, commande liée au participant ou à un identifiant de retrait, quantités, créneaux éventuels, suivi des états (en attente, confirmée, en préparation, prête, retirée, annulée). Prévoir le stock et les commandes concurrentes si une limite existe.
- [ ] **Administration restauration** : rôle dédié limité à l’édition, gestion du menu, des disponibilités, des commandes et du retrait. Réutiliser le module financier de phase 5 si des paiements sont nécessaires, sans modifier les droits d’entrée ou de tournoi. Modalités de commande, paiement, annulation et retrait à valider.

### Plan interactif 3D de l’infrastructure (module complémentaire)

- [ ] **Onglet Plan du GAME** : vue 3D interactive des amphithéâtres et des zones de l’événement ; rotation, déplacement, zoom et sélection d’une zone. Un clic sur une zone de tournoi centre et rapproche la caméra, avec fiche d’informations et lien vers le tournoi.
- [ ] **Configuration par édition** : modèle 3D optimisé, zones associées aux UUID de tournois et autres espaces (accueil, restauration, sanitaires, etc.), libellés FR/EN, visibilité et informations administrables. Prévoir un plan 2D accessible de secours pour mobile, appareils modestes et navigation clavier.
- [ ] Obtenir les plans, dimensions, références et autorisations de publication nécessaires avant de modéliser l’infrastructure ; ne pas inventer la géométrie ou les chemins d’accès.

### Badges imprimables des joueurs (priorité proposée : haute, avant l’événement)

- [ ] **Génération des badges depuis l’administration** : créer des badges nominatifs à partir des inscriptions GAME et des participations aux tournois, individuellement ou par lot (édition, tournoi, équipe, statut d’inscription). Prévisualiser avant export PDF prêt à imprimer.
- [ ] **Modèle de badge configurable par édition** : identité visuelle du GAME, pseudo du joueur, nom/prénom si nécessaire, équipe, tournoi(s), catégorie et éventuellement QR code réutilisant la billetterie existante. Ne pas exposer de coordonnées privées ni créer de deuxième système de validation des billets.
- [ ] **Impression** : dimensions de badge configurables, planches A4, marges et repères de découpe optionnels, export PDF à l’échelle réelle ; permettre la réimpression et la sélection des champs. Vérifier la lisibilité et, si utilisé, le scan du QR code sur papier.
- [ ] Réserver la génération et les exports aux personnes autorisées dans leur périmètre, avec audit et respect de la minimisation des données. Distinguer le badge physique du droit d’accès effectif, toujours vérifié par le serveur. Valider le format des porte-badges, les informations imprimées et les conditions d’éligibilité avant mise en service.

### Décisions et dépendances

- Déterminer les cas d’usage des comptes sans email (joueurs, personnel, comptes temporaires), leurs droits et leur cycle de vie.
- Valider les modalités de restauration, les moyens de paiement, le stock et les responsabilités.
- Récupérer les plans de l’infrastructure et définir les zones à représenter.
- Recette FR/EN, mobile/desktop, sécurité, accessibilité, sauvegarde et non-régression avant déploiement sur GAME dev ; aucune mise en production implicite.

## État phase 5

Registre financier manuel, entrée incluse dans les tournois payants, tarifs figés, affectations/remboursements/compensations, QR EPC, rôles trésorerie/accueil, billets uniques et check-in explicite sont implémentés, sous verrous fermés. Aucun prestataire ou virement automatique. Voir phase-5-report.md et guides métier. Étape suivante : recette comité/trésorerie/accueil, validation légale/financière/conservation, sauvegarde indépendante, supervision et phase 6 de mise en service ; aucune ouverture ou promotion en production automatique.
