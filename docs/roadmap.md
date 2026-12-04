# Roadmap

> **Développement autonome (03/12/2026)** : la référence actuelle est [goal.md](goal.md), avec [AGENTS.md](../AGENTS.md), [backlog.md](backlog.md), [decisions.md](decisions.md) et [progress.md](progress.md). Les phases historiques ci-dessous sont conservées ; les nouvelles décisions prévalent en cas de contradiction. Aucun déploiement ni activation réelle n'est implicite.

## Ordre de travail actuel

- Phases 1 à 5 : socle livré, à préserver et consolider.
- Phase 5 bis : UI/UX, identité communautaire, utilisateurs/comptes locaux, Discord OAuth2, médias, badges et restauration (réservation uniquement).
- Carte 3D interactive uniquement, sans placement individuel.
- Compétitions internes et externes configurables par tournoi.
- Discord avancé : bot, rôles, salons, commandes, notifications.
- Looking For Team.
- Sécurité, performances, sauvegardes préparées sans destination, supervision, passation et préparation à la production (phase 6). Travaux transversaux à chaque lot.

L'ordre peut être adapté selon les dépendances. Chaque lot stable est déployé uniquement sur GAME dev après tests et CI ; les opérations réelles restent fermées. Voir le backlog pour l'état réel et les preuves.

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

Demandes du porteur du projet. Les priorités et les modalités ci-dessous sont proposées et restent à valider. La phase 5 étant livrée, réaliser les modules obligatoires selon le nouvel objectif ; conserver le CMS multi-éditions, FR/EN, le RBAC par périmètre et les verrous de mise en service.

### Ergonomie et administration (priorité proposée : haute, avant production)

- [ ] **UI/UX plus interactive** : barre de navigation supérieure fixe/sticky, retours explicites après enregistrement (succès, erreur, chargement), prévention des doubles soumissions, indication des modifications non enregistrées et confirmations pour les actions sensibles. Tester mobile, clavier, accessibilité et absence de masquage du contenu.
- [ ] **Améliorer la gestion des utilisateurs** : recherche et filtres combinables, pagination, fiche utilisateur centralisant profil, statut, rôles par édition/tournoi, sessions et participations autorisées ; faciliter les actions administratives sans contourner MFA, permissions, audit ni minimisation. Examiner les parcours déjà implémentés avant de les modifier.
- [ ] **Téléversement direct depuis l’édition d’un tournoi** : ajouter le chargement, la sélection et la prévisualisation des médias (logo, illustration, règlement PDF selon le champ) dans le formulaire d’édition du tournoi. Réutiliser la médiathèque, ses règles de publication, son stockage persistant et ses contrôles de périmètre ; pas de deuxième système de fichiers.
- [ ] **Création administrative de comptes sans adresse email** : permettre à un administrateur explicitement autorisé de créer un compte local avec un identifiant unique et un mécanisme sécurisé d’activation/remise des accès. Étudier l’intégration avec Better Auth sans fausse adresse email, sans affaiblir la vérification des comptes publics et sans récupération par email pour ces comptes. Imposer un changement de mot de passe initial si un secret temporaire est utilisé ; prévoir la récupération administrative auditée et la MFA obligatoire pour tout rôle administratif. Définir les usages et l’éligibilité de ces comptes aux inscriptions avant activation.

### Restauration (module complémentaire)

- [ ] **Onglet Restauration FR/EN** : menu administrable par édition avec catégories, descriptions, prix, disponibilité, horaires et informations allergènes à valider ; consultation publique.
- [ ] **Commandes** : panier, commande liée au participant ou à un identifiant de retrait, quantités, créneaux éventuels, suivi des états (en attente, confirmée, en préparation, prête, retirée, annulée). Prévoir le stock et les commandes concurrentes si une limite existe.
- [ ] **Administration restauration** : rôle dédié limité à l’édition, gestion du menu, des disponibilités, des commandes et du retrait. Réservation uniquement : aucun paiement intégré, aucun lien avec le registre financier ni modification des droits d’entrée ou de tournoi. Créneau de retrait obligatoire, capacité transactionnelle. Modalités de commande, annulation et retrait à valider.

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
- Valider les modalités de restauration, les créneaux, les stocks et les responsabilités ; aucun système de paiement intégré.
- Récupérer les plans de l’infrastructure et définir les zones à représenter.
- Recette FR/EN, mobile/desktop, sécurité, accessibilité, sauvegarde et non-régression avant déploiement sur GAME dev ; aucune mise en production implicite.

## État phase 5

Registre financier manuel, entrée incluse dans les tournois payants, tarifs figés, affectations/remboursements/compensations, QR EPC, rôles trésorerie/accueil, billets uniques et check-in explicite sont implémentés, sous verrous fermés. Aucun prestataire ou virement automatique. Voir phase-5-report.md et guides métier. Étape suivante : recette comité/trésorerie/accueil, validation légale/financière/conservation, sauvegarde indépendante, supervision et phase 6 de mise en service ; aucune ouverture ou promotion en production automatique.

## Objectif autonome — lot UX initial (3 décembre 2026)

Le socle phases 1–5 est réinventorié avant extension. Le lot initial consolide navigation sticky, fil d’Ariane, feedback accessible et protection des formulaires profil/CMS sans migration ni activation opérationnelle. Voir backlog.md et progress.md pour l’état vérifié, les preuves et les limites ; les autres contrôleurs restent à harmoniser. Le prochain lot porte sur username, pseudo, découvrabilité et avatars, fondations des modules communautaires.

## Identité communautaire — lot initial

Username canonique et réservations, pseudo conservé, bio/découvrabilité volontaires, avatar personnel recadré et stocké sur le volume existant : implémentation en recette, voir community-identity.md et progress.md. Les migrations 0014/0015 doivent être restaurées et répétées en isolation avant GAME dev. Aucune activation événementielle. Prochaine étape : recherche et invitations visuelles ID-03, puis administration des utilisateurs et comptes locaux/OAuth selon leurs dépendances.

## ID-03 — invitations visuelles

Lot suivant en recette : recherche authentifiée à consentement explicite pour les recherches partielles, sélection avatar/pseudo/@username et confirmation du destinataire, accord individuel conservé. Aucune ouverture des opérations événementielles. Les preuves et le commit effectivement déployé sont consignés dans progress.md avant passage au lot utilisateurs.

## Consolidation des périmètres et comptes locaux

ID-03 est déployé et vérifié sur 0e80b21 ; la consolidation QA-04 du panel élimine l’élargissement de users.read par un rôle sans rapport dans une autre édition. Tests de régression services/HTTP et requêtes filtrées réussis, publication en cours avant poursuite de USER-01.

USER-02 reste BLOCKED sur le support stable Better Auth de comptes réellement sans email (EXT-10), confirmé par documentation officielle, code 1.7.29 et registre npm. Aucun email fictif ni authentification parallèle. Voir local-accounts-study.md ; poursuivre les fonctionnalités indépendantes, sans considérer cette étude comme une implémentation.

## Consolidation du 4 décembre 2026

QA-04 déployé : isolation du panel par permission explicite et édition sélectionnée. USER-01 : annuaire et fiche privés vérifiés, guide [users.md](users.md) ; CI et déploiement suivis dans progress.md. Comptes sans email bloqués par le contrat Better Auth stable ; OAuth/LFT restent à implémenter, aucun ancien marquage de backlog ne vaut preuve.

## Badge implementation lot

Models, scoped selection, local printable PDFs and optional existing-ticket QR are being validated under an independent closed operator gate. Physical holder dimensions and print/phone recipe remain EXT-05/BADGE-03. See [badges.md](badges.md); deployment evidence is tracked in progress.md.

## Restauration en recette

FOOD-01–04 : catalogue bilingue à brouillons/publication, médias dédiés, créneaux, réservation/annulation transactionnelles, cuisine et retrait idempotent, rôle catering et outbox, duplication de structure sans données opérationnelles. Onze scénarios PostgreSQL dédiés et quatre parcours FR/EN mobile/desktop initiaux réussis. Corrections visuelles et scénarios de panne/réessai sont en validation ; CI et déploiement à suivre dans progress.md. Aucun menu officiel ni activation réelle. Guide catering.md.

FOOD-01–04 vérifiés localement : 13 scénarios dédiés, non-régression complète 106/106 avant les deux derniers cas, 44/44 Playwright avec upload de photo, 47 unitaires et restauration chiffrée isolée. Aucun déploiement restauration encore revendiqué ; suivre progress.md pour la CI et le commit effectivement livré.
