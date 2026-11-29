# GAME — plateforme multi-éditions

Astro SSR Node, TypeScript, Tailwind, PostgreSQL 18, Drizzle et Better Auth. Site public FR/EN et phase 2 : comptes, profils, sessions, MFA et RBAC par UUID d’édition/tournoi. Aucun SSO externe.

Le déploiement autorisé reste exclusivement **Site GAME dev**. La bêta accepte la création de comptes pour toutes les adresses, sans invitation ni liste d’adresses. La vérification email reste obligatoire et les comptes publics reçoivent uniquement `user`. Les membres `comitee` peuvent configurer Gmail depuis le panel de leur édition ; le superadministrateur conserve cet accès. L’envoi attend cette configuration. Inscriptions au GAME, équipes et paiements ne sont pas implémentés.

## Installation

Node 26 LTS et npm. Versions exactes dans package.json/lockfile.

```sh
npm ci
npm run dev
```

Sans `DATABASE_URL`, le site public reste consultable et les comptes sont indisponibles. Pour le backend, configurer les variables privées décrites dans `.env.example`. Exporter l’environnement dans le terminal ou utiliser `node --env-file=.env ...` ; ne pas commiter `.env`.

PostgreSQL doit disposer d’un compte `game_migrate` propriétaire du schéma et d’un compte d’exécution non-superutilisateur `game_dev`. En local, `docker compose --profile backend up database` initialise ces rôles à partir de mots de passe locaux privés, avec un volume PG18 au bon emplacement. Utiliser `DATABASE_URL` avec le DNS `database` depuis le conteneur web. Configurer une clé privée `SMTP_SETTINGS_SECRET` de 32 caractères minimum pour chiffrer les identifiants Gmail du panel. Ne pas utiliser ce Compose sur Dokploy.

## Schéma et développement

```sh
npm run db:migrate
npm run db:seed
npm run dev
```

Les migrations utilisent `MIGRATION_DATABASE_URL` (opérateur uniquement), ou `DATABASE_URL` en environnement de test. Elles ne sont jamais lancées par chaque instance web. Le seed est idempotent : GAME 27, ses trois tournois, rôles et permissions ; aucun compte administrateur ou mot de passe par défaut.

Les UUID stables en DB sont associés aux identifiants historiques de `src/content` via `resource-ids.ts`. Le site public continue à utiliser ses contenus vérifiés ; le CMS et leur remplacement complet restent en phase 3.

## Vérifier

Configurer `TEST_DATABASE_URL` vers une vraie base PostgreSQL 18 **isolée nommée game_test**. Ces tests réinitialisent exclusivement leurs tables de comptes fictifs. Ne jamais utiliser une base de production.

```sh
npm run check
npm test
npm run test:integration
npm run build
npx playwright install chromium
npm run test:e2e
npm run test:backup
```

Les tests d’intégration démarrent un SMTP local sans relais. Avec `TEST_DATABASE_URL`, Playwright démarre sa fixture SMTP/boîte de test et le serveur compilé ; sans cette variable, seuls les contrôles vitrine fonctionnent. La suite backend navigateur ne doit pas être considérée exécutée si cette variable est absente.

La restauration chiffrée de test exige age et les clients PostgreSQL 18 (`PG_BIN_DIR` si nécessaire). La CI exécute typage, tests unitaires, intégration, restauration chiffrée, Playwright et Docker. Elle n’a aucune étape de déploiement.

## Exploitation

- `/health` : processus ; `/ready` : connexion DB, migration présente et SMTP joignable.
- `/{fr|en}/account/` : compte, profil et sécurité.
- `/{fr|en}/admin/` : utilisateurs, rôles et audit ; MFA effective requise.
- Staging : `APP_ENV=staging`, `PUBLIC_SIGNUP_ENABLED=true`, `REAL_DATA_COLLECTION_ENABLED=true` pour la bêta ouverte. Les valeurs par défaut de `.env.example` ferment les créations de comptes. Gmail se configure dans `/{lang}/admin/mail/`. Aucun Mailpit n’est requis ; sans SMTP configuré, `/ready` reste à 503 et l’interface précise cette attente.
- Première attribution superadmin : uniquement via CLI, compte vérifié, secret éphémère à usage unique et MFA obligatoire.

Lire [authentification](docs/authentication.md), [sécurité](docs/security.md), [sauvegardes/restauration](docs/backup-restore.md), [déploiement](docs/deployment.md), [architecture](docs/architecture.md), [permissions](docs/permissions.md) et [questions ouvertes](docs/open-questions.md).

Aucune destination de sauvegarde indépendante n’est encore configurée. Les outils et un test réel de restauration sont fournis ; aucune sauvegarde automatisée hors site n’est revendiquée.
