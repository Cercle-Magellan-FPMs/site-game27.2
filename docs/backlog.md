# Backlog autonome GAME

Référence normative : [goal.md](goal.md), [AGENTS.md](../AGENTS.md), [decisions.md](decisions.md). Initialisation sur main 5652ebf ; vérifier le workspace et la réalité du déploiement avant de modifier les états. Les IDs restent stables. États : TODO, IN_PROGRESS, BLOCKED, IMPLEMENTED, VERIFIED, DEPLOYED. P0 = fondation/sécurité ; P1 = fonction obligatoire ; P2 = finalisation ou validation externe. Une priorité inférieure ne rend pas une tâche facultative. Chaque lot doit renseigner preuves, commit, CI, déploiement, limitations dans progress.md. Aucun test ou déploiement nouveau n'est revendiqué à l'initialisation.

| ID       | Priorité | Tâche                                                                                                 | Dépendances              | État initial |
| -------- | -------- | ----------------------------------------------------------------------------------------------------- | ------------------------ | ------------ |
| BASE-01  | P0       | Inventorier code, workspace, docs, CI, Dokploy et écarts phases 1–5 ; vérifier production auto deploy | Accès dev                | VERIFIED     |
| BASE-02  | P0       | Recette non-régression auth, CMS, inscriptions, finance, billets, accueil et permissions              | BASE-01                  | VERIFIED     |
| UX-01    | P0       | Navigation sticky, responsive et contexte édition                                                     | BASE-01                  | DEPLOYED     |
| UX-02    | P0       | Feedback intégré, loaders, erreurs, sauvegarde, formulaires et composants                             | BASE-01                  | IN_PROGRESS  |
| ID-01    | P0       | Username unique, pseudo, migration, découvrabilité                                                    | BASE-01                  | DEPLOYED     |
| ID-02    | P1       | Avatars locaux, profil et stockage sécurisé                                                           | ID-01                    | DEPLOYED     |
| ID-03    | P1       | Recherche, invitations par username et identité cohérente                                             | ID-01, ID-02             | DEPLOYED     |
| USER-01  | P1       | Liste, recherche, filtres, fiche utilisateur et actions scoped                                        | ID-01                    | DEPLOYED      |
| USER-02  | P1       | Étude Better Auth et vrais comptes sans email, récupération et MFA                                    | BASE-01, ID-01, EXT-10   | BLOCKED      |
| OAUTH-01 | P1       | Discord OAuth, liaison/dissociation sécurisée                                                         | ID-01                    | TODO          |
| OAUTH-02 | P1       | Sources pseudo/avatar, cache, synchro, panel et erreurs                                               | OAUTH-01, ID-02          | TODO         |
| OAUTH-03 | P2       | Recette OAuth réelle avec application dev                                                             | OAUTH-01–02, EXT-01      | TODO         |
| MEDIA-01 | P1       | Upload intégré aux formulaires et réutilisation médiathèque                                           | UX-02                    | DEPLOYED      |
| BADGE-01 | P1       | Modèles, permissions, sélection et déduplication                                                      | ID-01–02, MEDIA-01       | VERIFIED      |
| BADGE-02 | P1       | PDF individuel/lot, dimensions, QR facultatif et réimpression                                         | BADGE-01                 | VERIFIED      |
| BADGE-03 | P2       | Recette papier, dimensions porte-badges et scan                                                       | BADGE-02, EXT-05         | BLOCKED       |
| FOOD-01  | P1       | CMS menu, variantes, prix indicatifs, stocks, publication                                             | MEDIA-01                 | TODO         |
| FOOD-02  | P1       | Créneaux, panier, réservation, annulation et concurrence                                              | FOOD-01                  | TODO         |
| FOOD-03  | P1       | Rôle catering, vue cuisine, retrait idempotent, exports                                               | FOOD-02                  | TODO         |
| FOOD-04  | P1       | Notifications, verrous, duplication sûre, tests sans finance                                          | FOOD-02–03               | TODO         |
| MAP-01   | P1       | Moteur 3D, import modèle, zones, caméra et fallback 2D                                                | BASE-01, MEDIA-01        | TODO         |
| MAP-02   | P1       | Administration par édition et démonstration fictive                                                   | MAP-01                   | TODO         |
| MAP-03   | P2       | Modèle réel sur plans validés                                                                         | MAP-02, EXT-03           | TODO         |
| COMP-01  | P1       | Modes interne/externe/manuel, données et permissions                                                  | BASE-02                  | TODO         |
| COMP-02  | P1       | Brackets simple/double, groupes, seeding et calendrier                                                | COMP-01                  | TODO         |
| COMP-03  | P1       | Scores, propagation, forfaits, corrections, classement/publication                                    | COMP-02                  | TODO         |
| COMP-04  | P1       | Adaptateur externe concret, synchro et réconciliation simulées                                        | COMP-01                  | TODO         |
| COMP-05  | P2       | Recette fournisseur externe réelle                                                                    | COMP-04, EXT-04          | TODO         |
| BOT-01   | P1       | Bot, service dev, panneau configuration et dry-run                                                    | OAUTH-01, BASE-01        | TODO         |
| BOT-02   | P1       | Rôles gérés, salons tournoi/équipe, archivage                                                         | BOT-01                   | TODO         |
| BOT-03   | P1       | Slash commands et adhésion explicite                                                                  | BOT-01                   | TODO         |
| BOT-04   | P1       | Outbox Discord, notifications, préférences et retries                                                 | BOT-01, FOOD-03, COMP-03 | TODO         |
| BOT-05   | P2       | Recette bot sur serveur de test dédié                                                                 | BOT-01–04, EXT-02        | TODO         |
| LFT-01   | P1       | Annonces volontaires, recherche, critères, demandes/invitations                                       | ID-03                    | TODO          |
| LFT-02   | P1       | Expiration, signalement, modération et activations                                                    | LFT-01                   | TODO         |
| OPS-01   | P0       | Sauvegarde/restauration chiffrée, procédures rollback par lot                                         | BASE-01                  | IN_PROGRESS  |
| OPS-02   | P1       | Sauvegardes automatisables, rétention, supervision, adaptateurs distants sans destination             | OPS-01                   | IN_PROGRESS  |
| OPS-03   | P1       | Supervision app/DB/bot/outbox, alertes et procédures incident                                         | BASE-01, BOT-01          | TODO         |
| QA-01    | P0       | Revue sécurité et autorisations continue ; corrections                                                | BASE-01                  | IN_PROGRESS  |
| QA-02    | P1       | Accessibilité, charge, concurrence, performances et optimisation                                      | Lots fonctionnels        | TODO         |
| QA-03    | P1       | Recette transversale finale, CI/build, régression et déploiement                                      | Lots fonctionnels        | TODO         |
| QA-04    | P0       | Corriger le cumul indu de périmètres dans le panel utilisateurs, attributions et audit                | BASE-02                  | DEPLOYED      |
| READY-01 | P1       | Guides comité/responsables/trésorerie/accueil/restauration, passation et procédure future prod        | Lots fonctionnels        | TODO         |
| READY-02 | P1       | Checklist légale, conservation, financière, opérationnelle et activation                              | EXT-06–08                | TODO         |
| READY-03 | P1       | Bilan preuves et conditions restantes ; aucune activation/production                                  | QA-03, READY-01–02       | TODO         |

## Dépendances externes à confirmer

Les états ci-dessous reflètent les ressources non confirmées, pas une vérification d'indisponibilité sur la machine de l'agent. Vérifier d'abord les accès existants sans afficher de secrets. Poursuivre les tâches indépendantes.

| ID     | Ressource / décision                                                                                                                | État initial |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| EXT-01 | Application Discord dev, Client ID/Secret et callback                                                                               | BLOCKED      |
| EXT-02 | Bot Token, serveur Discord de test et autorisations dédiées                                                                         | BLOCKED      |
| EXT-03 | Plans/dimensions des amphithéâtres, zones et droits de publication                                                                  | BLOCKED      |
| EXT-04 | Fournisseur compétition et credentials de recette autorisés, sans dépense implicite                                                 | BLOCKED      |
| EXT-05 | Dimensions porte-badges, design et recette physique impression/scan                                                                 | BLOCKED      |
| EXT-06 | Règlements, tarifs, IBAN, modalités mineurs, annulations, accès et éligibilité comptes locaux                                       | BLOCKED      |
| EXT-07 | Confidentialité, conservation, fiscalité et responsables à valider                                                                  | BLOCKED      |
| EXT-08 | Menu/allergènes/prix/créneaux réels et recette Gmail/caméra Android/iOS autorisées                                                  | BLOCKED      |
| EXT-09 | Destination indépendante de sauvegarde (explicitement différée ; prérequis d'ouverture réelle, hors configuration de cet objectif)  | BLOCKED      |
| EXT-10 | Support Better Auth stable des comptes réellement sans email, sans adresse fictive ni auth parallèle (voir local-accounts-study.md) | BLOCKED      |

## Règles de suivi

- Ne pas déclarer un lot DEPLOYED sans preuve de CI, commit déployé et contrôles dev.
- Distinguer validation automatique et recette externe réelle ; une sous-tâche de recette peut rester BLOCKED alors que le code est vérifié et déployé sous verrou.
- Ajouter les bugs et dettes découvertes avec IDs stables, critères, priorités et dépendances ; ne pas supprimer une exigence pour terminer artificiellement.
- Les tâches de sécurité, sauvegarde et non-régression s'appliquent à chaque lot.

## Lot UX initial — 3 décembre 2026

BASE-01 : main propre et synchronisé sur cb15099 avant travaux ; dev réellement sur 5652ebf, API valide, application existante identifiée, dix services à 1/1. Auto Deploy désactivé pour ce dépôt. Aucun autre projet modifié.

UX-01 : déployé et vérifié sur 1771d11 (sticky, contexte et fil d’Ariane, liens actifs imbriqués, clavier/mobile et cibles sous l’en-tête). UX-02 reste IN_PROGRESS : composant de feedback et garde des brouillons/profils livrés dans ce lot ; harmonisation des autres contrôleurs et formulaires à poursuivre. Le sous-lot profil/CMS de UX-02 est déployé ; la tâche complète reste ouverte. Preuves détaillées dans progress.md.
