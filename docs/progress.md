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
