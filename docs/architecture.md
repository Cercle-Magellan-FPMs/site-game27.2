# Architecture — phases 1 et 2

## Monolithe modulaire

Astro SSR avec adaptateur Node standalone, TypeScript strict, Tailwind, interfaces FR/EN et scripts client ciblés. Le design system public est conservé. Better Auth et PostgreSQL ne sont sollicités que par les parcours backend ; les pages publiques restent disponibles sans base.

| Couche                        | Responsabilité                                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- |
| Pages, layouts, composants    | Rendu, navigation, design system ; aucune décision de permissions côté client.                          |
| Contenus et ContentRepository | Données publiques initiales validées Zod ; adaptateur PostgreSQL complet prévu en phase 3.              |
| server/config                 | Variables privées validées, distinction local/test/staging/production, origine fixe et limites de pool. |
| server/db                     | Pool PG limité à 5 connexions par défaut, schéma Drizzle et correspondance des IDs.                     |
| server/auth                   | Better Auth, Drizzle adapter, MFA par session, vérification du compte et session DB.                    |
| server/services               | Profils, permissions, utilisateurs, transactions et audit.                                              |
| server/notifications          | SMTP privé, modèles FR/EN et readiness sans détail d’infrastructure.                                    |
| Routes API                    | Origine, JSON/Zod, contrôle d’accès, erreurs publiques minimales et no-store.                           |

## Données et migrations

PostgreSQL 18 dédié. `db:migrate` est une commande opérateur, avec une connexion et un rôle distinct du runtime. Aucune migration automatique au démarrage ou par réplica. Drizzle journalise les migrations ; le seed est idempotent et ne crée aucun utilisateur.

Les contenus gardent leurs IDs historiques ; `resource-ids.ts` établit une correspondance explicite et stable vers les UUID DB. Les permissions utilisent uniquement ces UUID. Les pages publiques n’annoncent pas de capacité d’administration de contenu avant la phase 3.

## Authentification

Better Auth gère mots de passe, cookies, sessions, vérifications, récupération et TOTP. Pas de SSO. Les clés restent en paramètres privés Dokploy. La preuve de second facteur appartient à une session précise et est écrite uniquement après succès de la vérification native. Les lectures de session, statut du compte et permissions ne sont pas mises en cache dans des cookies.

Les mutations de profil, permissions, état de compte et audit utilisent des transactions. Les liens de vérification emploient un registre de consommation atomique en complément du JWT Better Auth, sans réimplémenter la signature ni le stockage de mots de passe. Les liens privés passent par un fragment puis POST, pour éviter leur journalisation dans les URL HTTP.

## Préparation des phases suivantes

Le RBAC peut recevoir des permissions spécialisées sans branchement par nom de rôle. `ensureTournamentRole` crée idempotemment un groupe borné à l’UUID d’un tournoi ; la future création de tournoi devra l’intégrer dans sa transaction métier. Les contrôles financiers, équipes, inscriptions, formulaires et CMS n’existent pas encore et ne sont pas présentés comme opérationnels.

La future gestion des contenus conservera le contrat public, ajoutera les brouillons FR/EN et l’indication explicite des traductions manquantes. Pour les notifications de grande volumétrie, prévoir une outbox durable et des reprises ; la phase 2 utilise des envois SMTP Gmail directs, configurables par édition depuis le panel. Les messages de comptes indépendants d’une édition utilisent le transport de l’édition mise en avant.

## Configuration SMTP

`mail_configuration` conserve un compte Gmail par UUID d’édition, son nom d’expéditeur et un mot de passe d’application chiffré via les fonctions maintenues de Better Auth. La clé indépendante `SMTP_SETTINGS_SECRET` reste dans l’environnement privé. L’interface et les DTO ne retournent jamais le secret ni le ciphertext. `mail.manage` est accordé au comité sur ses éditions et au superadmin au niveau plateforme. La connexion Gmail doit être validée avant l’écriture transactionnelle et l’audit.

Le serveur fixe smtp.gmail.com:465 avec TLS et n’accepte aucun hôte/port arbitraire depuis un formulaire. Le test d’envoi est limité à l’adresse Google configurée. Le transport environnemental reste disponible pour les fixtures SMTP locales et les déploiements administrés. Aucun relais Mailpit n’est requis en staging.
