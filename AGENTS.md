# GAME — Consignes permanentes des agents

## Mission et référence

Finaliser GAME dev en autonomie conformément à [docs/goal.md](docs/goal.md). Les décisions validées dans [docs/decisions.md](docs/decisions.md) et les présentes consignes prévalent sur les anciennes propositions contradictoires. Lire également [docs/backlog.md](docs/backlog.md), [docs/progress.md](docs/progress.md), [docs/roadmap.md](docs/roadmap.md), [docs/deployment.md](docs/deployment.md), [docs/security.md](docs/security.md) et les guides métier pertinents. Les rapports historiques ne doivent pas être réécrits pour masquer une limitation.

## Accès et périmètre

- Dépôt : https://github.com/Cercle-Magellan-FPMs/site-game27.2 ; branche main.
- Site : https://game-dev.magellan.fpms.ac.be/ ; Dokploy : https://dokploy.magellan.fpms.ac.be/ ; projet autorisé : Site GAME dev.
- SSH : `ssh -i ~/.ssh/id_ed25519 magellan@172.17.0.17`.
- Clé API Dokploy : `~/.config/dokploy/api-key` sur la machine de l'agent. Ne jamais afficher sa valeur.
- Astro SSR/TypeScript, Better Auth, PostgreSQL 18/Drizzle, game-dev-db, volume /app/data/media, Gmail existant, HTTP interne 4321, un réplica web.
- Réutiliser l'existant. Des services supplémentaires strictement dédiés à Site GAME dev sont autorisés si justifiés (notamment le bot Discord). Pas de service inutile ni de nouvelle exposition publique sans accord.

Interdiction de modifier la production, les autres services/projets, NPM, DNS, pfSense, Kubernetes, la configuration globale réseau/système/Dokploy ou le serveur Discord officiel. Lecture seule autorisée pour vérifier les dépendances et impacts. Ne pas réinitialiser la DB, les comptes, volumes, clés ou secrets. Préserver les travaux locaux et parallèles ; jamais de force-push ni de reset destructif.

## Autonomie et limites

Décider seul des choix techniques ordinaires : architecture interne, bibliothèques maintenues, migrations non destructives, composants UI, refactorisations justifiées, ordre des tâches, tests, corrections, documentation, commits et déploiement dev. Ne pas demander d'accord à chaque phase.

Demander une intervention uniquement pour les accès/secrets manquants, règles métier importantes non décidées, dépenses ou services payants, opérations irréversibles ou à risque significatif, nouvelles collectes sensibles, modifications du Discord officiel, activation réelle des opérations ou production. Une autorisation de développer ne vaut pas autorisation d'activer. Pour chaque blocage, décrire la décision ou ressource précise attendue, les risques et alternatives, préparer les parties réalisables, puis poursuivre les autres tâches. Ne jamais contourner une restriction de sécurité. Ne pas inventer d'informations officielles.

## Architecture, données et ergonomie

- Multi-éditions, FR/EN (interface, erreurs, notifications), PostgreSQL source de vérité, administration autonome via le CMS. Pas de fonctionnalité codée en dur pour GAME 27.
- Conserver UUID immuables pour les relations ; username, pseudo et avatar dans les interactions humaines. Distinguer brouillon, publication et activation. Ne jamais confondre identité et autorisation.
- Préserver comptes, profils, sessions, MFA, permissions, CMS, équipes, inscriptions, finances, billets, historique, médias et Gmail. Tarifs figés, entrée incluse dans les tournois payants ; restauration sans aucun couplage financier.
- Duplication d'édition sans participants, équipes, commandes, paiements, billets, résultats, anciennes attributions ni secrets ; paramètres à revoir et activations réinitialisées.
- Conserver l'identité rétro gaming et la palette Magellan, liberté d'améliorer les interfaces. Navigation sticky, design system cohérent, mobile/desktop, composants Astro et interactions client ciblées.
- Feedback intégré : texte, couleur, coche, loader, progression, messages contextuels, réessai, état non sauvegardé et statut actualisé. Toasts exceptionnels. Jamais de succès avant confirmation serveur ; ne pas dépendre uniquement de la couleur. Respecter clavier, contraste, annonces accessibles et prefers-reduced-motion.

## Sécurité

Conserver Better Auth (mécanismes officiellement supportés), MFA effective par session administrative, réauthentification récente pour opérations sensibles, RBAC serveur par UUID et scope édition/tournoi, permissions métier séparées, dernier superadmin protégé, retrait immédiat des droits, CSRF/origines, rate limiting, validation serveur/Zod, audit, cookies et sessions sécurisés. Protéger médias privés, exports, QR, données personnelles et intégrations. Contraintes SQL, transactions et idempotence pour les opérations concurrentes. Pas de cryptographie maison, de fausse adresse email, de vérification fictive, de fusion automatique de comptes sur simple email/pseudo, ni de droits GAME conférés par Discord.

Ne jamais inclure secrets, tokens, credentials, données personnelles ou sauvegardes dans Git, logs, captures ou rapports. Tests avec identités fictives, base isolée et SMTP/API simulés ou environnement dédié explicitement autorisé. Vérifier les dépendances et vulnérabilités ; ne pas affaiblir les tests pour rendre la CI verte.

## Cycle autonome par lot

1. Lire les consignes, le backlog, les décisions et l'avancement ; vérifier le workspace, main et l'état déployé. Ne pas réimplémenter l'existant.
2. Choisir la prochaine tâche utile réalisable ; fixer les critères d'acceptation et les dépendances. Mettre à jour son état.
3. Implémenter, tester, relire la sécurité et corriger les régressions. Typage/lint disponibles, unitaires, intégration PostgreSQL réelle, Playwright, build Docker, concurrence avec plusieurs connexions, isolation/RBAC, FR/EN, mobile/desktop, accessibilité et pannes externes selon risques.
4. Mettre à jour les guides, décisions, preuves et backlog. Avant chaque push, vérifier via Dokploy l'absence d'Auto Deploy de production ciblant ce dépôt/main. Si impossible, ne pas risquer un déploiement ; continuer localement.
5. Commit et push directement sur main (sans PR ni force-push), vérifier la CI verte ; préserver les modifications concurrentes.
6. Déployer chaque lot stable via l'API officielle Dokploy exclusivement sur Site GAME dev, après sauvegardes et migrations nécessaires.
7. Vérifier le commit réellement déployé, HTTPS, /health, /ready, routes concernées, logs, CPU/RAM/disque, persistance, données préservées et absence d'impact hors périmètre. Consigner les preuves.
8. Continuer avec le prochain lot sans attendre une validation intermédiaire.

## Déploiement, sauvegarde et rollback

Appliquer docs/deployment.md et docs/backup-restore.md. Avant migration : sauvegarde chiffrée cohérente DB/médias/paramètres, restauration isolée vérifiée, migrations versionnées compatibles et rôle migrateur distinct du runtime. Aucun lancement automatique de migration au démarrage web. Préserver clés, données et volumes. Ne pas restaurer sur la base active sans autorisation. En cas de régression critique, rollback compatible non destructif sur dev uniquement ; sinon bloquer le lot, documenter et demander assistance.

Préparer sauvegardes automatisables, chiffrement, restauration, rétention, supervision et adaptateurs vers stockage indépendant. Aucune destination distante à configurer pour l'instant. Ne pas présenter une sauvegarde hors site comme active.

## Verrous opérationnels

Préserver PUBLIC_SIGNUP_ENABLED, REAL_DATA_COLLECTION_ENABLED, configuration Gmail/Better Auth et paramètres de bêta existants. Maintenir à false les variables EVENT_REGISTRATIONS_ENABLED, NOTIFICATION_EMAILS_ENABLED, NOTIFICATION_WORKER_ENABLED, PAYMENTS_ENABLED, TICKETING_ENABLED, CHECK_IN_ENABLED. Ajouter des verrous indépendants pour restauration, compétitions, fournisseurs externes et synchronisation/bot Discord ; combiner activation opérateur et par édition/tournoi selon le module. Désactivés par défaut pour les opérations réelles. Le menu et les configurations non opérationnelles peuvent être préparés séparément.

OAuth Discord dev uniquement après configuration explicite d'une application dédiée et recette autorisée ; aucun message événementiel réel, transaction bancaire réelle ni changement du Discord officiel pendant les tests. Un défaut d'intégration facultative ne doit pas rendre le site indisponible.

## Suivi et clôture

Dans docs/backlog.md, conserver les IDs stables et les états TODO, IN_PROGRESS, BLOCKED, IMPLEMENTED, VERIFIED, DEPLOYED. Une tâche DEPLOYED nécessite preuves de vérification et déploiement ; noter séparément recette externe réelle et autorisation d'utilisation. Ne pas cocher une simulation comme intégration réelle. Documenter les décisions techniques et celles du porteur séparément.

Dans docs/progress.md, consigner par lot : périmètre, commit, tests/résultats, CI, déploiement, ressources, limites et prochaine tâche. Ne pas s'arrêter après chaque phase. Ne réduire ni périmètre ni critères d'acceptation sans validation. Continuer jusqu'à satisfaction de docs/goal.md ; si seules des dépendances externes subsistent, produire une clôture technique conditionnelle avec preuves et actions restantes, sans déclarer la mise en service effective.
