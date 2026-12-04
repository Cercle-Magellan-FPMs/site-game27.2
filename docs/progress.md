# Avancement et preuves — GAME

## Initialisation documentaire — 3 décembre 2026

Référence GitHub inspectée : `5652ebf39184bf781c11ed7298315d6da6f04140` sur main. Le dépôt contient les rapports phases 2–5, les guides métier, la roadmap et une CI Quality (typage, unitaires, PostgreSQL, restauration, build, Playwright et Docker). Aucun AGENTS.md ni rapport phase 5 bis n'était présent sur cette référence.

Les consignes, l'objectif global, le backlog et les décisions sont initialisés à partir des choix explicites du porteur. Aucun changement applicatif, migration ou déploiement n'est réalisé par cette initialisation.

### Dernière livraison déclarée (phase 5)

Source : [phase-5-report.md](phase-5-report.md), rapport de l'agent transmis par le porteur. Le commit de référence est présent sur GitHub ; les contrôles serveur ci-dessous ne sont pas revérifiés dans cette initialisation.

- GAME dev déclaré déployé sur 5652ebf ; 43 tables applicatives.
- Tarification avec entrée incluse, registre manuel, rapprochements, ajustements, remboursements enregistrés, QR EPC, billet individuel révocable, check-in et rôles trésorerie/accueil.
- Tests annoncés : 24 unitaires, 79 intégration PostgreSQL, 38 Playwright, CI verte ; sauvegarde chiffrée/restauration isolée.
- Contrôles annoncés : 32 pages HTTPS, /health et /ready à 200, app ~66 Mio RAM, DB ~53 Mio, CPU quasi nul ; production et autres services inchangés.
- Verrous événementiels fermés ; création de comptes ouverte.
- Limites : sauvegarde indépendante non configurée, recette caméra Android/iOS et Gmail réelle, décisions officielles/légales à valider.

### Prochaine action

Après git pull, examiner les travaux locaux et le serveur (BASE-01), vérifier l'absence d'Auto Deploy de production avant tout nouveau push fonctionnel, réconcilier le backlog et commencer le prochain lot utile. Aucun travail déjà effectué localement ne doit être écrasé.

## Modèle de journal à compléter par lot

- Date, IDs backlog et objectif du lot :
- État avant/après, fonctionnalités et limites :
- Migrations et vérification de restauration/rollback :
- Tests locaux et CI (commandes, résultats, liens) :
- Commit(s) et image/version réellement déployée :
- Contrôles dev (HTTPS, health/ready, parcours, logs, CPU/RAM/disque, données préservées) :
- Contrôles hors périmètre (production/autres services inchangés) :
- Recettes réelles versus simulations :
- Blocages externes, action attendue et prochaine tâche :

Ne pas inclure de secrets ou données personnelles. Ce journal n'est pas une preuve d'exécution tant que les résultats ne sont pas constatés. Voir backlog.md pour les tâches et decisions.md pour les choix.

## Lot UX initial — 3 décembre 2026 — déployé

- BASE-01 : checkout main cb15099 synchronisé, propre avant intervention. API Dokploy valide ; projet Site GAME dev et application existante confirmés. Version réellement déployée 5652ebf. Dix services à 1/1 ; VM 7 941 Mio RAM, ~6 435 Mio disponibles, swap 2 047 Mio inutilisé, disque ~17 Go libres (41 % occupé). /health, /ready, /fr/ et /en/ à 200. Vérification lecture seule ; aucune configuration serveur modifiée.
- Inventaire : socle phases 1–5 présent, 43 tables applicatives. Les modules identité communautaire, restauration, badges, carte, compétition, OAuth/bot Discord et LFT du backlog restent à développer. Les rapports historiques ne valent pas preuve de ces nouveaux modules.
- BASE-02 : typage initial 123 fichiers, zéro erreur/avertissement ; 24 unitaires et 79 intégration PostgreSQL réels réussis. Audit npm production : aucune vulnérabilité connue. Base de tests locale isolée, aucune identité réelle utilisée.
- UX-01/UX-02 : navigation sticky, contexte imbriqué, fil d’Ariane, fermeture mobile au clavier, compensation de hauteur d’en-tête. Feedback attente/succès/erreur textuel et accessible pour comptes et sauvegarde CMS. Brouillons/profils protégés contre une sortie involontaire ; saisie conservée en cas d’erreur ; sauvegarde CMS accessible en bas de fenêtre. État de formulaire uniquement en mémoire, aucun stockage navigateur de données personnelles.
- Recette : 40 tests Playwright réussis FR/EN, mobile/desktop, dont panne de sauvegarde profil, conflit CMS, conservation de saisie, abandon refusé, réessai, navigation et accessibilité ; typage final de 125 fichiers sans erreur, avertissement ni hint. Build Astro réussi. Les champs sont gelés pendant une requête pour éviter de perdre une saisie concurrente. Aucun succès avant confirmation du serveur. Aucun schéma, secret, configuration Gmail ou verrou modifié.
- Sauvegarde chiffrée cohérente DB/médias/paramètres effectuée ; restauration PostgreSQL réelle isolée et réexécution des migrations/seed sans perte des empreintes des données existantes. Paramètres déchiffrés en mémoire et vérifiés ; archive média vérifiée (aucun fichier téléversé préexistant). Application dev reprise après capture ; aucun autre service suspendu. Aucune destination distante ni planification activée.
- Commit déployé : 1771d112bd9b9844d99829ccdc40929daf06c144. [CI Quality 47189503795](https://github.com/Cercle-Magellan-FPMs/site-game27.2/actions/runs/47189503795) réussie, y compris PostgreSQL, restauration, Playwright et Docker. Déploiement Dokploy XQpi9GA0T69Yfq3Q3x27F terminé sur l’application existante uniquement. Conteneur node healthy, logs sans erreur, 32 pages HTTPS contrôlées et 10 ressources statiques sans panne ni violation axe/overflow. App ~52,37 Mio et DB ~53,02 Mio, CPU 0 % au relevé ; RAM VM disponible ~6 323 Mio, disque ~16 Go libres. Toutes les empreintes des données initiales conservées ; sonde média vérifiée après remplacement du conteneur puis supprimée. Les neuf autres services gardent leur version et image et restent 1/1. Paramètres privés, Gmail, clés, domaine, réseau, ouverture des comptes et six verrous fermés inchangés. /health et /ready à 200. UX-02 reste partiel ; contrôleurs d’inscriptions/finance et formulaires complexes à harmoniser. Prochaine tâche : identité communautaire après livraison stable de ce lot.

## Identité communautaire — préparation du lot suivant

ID-01 en cours : username choisi et facultatif à la transition, forme canonique 3–24 lettres ASCII/chiffres/underscores, noms réservés, historique de réservation conservé même après suppression, bio facultative et découvrabilité désactivée par défaut. Pseudo existant préservé ; aucune dérivation depuis l’email, aucune modification des UUID ou de l’authentification. Migration additive locale 0014 préparée ; non exécutée sur GAME dev. Tests de concurrence et de confidentialité en cours sur PostgreSQL isolé. Recherche communautaire et avatars restent à implémenter ; aucune fonctionnalité fictive présentée comme active.

### Recette du lot identité local

- 38 tests unitaires, 83 tests d’intégration PostgreSQL et 40 tests Playwright réussis. Typage 131 fichiers, aucun diagnostic ; build Astro réussi. SMTP simulé et comptes fictifs uniquement. Parcours FR/EN mobile/desktop : username canonique après rechargement, bio, découvrabilité fermée par défaut, aperçu/recadrage au clavier, téléversement, persistance au rechargement, suppression et axe. Tests des conflits/retry du profil conservés.
- Tests serveur : collisions concurrentes de usernames, conservation des anciennes réservations après renommage/suppression, rôle injecté refusé, maintien des UUID/pseudos et compatibilité d’un client ancien. Avatar : orientation, carré WebP 256, EXIF retiré, limites/raster stricts, origine, confidentialité anonyme, propriété depuis la session, remplacement et nettoyage de l’ancien fichier.
- Sauvegarde chiffrée cohérente DB/médias/paramètres et restauration de la base réelle réussies ; migrations 0014/0015 et seed idempotent répétés dans la copie isolée sans modification des anciennes valeurs. Privilèges PostgreSQL par défaut vérifiés : les nouvelles tables seront accessibles au runtime non-superutilisateur. Empreintes projetées sur les colonnes d’origine pour vérifier les valeurs historiques malgré l’ajout de colonnes. Aucune migration sur la base active à ce stade ; attente de la CI avant migration et déploiement identité. Les anciennes données, les six verrous et les clés/Gmail seront à nouveau comparés après livraison.

### Déploiement identité — 3 décembre 2026

- Commit réellement déployé a092e7e17d6e2e0bf0f03fc4c80ce35b94d49fbe ; [CI Quality 47192707299](https://github.com/Cercle-Magellan-FPMs/site-game27.2/actions/runs/47192707299) réussie. Migrations 0014/0015 et seed exécutés avec le compte migrateur après sauvegarde/restauration, hors HTTP. Schéma à 44 tables ; droits runtime effectifs vérifiés depuis le conteneur web.
- Déploiement SVCV5epTZn67Jl_sdk2JA terminé uniquement sur Site GAME dev. Node non privilégié, conteneur healthy ; /health, /ready et avatar de secours HTTPS à 200. 32 pages et 11 ressources statiques vérifiées FR/EN mobile/desktop sans erreur ni violation axe/overflow ; logs sans erreur.
- Toutes les anciennes valeurs des 42 tables hors rate limiter préservées, y compris comptes, profils, MFA, sessions, CMS, permissions et Gmail. Fichiers et paramètres privés inchangés, sonde de persistance média confirmée puis retirée. Neuf autres services : versions/images inchangées et 1/1. Aucun changement de réseau, domaine, collecte de bêta ou verrous opérationnels.
- App ~52,3 Mio CPU 0 %, DB ~53,15 Mio CPU 0,03 %, ~6 316 Mio disponibles sur la VM, ~16 Go de disque libres (46 % occupé). Aucun service supplémentaire créé.
- Les parcours personnels ont été testés sur PostgreSQL réel isolé et en CI avec SMTP simulé. Aucun compte réel modifié ni fausse vérification email injectée sur dev pour ces tests. Recette propriétaire sur le domaine : Mon compte → Mon profil → choix du username, upload/recadrage d’une image autorisée, rechargement puis suppression. Les sources Discord et la recherche restent distinctes de ce déploiement.

## ID-03 — recherche et invitations visuelles — en cours

Recherche de joueurs connectés vérifiés, identifiant exact partagé ou recherche partielle de pseudo/username et Discord autorisée par la découvrabilité ; dix résultats maximum, trente requêtes/minute, aucune liste anonyme ni coordonnée/nom administratif. Sélection visuelle avatar/pseudo/@username, confirmation avant envoi et acceptation individuelle conservée. Le ciblage reste UUID côté serveur ; les champs UUID bruts sont retirés des interactions courantes. L’invitation par email connu reste disponible dans un volet secondaire, sans dévoiler celui du destinataire.

84 tests PostgreSQL réussis, notamment recherche directe et HTTP, confidentialité, opt-in, casse, caractères de wildcard littéraux, refus anonyme/comptes désactivés et rate limiting. La recette navigateur a identifié un double gestionnaire de confirmation dans le test ajouté ; corrigé, ainsi que les sélecteurs désormais basés sur pseudo + @username. Les 40 tests Playwright sont ensuite réussis, avec recherche exacte, sélection visuelle sans email/UUID, confirmation, acceptation, composition et transfert du capitaine. Typage 135 fichiers sans diagnostic et build Astro réussis. CI et déploiement du lot restent à vérifier après publication. Aucune migration supplémentaire ni activation événementielle.

## QA-04 — cumul des rôles et isolation administrative — en cours

La revue de USER-01 a identifié que adminState réunissait les éditions de toutes les permissions du compte. Un rôle limité dans B pouvait ainsi élargir le résultat d’une requête autorisée pour les utilisateurs de A. Reproduction dans PostgreSQL isolé : test rouge sur la présence de B dans les éditions retournées. Aucune donnée réelle consultée pour reproduire ce cas.

Correction : seules les éditions portant explicitement users.read alimentent le sélecteur. Tournois, attributions et audit utilisent l’édition sélectionnée ; un rôle sans cette permission ne peut pas élargir le périmètre. Un superadmin conserve le choix de toutes les éditions, et ses requêtes explicitement filtrées respectent aussi ce choix.

Le test reproduisant le défaut passe après correction, couvre services et HTTP, refus de substitution d’édition, cumul de droits légitimes avec sélection de A/B et retrait immédiat d’une attribution. Typage sans diagnostic ; suite complète et scénario global filtré en vérification. Pas de migration, de changement de rôles existants ou d’activation. Les fonctions étendues de USER-01 restent à implémenter après cette consolidation.

OPS-01 est en cours de consolidation : sauvegardes chiffrées cohérentes et restaurations isolées réelles validées pour chaque lot déjà déployé. Les preuves sont consignées ci-dessus ; automatisation/rotation/supervision et finalisation des procédures restent des tâches distinctes. Aucun stockage indépendant ni planification distante active.

## USER-02 — étude native Better Auth

Dernière stable vérifiée au registre : 1.7.29, identique à la dépendance installée. Documentation officielle et source locale concordantes : email reste requis ; plugin username conserve signUp.email, anonymous crée une adresse de remplacement interdite. Le support de User.email nullable est suivi en amont sous #9124, changement majeur encore ouvert. Voir local-accounts-study.md.

USER-02 est BLOCKED sur ce support stable, conformément à l’exception prévue par goal.md. Aucun contournement, compte fictivement vérifié, modification de schéma email, secret ou dépendance. La permission, activation à usage unique, récupération et MFA des futurs comptes locaux ne sont pas déclarées réalisées. Les autres tâches restent réalisables et continuent ; l’objectif global reste actif.

### Déploiement ID-03 — 3 décembre 2026

- Commit réellement déployé : 0e80b21f6de2c23ad0032cf3378c063dffe03bec ; [CI Quality 47194992243](https://github.com/Cercle-Magellan-FPMs/site-game27.2/actions/runs/47194992243) réussie. Sauvegarde chiffrée fraîche et restauration isolée DB/médias/paramètres vérifiées, aucun changement de schéma nécessaire. Déploiement Dokploy KaQVL6Z3E5aN6WwK5pgP- terminé sur l’application existante uniquement.
- Node non privilégié, conteneur healthy, logs sans erreur. /health et /ready HTTPS à 200 ; /api/players et /api/avatar refusent l’anonyme à 401. 32 pages FR/EN mobile/desktop et 11 ressources statiques sans panne ni violation axe/overflow. Données des 43 tables hors rate limiter préservées, clés/Gmail/paramètres inchangés, sonde média vérifiée après remplacement du conteneur puis retirée.
- App ~51,91 Mio, DB ~53,17 Mio, CPU 0 % au relevé, ~6 298 Mio disponibles et ~16 Go de disque libres (47 % occupé). Les neuf autres services gardent leur version/image et 1/1. Aucun service supplémentaire, migration ou activation ; les six verrous restent false et les comptes de bêta restent ouverts.
- Les invitations complètes ont été testées en base isolée/CI avec SMTP simulé, pas envoyées à des personnes réelles sur le domaine. L’envoi réel reste fermé par les verrous événementiels. Prochaine tâche : correctif de périmètres QA-04 puis fonctions du panel utilisateurs.

### Vérification QA-04 avant publication

38 unitaires, 85 tests d’intégration PostgreSQL et 40 Playwright réussis ; scénario final supplémentaire de requête filtrée du superadmin réussi. Typage 135 fichiers sans diagnostic, build Astro réussi. Le test a échoué avant correction puis réussi après, avec vérification HTTP et services de l’isolation A/B et du retrait immédiat. Sauvegarde fraîche/restauration préparées pour le lot ; attente de CI puis déploiement uniquement sur dev.

### Déploiement QA-04 — 3 décembre 2026

Commit 9dbc6665c6bdb449c780ec7a6adaa97143f5ff04 réellement déployé, CI Quality 47197449676 réussie, déploiement Dokploy 1WNh403FXDyMGX3g3vcy6 terminé. Sauvegarde chiffrée et restauration isolée vérifiées ; aucun changement de schéma. Les 43 tables hors rate limiter conservent leurs valeurs ; paramètres, clés et Gmail inchangés. /health et /ready HTTPS 200, 32 pages FR/EN mobile/desktop et 11 ressources sans panne ni violation axe/overflow. Node non privilégié et healthy, logs sans erreur, sonde média persistante vérifiée puis retirée. Neuf autres services inchangés, dix services à 1/1. App 52,52 Mio, DB 53,17 Mio, CPU au repos 0 %, VM disponible 6 378 Mio, disque 48 % occupé. Six verrous toujours fermés et bêta conservée.

## USER-01 — annuaire et fiche — 4 décembre 2026

Annuaire multicritère paginé, tri et filtres combinables, identités communautaires, fiche avec rubriques indépendamment autorisées et actions natives réauthentifiées. Contrôle du contexte édition/tournoi, recherche visuelle des responsables et identité humaine dans attributions/audit. Profil administratif sans modification du consentement du propriétaire ; langue et contexte conservés. Guide users.md. Aucun nouveau schéma, service ou activation.

89 tests d’intégration PostgreSQL réussis sur une nouvelle base isolée ; 40 Playwright réussis FR/EN desktop/mobile (41,9 s), dont recherche, fiche, modification, rôles, reset capturé, révocation et désactivation/réactivation. Contrôles HTTP/services : cloisonnement, substitutions UUID, retrait immédiat, contacts masqués, conservation des finances/QR, consentement et acteur d’audit. Test du catalogue de plus de 500 rôles. Captures fictives inspectées et axe/overflow vérifiés.

L’ancien cluster temporaire de test avait perdu ses fichiers après nettoyage du répertoire temporaire ; le premier essai échouait donc pour une cause locale. Il a été remplacé par un cluster PostgreSQL 18 isolé hors dépôt, puis la suite a été réexécutée avec succès. Aucun impact sur PostgreSQL GAME dev. Une première sauvegarde a échoué faute de tunnel SSH local encore ouvert ; le conteneur dev a été repris dans finally. Tunnel privé rétabli, nouvelle capture/restauration en cours ; aucun déploiement avant vérification.

Réconciliation du backlog : USER-01 n’était pas déployé, OAuth-01 et LFT-01 n’ont pas d’implémentation ni preuve dans le dépôt. Leurs états prématurés ont été corrigés sans supprimer leurs exigences. QA-04 est désormais DEPLOYED sur preuves. UX-02 reste partiel ; révisions concurrentes du profil et harmonisation des autres formulaires à poursuivre.

### Validation du lot utilisateurs avant CI

38 unitaires réussis ; typage 144 fichiers sans diagnostic ; build Astro réussi ; audit npm de production : zéro vulnérabilité connue au contrôle. Nouvelle sauvegarde chiffrée cohérente DB/médias/paramètres réussie, restauration isolée puis migrations déjà appliquées/seed idempotent : empreintes historiques inchangées. Aucun média utilisateur à restaurer dans l’archive actuelle ; une sonde privée de persistance sera contrôlée au redéploiement. Ressources préalables : 6 409 Mio disponibles, 17 Go de disque libres (41 % occupé), dix services à 1/1. Aucun changement de schéma nécessaire. Le contrôle visuel desktop a conduit à une grille de filtres compacte ; les quatre parcours FR/EN mobile/desktop sont revérifiés après cette modification CSS. CI et livraison restent à confirmer.

## MEDIA-01 - televersement integre - preparation du lot

Un composant client commun remplace les selecteurs de references seuls dans les formulaires CMS. Upload prive, perimetre du tournoi existant, alt FR/EN, progression reelle et etape de traitement, apercu, retrait/reutilisation et erreur conservant la saisie. Pas de publication implicite, migration ou service.

38 unitaires et typage 145 fichiers sans diagnostic ; build Astro reussi. Suite complete : 40 Playwright reussis apres correction d'une interaction possible avec l'ancien formulaire pendant sa sauvegarde (formulaire inert jusqu'a la reponse serveur). Quatre parcours CMS FR/EN mobile/desktop reussis ensuite avec ajout du PDF : contenu invalide refuse, retry, image et PDF prives, references conservees au rechargement du brouillon, retrait et selection dans la bibliotheque. Requete volontairement retardee : progression pending, aucune reference ni reussite prematuree, sauvegarde bloquee pendant le transfert. Axe et controle d'overflow inclus. Les captures n'utilisent que les comptes fictifs.

Une premiere execution du nouveau test trouvait deux champs d'alt dans la mediatheque (formulaire d'ajout et carte du fichier existant) ; selecteur de test restreint au formulaire d'ajout. Aucun assouplissement d'assertion de securite. Les tests backend existants de conversion PDF, EXIF, portees et references restent applicables ; aucun service serveur modifie dans ce lot. CI et deploiement restent a effectuer.

### USER-01 deployed - 4 December 2026

Commit f9e2ce27466407e5bd9e7d94365725ea3a9f4486; Quality CI 47300076231 successful, including PostgreSQL, backup restore, Playwright and Docker. Dokploy deployment PzUawM09vEwGiQcZW1siv done on the existing GAME dev app only. No schema migration. All original values in the 43 preservation tables unchanged; runtime/migrator remain non-superusers. Application configuration, Gmail, keys, media mount and operational gates preserved; signup/collection remain as authorised.

Node user, container healthy/running, four startup log lines and no errors. HTTPS /health and /ready 200; anonymous private APIs refused. 32 FR/EN mobile/desktop pages and 11 static assets passed accessibility, overflow and HTTP/script-error checks. Generated private media probe survived container replacement and was removed. Nine other service specs/images unchanged, all ten services 1/1.

During public verification: app 123.1 MiB / CPU 9.57%, DB 61.69 MiB / CPU 1.52%, VM 6250 MiB available, swap unused, disk 44% occupied / 16 GB free. No new service, network or production change. Authenticated actions were verified on isolated PostgreSQL and in CI with fictional accounts and simulated SMTP, without altering real accounts on dev.

The local API reader initially treated Dokploy's empty successful deploy response as an error. Deployment status was checked before any retry; the request had been accepted. Reader corrected; no duplicate deployment requested. Next lot MEDIA-01 remains separate.

### MEDIA-01 validation before CI

Full 40-browser regression suite passed after the save interaction correction; four extended FR/EN mobile/desktop CMS scenarios with PDF then passed. Final type check: 146 files, no diagnostic; 38 unit tests passed. No backend/schema/dependency changes, existing 89 PostgreSQL integration checks retained for CI. Inline images/PDF, invalid content, retry, pending progression, save lock, private access, reuse/removal and axe are covered. Uploaded files remain private until the established approval/publication flow. Backup, CI and dev deployment pending.

Fresh MEDIA-01 backup/restore passed: encrypted DB, media and app parameters, all original preservation fingerprints unchanged after isolated restore and idempotent seed. Current dev commit f9e2ce2, healthy; 6271 MiB available and 16 GB disk free before this lot. No active DB migration required. Auto Deploy checked again: only GAME dev targets this repository, disabled.

### MEDIA-01 deployed - 4 December 2026

Commit b1bbc685b672c89791eef0ee58332c2500f5b052, Quality CI 47302442040 successful; Dokploy skjcWGyd_eNTvq_23XZg1 done on GAME dev only. No migration. Fresh encrypted backup/isolated restore passed; all original values in 43 preservation tables unchanged. Configuration, Gmail, keys, mount and operational gates unchanged. Public signup/collection preserved.

Container healthy/running as node, four startup lines without errors. HTTPS /health and /ready 200. Private media probe persisted across replacement and was removed. Nine other service specs/images unchanged, all ten services 1/1. Thirty-two public/auth pages and eleven assets passed FR/EN mobile/desktop, axe, overflow and HTTP/script-error checks. The final pass explicitly checked signup/forgot routes without redirects (earlier aliases could redirect to login); no forms submitted or real accounts changed.

During public checks: app 92.57 MiB / CPU 9.99%, DB 61.72 MiB / CPU 1.45%, VM available 6253 MiB, swap unused, disk 45% occupied / 16 GB free. No new service, network or production change.

## BADGE-01/02 - implementation and validation in progress

Edition-scoped templates, optimistic revisions and logo FK/protection; human selection by edition/tournament/team/account/status, deduplicated and paginated; pure local PDF rendering, individual or sheets, physical mm/bleed/crop marks, avatar conversion/fallback, optional existing-ticket QR and separate field permissions. Independent BADGE_EXPORTS_ENABLED gate defaults false; templates start disabled. No real activation, account creation, payment, ticket issuance or attendance mutation.

43 unit checks pass. Six new PostgreSQL scenarios passed, including concurrent edits, direct service/HTTP UUID isolation, immediate permission removal, private previews, closed gates, deduplication, logo rights and references, international text/page geometry, decoded ticket QR and revocation without issuance/check-in. Four FR/EN desktop/mobile UI scenarios passed for template/preview/export on isolated fictional accounts; private cache directives are now explicit in middleware too.

PDF pages rendered and inspected, including Greek, Cyrillic, Japanese, Korean and Arabic. Explicit bidi runs and whole-run Fontkit shaping correct word order; font sources/licences pinned at build, no runtime download. Missing glyphs or unreadable overflow reject real output. A WebP avatar conversion to PNG was added for PDFKit and is being verified. Physical holder/print/scan validation remains external.

Full integration run: 94/95 passed. The prior large-catalogue fixture reused globally unique static role names across reruns on the same isolated database. Fixture names now include their tournament UUID and its own catalogue is cleaned after the case; no assertion removed or production code relaxed. Rerunning the fixture and badges, then full regression before publication. No migration executed on GAME dev yet.

### Badges - final local validation before CI

Full PostgreSQL regression: 95/95 passed (354.39 s), including the re-executable large-catalogue fixture. Six badge scenarios passed again after final font/avatar adjustments. 43 unit checks, type check on 155 files without diagnostics, and Astro build passed. Full Playwright regression 40/40 passed (41.6 s); four extended CMS/badge paths passed again after the final localised validation/retry and avatar fallback improvements. Production npm audit: zero known vulnerabilities at this check.

Two PDF sheets were rendered and visually inspected. Exact mm sizes, pages, long text and Greek/Cyrillic/Arabic/Japanese/Korean/Hebrew/Devanagari/monochrome emoji were exercised; QR decoded from the generated PDF then invalid after ticket revocation. Real avatar WebP was converted and verified as an embedded PNG image in the PDF. Invalid geometry retains input and allows retry; no premature success while work is pending. Absent avatar uses the shared default SVG rather than a broken private image request.

Fresh encrypted DB/media/parameters backup and isolated restoration passed. Migrations 0016/0017 and idempotent seed rehearsed on that copy preserve all original table fingerprints; no active DB migration yet. Runtime/migrator separation retained. Readiness checks the new schema, while process health remains independent. CI will also build the Docker runtime with pinned font assets; a fresh snapshot/restoration will precede active migration after green CI.

BADGE-01/02 are VERIFIED locally, not deployed. BADGE-03 remains BLOCKED on actual holders/dimensions and physical print/phone recipe (EXT-05). All existing real-operation gates remain false; the new badge export gate is absent/false by default, templates disabled by default, and no data collection setting changed. Next stable lot after this delivery: catering reservations, without any financial coupling.

### Badges - deployment and pending operator checks

Commit 810520b39f51dced9530b2c29a970afc6589756f passed Quality CI 47315110514 (including Docker build/smoke test). A fresh encrypted DB/media/parameters backup and isolated restoration succeeded immediately before migrations. Migrations 0016/0017 and the additive permission seed were applied explicitly; no account was created. Dokploy deployment t5K30p-b9NUefe-9XiXKD was observed done on GAME dev only.

HTTPS /health and /ready returned 200. The independent public verification completed: 32 exact FR/EN mobile/desktop routes, 11 assets, no HTTP/script error, axe violation or overflow. Real export gates were not activated. No configuration environment mutation was requested by this lot.

The post-deployment SSH verification command (preservation fingerprints, runtime roles/fonts, container/logs/resources, other-service comparison and media probe verification/cleanup) was not executed: automatic approval review could not complete because of a usage limit, explicitly not a finding that the action was unsafe. Do not bypass this review. These checks remain pending, and BADGE-01/02 stay VERIFIED rather than claiming fully verified deployment. The generated private, unreferenced media probe still needs verification and cleanup when authorised tooling is available. Last resource figures are pre-deployment only, not a new post-deployment measurement.

Work continues locally on catering. Its initial domain schemas and four unit scenarios pass (47 unit tests total with the existing suites): independent closed defaults, unknown versus zero indicative prices, option validation, slot cutoffs and rejection of client-supplied financial fields. No catering DB schema, route, menu item, real reservation or financial integration has been created yet.

### Badges — post-deployment checks completed

Normal approval review became available again; checks resumed without bypass. Commit 810520b39f51dced9530b2c29a970afc6589756f confirmed. All original rows/columns in 43 preservation tables unchanged; additive permissions only. Configuration, Gmail, keys, mount and gates preserved. Container healthy, logs without errors, runtime game_dev non-superuser with badge DML privileges. Fictional in-memory PDF rendered using the actual runtime fonts; badge export gate remains closed. The generated private persistence probe had already been verified and cleaned in the preceding resumed check. No real account, template or ticket was changed.

Nine other service specs/images unchanged; ten services 1/1. Post-deployment measurement: app 67.43 MiB / CPU 16.94%, DB 53.23 MiB / CPU 0%, VM 6411 MiB available, swap unused, disk 48% / 15 GB free. These are point measurements, not sustained load capacity. Together with the previously recorded HTTPS and 32-page checks, BADGE-01/02 are DEPLOYED. Physical recipe remains blocked externally.

Catering now has eight additive draft schema tables and pure validation tests locally; no migration has been applied to GAME dev, no menu data or operational activation. Work continues on services and scope checks.

### Restauration — services et première recette locale

Huit tables additives générées localement (migration 0018, non appliquée à GAME dev). Services de menu/brouillon/publication, stocks/créneaux, panier/brouillon/confirmation/modification/annulation, cuisine/retrait idempotent, export minimisé et notifications internes. Rôle catering par édition sans finance/coordonnées/sessions. Photos privées réencodées, approbation distincte et protection des références. Duplication explicite de structure sans photos/commandes/créneaux actifs ; activations réinitialisées.

Onze scénarios PostgreSQL dédiés réussis (46,53 s), dont dernières portions/places concurrentes, replay, instantanés, versions, périmètres/MFA/retrait de rôle, CSRF, zéro écriture financière, médias privés/EXIF/références, variantes et annulation après préparation, duplication. Le générateur Drizzle avait placé une contrainte unique requise après les FK nouvelles : ordre corrigé avant toute migration active. Un import de fixture média manquant a ensuite été corrigé ; les onze scénarios passent sans assouplissement.

Typage 176 fichiers sans diagnostic et build Astro réussis. Les interfaces menu/admin/cuisine/participant sont en recette Playwright. Premier parcours bloqué sur le nom accessible d'un sélecteur enveloppé dans un label : libellés accessibles explicites ajoutés, recette à rejouer. Pas encore de CI, push ni déploiement de ce lot. Les verrous restent fermés sur GAME dev. Prochaines étapes : tests navigateur/visuels et de panne, non-régression complète, sauvegarde/restauration, CI puis livraison dev.

### Restauration — validation navigateur et restauration isolée

Les quatre parcours FR/EN mobile/desktop passent après corrections (8,4 s), avec conservation de saisie/retry après conflit, requête de réservation retenue avant réponse, aucune réussite prématurée, préparation/prête/retrait, absence de mutation financière, axe et overflow. Le contrôle visuel a conduit à compacter les cartes cuisine, aligner les contrôles, limiter la rubrique active au lien le plus précis et corriger le chemin de l'avatar de secours ; le chargement réel de cet avatar est désormais asserté. Aucun compte réel ni SMTP réel utilisé.

47 unitaires et typage 176 fichiers sans diagnostic ; build Astro réussi. La suite PostgreSQL complète (106 scénarios) est en cours, puis la suite navigateur complète sera rejouée. Le contrôle Prettier global signale également des fichiers générés/historiques déjà non conformes ; ne pas les réécrire en masse. Le périmètre modifié est contrôlé séparément. Audit npm à réessayer avec accès réseau normal (la première tentative en sandbox n'a pas atteint le registre), sans prétendre un résultat obtenu.

Nouvelle sauvegarde chiffrée cohérente DB/médias/paramètres, restauration isolée, migration 0018 et seed idempotent sur la copie : empreintes historiques préservées. Les médias restaurés actuels sont uniquement les références natives, aucun fichier uploadé dans l'archive ; une sonde privée de persistance sera contrôlée au redéploiement. Ressources préalables : 6391 Mio disponibles, swap inutilisé, disque 48 % / 15 Go libres, dix services 1/1. Auto Deploy désactivé ; seule GAME dev cible ce dépôt. Aucune migration active, aucun push ni déploiement restauration à ce stade.

Audit npm de production ensuite effectué avec accès au registre : zéro vulnérabilité connue. Prettier valide tous les fichiers modifiés reconnus (SQL et dotenv ignorés comme formats non pris en charge), sans réécriture des fichiers historiques. Panier enrichi des variantes/options et prix unitaires indicatifs avant confirmation ; contrôles de sélection et navigation du CMS gelés pendant une sauvegarde, changement de rubrique refusé pendant un upload actif. Ces dernières améliorations sont incluses dans la recette complète à venir.

### Restauration — validation finale locale avant CI

La non-régression PostgreSQL complète réussit : 106/106 en 416,57 s. Les 13 scénarios restauration réussissent ensuite (54,63 s) après ajout des cas édition archivée/produit épuisé et fiche utilisateur limitée à son édition. Le test de recherche initial supposait à tort un accès du comité aux emails privés : corrigé pour affirmer l'absence de recherche par email et la présence par pseudo autorisé, sans élargir le service.

Suite navigateur complète : 44/44 en 53,1 s. Les quatre parcours restauration ajoutent aussi upload depuis produit, approbation explicite des droits et photo réellement chargée, conservation après conflit/retry, pending sans réussite prématurée, préparation/prête/retrait, absence de mutation financière, FR/EN mobile/desktop et axe/overflow. Les quatre chemins CMS/badges existants restent verts. 47 unitaires, typage 176 fichiers sans diagnostic et build Astro réussis ; audit npm production zéro vulnérabilité connue.

Sauvegarde chiffrée et restauration isolée préalables vérifiées, avec 44 tables d'empreintes historiques préservées après migration/seed sur la copie. Le test automatisé de sauvegarde sur la base fictive est exécuté en complément. FOOD-01–04 sont VERIFIED localement, pas encore déployés. Aucun menu officiel, service supplémentaire, migration active ou activation réelle. CI/push puis livraison dev restent à effectuer.
