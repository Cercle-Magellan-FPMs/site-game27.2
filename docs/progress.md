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

## Lot UX initial — 3 décembre 2026 — en cours

- BASE-01 : checkout main cb15099 synchronisé, propre avant intervention. API Dokploy valide ; projet Site GAME dev et application existante confirmés. Version réellement déployée 5652ebf. Dix services à 1/1 ; VM 7 941 Mio RAM, ~6 435 Mio disponibles, swap 2 047 Mio inutilisé, disque ~17 Go libres (41 % occupé). /health, /ready, /fr/ et /en/ à 200. Vérification lecture seule ; aucune configuration serveur modifiée.
- Inventaire : socle phases 1–5 présent, 43 tables applicatives. Les modules identité communautaire, restauration, badges, carte, compétition, OAuth/bot Discord et LFT du backlog restent à développer. Les rapports historiques ne valent pas preuve de ces nouveaux modules.
- BASE-02 : typage initial 123 fichiers, zéro erreur/avertissement ; 24 unitaires et 79 intégration PostgreSQL réels réussis. Audit npm production : aucune vulnérabilité connue. Base de tests locale isolée, aucune identité réelle utilisée.
- UX-01/UX-02 : navigation sticky, contexte imbriqué, fil d’Ariane, fermeture mobile au clavier, compensation de hauteur d’en-tête. Feedback attente/succès/erreur textuel et accessible pour comptes et sauvegarde CMS. Brouillons/profils protégés contre une sortie involontaire ; saisie conservée en cas d’erreur ; sauvegarde CMS accessible en bas de fenêtre. État de formulaire uniquement en mémoire, aucun stockage navigateur de données personnelles.
- Recette : 40 tests Playwright réussis FR/EN, mobile/desktop, dont panne de sauvegarde profil, conflit CMS, conservation de saisie, abandon refusé, réessai, navigation et accessibilité ; typage final de 125 fichiers sans erreur, avertissement ni hint. Build Astro réussi. Les champs sont gelés pendant une requête pour éviter de perdre une saisie concurrente. Aucun succès avant confirmation du serveur. Aucun schéma, secret, configuration Gmail ou verrou modifié.
- Sauvegarde chiffrée cohérente DB/médias/paramètres effectuée ; restauration PostgreSQL réelle isolée et réexécution des migrations/seed sans perte des empreintes des données existantes. Paramètres déchiffrés en mémoire et vérifiés ; archive média vérifiée (aucun fichier téléversé préexistant). Application dev reprise après capture ; aucun autre service suspendu. Aucune destination distante ni planification activée.
- CI, commit et déploiement du lot : à compléter après contrôles finaux. UX-02 reste partiel ; contrôleurs d’inscriptions/finance et formulaires complexes à harmoniser. Prochaine tâche : identité communautaire après livraison stable de ce lot.
