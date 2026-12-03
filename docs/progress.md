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
