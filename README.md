# GAME — plateforme multi-éditions

Astro SSR Node, TypeScript, Tailwind, PostgreSQL 18, Drizzle et Better Auth. Site public FR/EN, comptes, MFA, RBAC par UUID et CMS multi-éditions, équipes, inscriptions, finances manuelles et accueil (phase 5). Aucun SSO externe.

Le déploiement autorisé reste exclusivement **Site GAME dev**. La bêta accepte la création de comptes pour toutes les adresses, sans invitation ni liste d’adresses. La vérification email reste obligatoire et les comptes publics reçoivent uniquement `user`. Les membres `comitee` peuvent configurer Gmail depuis le panel de leur édition ; le superadministrateur conserve cet accès. Gmail est déjà configuré sur GAME dev et reste conservé. Les équipes et inscriptions sont implémentées mais les nouvelles inscriptions événementielles restent désactivées à la livraison. Les paiements manuels, billets et accueil sont implémentés mais désactivés à la livraison.

## Installation

Node 26 LTS et npm. Versions exactes dans package.json/lockfile.

```sh
npm ci
npm run dev
```

PostgreSQL est désormais indispensable au site public et aux comptes. Une indisponibilité produit une réponse 503 explicite, sans retour silencieux aux anciens fichiers. Pour le backend, configurer les variables privées décrites dans `.env.example`. Exporter l’environnement dans le terminal ou utiliser `node --env-file=.env ...` ; ne pas commiter `.env`.

PostgreSQL doit disposer d’un compte `game_migrate` propriétaire du schéma et d’un compte d’exécution non-superutilisateur `game_dev`. En local, `docker compose --profile backend up database` initialise ces rôles à partir de mots de passe locaux privés, avec un volume PG18 au bon emplacement. Utiliser `DATABASE_URL` avec le DNS `database` depuis le conteneur web. Configurer une clé privée `SMTP_SETTINGS_SECRET` de 32 caractères minimum pour chiffrer les identifiants Gmail du panel. Ne pas utiliser ce Compose sur Dokploy.

## Schéma et développement

```sh
npm run db:migrate
npm run db:seed
npm run dev
```

Les migrations utilisent `MIGRATION_DATABASE_URL` (opérateur uniquement), ou `DATABASE_URL` en environnement de test. Elles ne sont jamais lancées par chaque instance web. Le seed est idempotent : GAME 27, ses trois tournois, rôles et permissions ; aucun compte administrateur ou mot de passe par défaut.

Les UUID stables en DB sont associés aux identifiants historiques de `src/content` via `resource-ids.ts`. PostgreSQL est la source de vérité publique. Le seed importe une seule fois les contenus vérifiés, sans écraser les modifications CMS ni ressusciter les suppressions. Voir [CMS](docs/cms.md) et [médiathèque](docs/media-storage.md).

## Vérifier

Configurer `TEST_DATABASE_URL` vers une vraie base PostgreSQL 18 **isolée nommée game_test**. Ces tests réinitialisent leurs tables de comptes et contenus fictifs. Ne jamais utiliser une base de production.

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

Les tests média exigent Poppler (`pdfinfo`, `pdftocairo`, `PDF_BIN_DIR` si nécessaire). La restauration chiffrée de test exige age et les clients PostgreSQL 18 (`PG_BIN_DIR` si nécessaire). La CI exécute typage, tests unitaires, intégration, restauration chiffrée, Playwright et Docker. Elle n’a aucune étape de déploiement.

## Exploitation

- `/health` : processus ; `/ready` : connexion DB, schéma CMS et outbox présents, stockage média accessible en écriture et SMTP joignable.
- `/{fr|en}/account/` : compte, profil et sécurité.
- `/{fr|en}/admin/` : CMS, utilisateurs, rôles, Gmail et audit ; MFA effective requise.
- Staging : `APP_ENV=staging`, `PUBLIC_SIGNUP_ENABLED=true`, `REAL_DATA_COLLECTION_ENABLED=true` pour la bêta ouverte. Les valeurs par défaut de `.env.example` ferment les créations de comptes. Gmail se configure dans `/{lang}/admin/mail/`. Aucun Mailpit n’est requis ; sans SMTP configuré, `/ready` reste à 503 et l’interface précise cette attente.
- Première attribution superadmin : uniquement via CLI, compte vérifié, secret éphémère à usage unique et MFA obligatoire.

Lire [authentification](docs/authentication.md), [sécurité](docs/security.md), [sauvegardes/restauration](docs/backup-restore.md), [déploiement](docs/deployment.md), [architecture](docs/architecture.md), [permissions](docs/permissions.md) et [questions ouvertes](docs/open-questions.md).

Aucune destination de sauvegarde indépendante n’est encore configurée. Les outils et un test réel de restauration sont fournis ; aucune sauvegarde automatisée hors site n’est revendiquée.

## Phase 4 — inscriptions fermées à la livraison

La création de comptes reste ouverte sur GAME dev. Les inscriptions réelles nécessitent **à la fois** `EVENT_REGISTRATIONS_ENABLED=true`, la collecte autorisée, l’activation publiée par le comité de l’édition et du tournoi, leur publication/confirmation et des périodes ouvertes. À la livraison, le verrou opérateur et les activations nouvelles restent fermés. Aucune date CMS ne suffit à les ouvrir.

L’espace participant contient inscriptions, équipes, invitations ciblées, tournois, formulaires privés, notifications et planning CMS. Le panel dispose de listes paginées, décisions, exceptions motivées, exports sélectionnés et communication. Les règles s’appliquent aux services et aux API, avec MFA administrative et périmètres UUID. Aucun paiement ni billet opérationnel.

Les emails événementiels utilisent une outbox PostgreSQL et Gmail existant. `NOTIFICATION_EMAILS_ENABLED` et `NOTIFICATION_WORKER_ENABLED` restent `false` à la livraison ; les emails d’authentification continuent normalement. Aucun nouveau service n’est nécessaire. Voir [inscriptions](docs/registrations.md), [équipes](docs/teams.md), [tournois](docs/tournament-registrations.md), [notifications](docs/notifications.md) et [rapport de phase 4](docs/phase-4-report.md).

## Phase 5 — finances et accès fermés

L’espace `/{lang}/account/finance/` présente les paiements/reçus privés et le billet individuel. Le panel `/{lang}/admin/operations/{finance|checkin|statistics}/` dispose de permissions scoped distinctes pour trésorerie et accueil, MFA et réauthentification. Aucun encaissement bancaire automatique ni prestataire externe.

`PAYMENTS_ENABLED`, `TICKETING_ENABLED`, `CHECK_IN_ENABLED` restent false, en plus des trois verrous phase 4 ; chaque édition nécessite aussi une activation explicite. Le tarif général reste dans le CMS, les paramètres de tournoi doivent être approuvés par le comité, les coordonnées bancaires doivent être validées. Lire [paiements](docs/payments.md), [registre financier](docs/finance.md), [billets](docs/ticketing.md), [accueil](docs/check-in.md) et [rapport](docs/phase-5-report.md). Les reçus ne sont pas des factures fiscales. La recette caméra physique et la sauvegarde indépendante restent à réaliser avant ouverture.

## Identité communautaire

Le lot initial ajoute username choisi, historique de réservation, bio/découvrabilité volontaires et avatar personnel recadré ; il préserve les UUID, pseudos et comptes existants. Voir [community-identity.md](docs/community-identity.md) pour usage, sécurité, migrations et recette, et [progress.md](docs/progress.md) pour la version réellement déployée. La recherche authentifiée et les invitations visuelles sont documentées dans le même guide ; les sources Discord restent un lot distinct. Aucune activation des opérations événementielles.

## Administration des utilisateurs

Recherche paginée et fiche centralisée avec permissions par rubrique ; voir [users.md](docs/users.md). Contacts et sécurité restent réservés aux permissions globales, sans modifier les verrous opérationnels. Les preuves de CI et de déploiement figurent dans [progress.md](docs/progress.md).

## Badges imprimables

Modeles par edition, selection scoped et PDF locaux : [guide des badges](docs/badges.md). Preparer les polices verifiees avec `npm run fonts:prepare`. Les exports reels restent fermes par defaut, independamment des billets et du check-in.

Restauration : guide [docs/catering.md](docs/catering.md), réservations indépendantes des finances et trois verrous fermés par défaut. Implémentation en recette, état réellement déployé suivi dans docs/progress.md ; aucun menu ou allergène officiel inventé.
