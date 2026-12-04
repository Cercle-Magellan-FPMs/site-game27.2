# Développement et déploiement

## Application

Node 26 LTS ; HTTP interne sur 4321 ; entrée `dist/server/entry.mjs`. Le conteneur final utilise un utilisateur non privilégié, les dépendances de production et les fichiers compilés. PostgreSQL et un volume média persistant sont nécessaires en phase 3 ; aucun partage source en production. `/health` répond uniquement sur la disponibilité du processus ; ce n’est pas un contrôle futur de la base.

## Développement

`npm ci && npm run dev`, ou `docker compose up web`. Le port Compose est lié à localhost. Pour préparer PostgreSQL, utiliser le profil `backend` et un mot de passe local non vide dans `.env`. Ne pas exposer le port de la base. Les comptes et le site public utilisent cette base ; sans elle les pages dépendantes répondent 503.

## Dokploy — procédure manuelle

1. Confirmer que le dépôt et la branche ne sont liés à aucun déploiement automatique de production avant le premier push. Ne pas activer de webhook dans cette livraison.
2. Réutiliser exclusivement Site GAME dev et son application existante ; construire le Dockerfile et router vers le port interne 4321. Utiliser les paramètres existants du proxy, sans les modifier.
3. Vérifier `/health`, routes FR/EN, images, polices, navigation mobile, statuts HTTP et conservation des paramètres de bêta autorisés. Vérifier HTTPS et les en-têtes déjà fournis par l’infrastructure.
4. Compléter les informations légales, autorisations de médias, conditions et coordonnées de l’hébergeur avant toute publication publique.
5. Après validation explicite de la mise en production, promouvoir l’image validée. Conserver le digest précédent et revenir à cette image en cas de régression.

Le dépôt contient uniquement une CI de tests, sans credentials, commande de déploiement ni publication d’image. Un éventuel webhook externe Dokploy ne peut pas être exclu par la lecture du code seul ; le vérifier dans Dokploy avant publication de la branche.

## Phases backend

Secrets par variables d’environnement privées, jamais dans l’image ou Git. Migrations versionnées exécutées par une étape dédiée, sauvegarde préalable et stratégie de compatibilité des versions. Stockage média durable indépendant des conteneurs ; aucune dépendance au partage source.

Prévoir sauvegarde PostgreSQL chiffrée, sauvegarde des médias et preuve de restauration en staging avant activation des inscriptions. Fixer RPO/RTO, durée de rétention, alertes de disponibilité et SMTP, rotation de secrets et procédure de passation. Les logs doivent exclure cookies, jetons et coordonnées inutiles.

## Phase 2 — services dédiés de développement

Réutiliser exclusivement l’application existante Site GAME dev, domaine HTTPS actuel, port HTTP interne 4321, stage Docker `runtime`, un réplica et Auto Deploy désactivé. Ne pas employer `compose.yaml` pour le déploiement Dokploy.

Service dédié dans ce seul projet : PostgreSQL 18 `game-dev-db`, sans port hôte, volume sur `/var/lib/postgresql`. Mailpit est arrêté après l’initialisation du premier administrateur. Gmail se configure depuis le panel sans créer de service SMTP supplémentaire ni changer le réseau.

Configurer en privé DATABASE_URL avec le rôle runtime non-superutilisateur et Better Auth avec l’origine HTTPS réelle. Ne pas ajouter MIGRATION_DATABASE_URL au runtime ; utiliser le rôle de migration seulement pendant les opérations contrôlées. Pool par défaut : 5 connexions par processus.

Séquence : vérifier absence de déploiement automatique de production sur le dépôt/branche, tests complets, push main, sauvegarde privée des paramètres, migrations et seed manuels via accès interne/SSH, déploiement Dokploy, `/health` et `/ready`, comptes fictifs et captures SMTP de test, contrôle des logs/ressources et des autres services. Ne jamais publier de secret ou modifier NPM/DNS/pfSense/Kubernetes pour résoudre une erreur.

La bêta GAME dev est ouverte avec APP_ENV=staging, PUBLIC_SIGNUP_ENABLED=true et REAL_DATA_COLLECTION_ENABLED=true. Aucune invitation ni liste d’adresses n’est utilisée. SMTP_DELIVERY_MODE=send est configuré, SMTP_HOST reste vide et SMTP_SETTINGS_SECRET contient une clé aléatoire privée de 32 caractères minimum. Gmail est déjà configuré depuis le panel ; préserver sa configuration et sa clé de chiffrement. Tant que cette configuration manque, `/ready` renvoie 503 pour la dépendance SMTP ; `/health`, la connexion du compte initial vérifié et le panel restent utilisables. La phase 2 ne propose aucune inscription événement, équipe ou paiement. Les secrets locaux et snapshots Dokploy restent hors Git avec permissions 600.

Le rollback vers l’image phase 1 conserve PostgreSQL et son volume : ses tables supplémentaires sont compatibles avec cette version qui ne les utilise pas. Ne supprimer aucun volume ou migration. Une destination indépendante de sauvegarde n’étant pas encore disponible, la capacité préparée et testée ne constitue pas une sauvegarde automatisée active.

## Phase 3 — CMS et stockage

Avant chaque push : contrôler via Dokploy qu’aucun déploiement automatique de production ne cible ce dépôt/main. La CI ne déploie rien. Préserver toutes les variables privées et les drapeaux actuels de bêta ouverte.

1. Tests, build et CI ; sauvegarde privée des paramètres et pg_dump chiffré avant migration.
2. Ajouter uniquement un volume média à l’application existante (`/app/data/media`) et MEDIA_STORAGE_DIR ; conserver les autres montages, domaines, ports et secrets.
3. Exécuter `db:migrate` avec le rôle de migration, puis `db:seed` : migrations additives 0003/0004 et import initial transactionnel. Les UUID existants et les attributions sont conservés. Ne jamais effacer le marqueur d’import pour actualiser un contenu.
4. Déployer par Dokploy, stage runtime. Poppler est inclus dans l’image et le répertoire appartient à Node. Vérifier `/health`, `/ready`, HTTPS, FR/EN, anciens liens, ressources et noindex staging.
5. Contrôler les logs, empreintes des données préservées, persistance du volume après remplacement du conteneur, CPU/RAM/disque et versions des autres services.

Rollback : redéployer l’image phase 2 sans supprimer DB, tables, volume ou clés ; la vitrine phase 2 utilisera alors ses anciens contenus statiques. Ne pas supprimer les migrations ni restaurer directement sur la base active. Répéter la restauration en environnement isolé avant une intervention de récupération. Aucun service SMTP supplémentaire ou Mailpit n’est démarré.

## Phase 4 — procédure sans nouvelle infrastructure

Réutiliser app, PG18, rôles runtime/migration et volume `/app/data/media` existants. Conserver exactement Gmail, clés, domaine, réseau, compte/signup et paramètres de collecte de profils. Ajouter uniquement `EVENT_REGISTRATIONS_ENABLED=false`, `NOTIFICATION_EMAILS_ENABLED=false`, `NOTIFICATION_WORKER_ENABLED=false`. Aucun worker séparé ni Redis. Les invitations/inscriptions restent fermées à la livraison ; les emails d’authentification fonctionnent normalement.

1. Typage, suites unitaires, intégration PostgreSQL, restauration, build, Playwright et CI verts ; vérifier absence d’Auto Deploy vers dépôt/main avant chaque push.
2. Sauvegarder paramètres privés et prendre une paire DB/médias chiffrée cohérente : suspendre brièvement seulement le réplica GAME dev pour figer les écritures, capturer dump et volume puis restaurer le réplica dans un finally. Ne toucher à aucun autre service. Consigner le même identifiant de snapshot et vérifier les deux archives.
3. Restaurer DB et médias dans une base/répertoire isolés ; comparer empreintes des comptes/CMS/Gmail et checksums des fichiers. Ne jamais restaurer directement sur la base active.
4. Exécuter les migrations additives 0005–0008 avec le rôle de migration puis le seed idempotent. Les migrations ne partent jamais du démarrage SSR. Vérifier les droits DML runtime et les contraintes nouvelles ; aucune clé ou donnée existante n’est remplacée.
5. Déployer manuellement via Dokploy exclusivement GAME dev ; tester health/ready, HTTPS, FR/EN, refus des inscriptions désactivées, auth, volume et ressources. Comparer les services hors projet et empreintes des données préservées.

Rollback de cette livraison, inscriptions encore vides/fermées : redéployer le commit phase 3 `cbefbb3` sans supprimer les tables, volume ou clés ; ses lectures CMS tolèrent les ajouts et aucun dossier d’inscription réel n’est à exploiter. Après ouverture réelle, utiliser une image phase 4 compatible ; un rollback phase 3 ne sait pas administrer ces inscriptions. Aucun downgrade destructif ni réinitialisation DB. Les modifications de contenu/rôles sont préservées par la migration additive. Sauvegarde distante planifiée toujours non configurée.

## Phase 5 — mêmes services, activations fermées

Ne créer aucun service ni volume supplémentaire. Conserver application, PG18, rôle runtime/migration distinct, média, domaine/réseau/port 4321 et un réplica. Préserver exactement les clés Better Auth/SMTP et Gmail. Ajouter seulement PAYMENTS_ENABLED=false, TICKETING_ENABLED=false, CHECK_IN_ENABLED=false ; conserver les trois verrous phase 4 faux et les paramètres d’ouverture des comptes.

Avant push : vérifier Auto Deploy hors production, tests/CI. Avant migration : paramètres privés chiffrés, snapshot DB/médias cohérent en suspendant brièvement le seul conteneur GAME dev, reprise dans finally. Restaurer dans base/répertoire isolés et répéter migrations+seed sur la copie. Appliquer 0009–0013 avec le compte migrateur puis seed idempotent de permissions, sans comptes/tarifs/banque fictifs. Déployer manuellement par Dokploy, vérifier health/ready, HTTPS FR/EN, verrous, empreintes, volume, logs et ressources ; comparer les autres services et production.

Rollback avant activation réelle, tables phase 5 encore vides : image phase 4 b4461b1, sans supprimer les tables, données ou volume. Après utilisation réelle du registre, revenir seulement à une image phase 5 compatible ; l’image phase 4 ne sait ni présenter ni rapprocher ces données. Ne pas restaurer une sauvegarde sur la base active sans procédure de récupération validée. La sauvegarde distante planifiée reste à définir.

## Badge build assets and gate

Run `npm run fonts:prepare` before PDF tests or local use. The manifest pins official Noto files and licences by commit/size/SHA-256. CI prepares them after npm ci; Docker prepares them in the build stage and copies the cache into runtime. No runtime network dependency. Cache is excluded from Git/Docker context; build recreates it. Migrations 0016/0017 add badge_template and logo integrity only, then seed the scoped permissions. Keep BADGE_EXPORTS_ENABLED absent/false; every new template also starts disabled. Never use tests/fixtures/browser-server.ts on a real database: its gates are deliberately enabled only after checking the isolated game_test name.

## Lot restauration

Migration 0018 additive, puis seed de food.* et du rôle catering sans anciennes attributions copiées. Aucun nouveau service, volume ou secret ; mêmes comptes runtime/migrateur et stockage média. Conserver FOOD_MENU_ENABLED, FOOD_RESERVATIONS_ENABLED, FOOD_KITCHEN_ENABLED absents/faux ; ne pas modifier les six verrous opérationnels historiques ni les paramètres de bêta/Gmail. Readiness exige le nouveau schéma, jamais une migration au démarrage.

Avant application : sauvegarde chiffrée cohérente DB/médias/paramètres, restauration isolée et migrations/seed répétés avec comparaison des valeurs historiques. Après CI verte, migration manuelle puis déploiement du seul GAME dev, vérification processus/ready/HTTPS/routes fermées/persistance/logs/ressources/autres services. Rollback vers le commit badges 810520b compatible tant que restauration non activée : conserver les tables/volume, aucune restauration active ni suppression. Après opérations réelles, utiliser une image compatible avec ces réservations. Destination distante toujours différée.
