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
