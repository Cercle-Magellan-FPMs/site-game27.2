# Développement et déploiement

## Application

Node 26 LTS ; HTTP interne sur 4321 ; entrée `dist/server/entry.mjs`. Le conteneur final utilise un utilisateur non privilégié, les dépendances de production et les fichiers compilés. Aucun volume de session, base ou partage réseau n’est nécessaire en phase 1. `/health` répond uniquement sur la disponibilité du processus ; ce n’est pas un contrôle futur de la base.

## Développement

`npm ci && npm run dev`, ou `docker compose up web`. Le port Compose est lié à localhost. Pour préparer PostgreSQL, utiliser le profil `backend` et un mot de passe local non vide dans `.env`. Ne pas exposer le port de la base. Les parcours de compte utilisent désormais cette base ; le site public reste indépendant de sa disponibilité.

## Dokploy — procédure future manuelle

1. Confirmer que le dépôt et la branche ne sont liés à aucun déploiement automatique de production avant le premier push. Ne pas activer de webhook dans cette livraison.
2. Créer d’abord un environnement staging via les mécanismes existants ; construire le Dockerfile et router vers le port interne 4321. Utiliser les paramètres existants du proxy, sans les modifier.
3. Vérifier `/health`, routes FR/EN, images, polices, navigation mobile, statuts HTTP et absence de collecte. Vérifier HTTPS et les en-têtes déjà fournis par l’infrastructure.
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

La bêta GAME dev est ouverte avec APP_ENV=staging, PUBLIC_SIGNUP_ENABLED=true et REAL_DATA_COLLECTION_ENABLED=true. Aucune invitation ni liste d’adresses n’est utilisée. SMTP_DELIVERY_MODE=send est configuré, SMTP_HOST reste vide et SMTP_SETTINGS_SECRET contient une clé aléatoire privée de 32 caractères minimum. Le comité doit enregistrer son compte Google et son mot de passe d’application depuis le panel. Tant que cette configuration manque, `/ready` renvoie 503 pour la dépendance SMTP ; `/health`, la connexion du compte initial vérifié et le panel restent utilisables. La phase 2 ne propose aucune inscription événement, équipe ou paiement. Les secrets locaux et snapshots Dokploy restent hors Git avec permissions 600.

Le rollback vers l’image phase 1 conserve PostgreSQL et son volume : ses tables supplémentaires sont compatibles avec cette version qui ne les utilise pas. Ne supprimer aucun volume ou migration. Une destination indépendante de sauvegarde n’étant pas encore disponible, la capacité préparée et testée ne constitue pas une sauvegarde automatisée active.
