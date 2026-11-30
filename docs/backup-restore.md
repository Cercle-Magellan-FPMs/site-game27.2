# Sauvegardes et restauration

## État réel

Aucune destination indépendante n’est configurée. À la demande du porteur du projet, cette phase prépare la capacité sans activer de planification ni prétendre que des sauvegardes hors site sont opérationnelles. Le volume PostgreSQL persiste après redéploiement ; il n’est pas une sauvegarde.

Les commandes utilisent `pg_dump`/`pg_restore` PostgreSQL 18 et `age` depuis un poste d’administration autorisé. Les secrets de connexion sont passés par l’environnement des processus, jamais comme arguments de commande. La clé age privée reste dans un fichier 600, hors dépôt et hors sauvegarde.

## Créer une sauvegarde chiffrée

Configurer en privé `BACKUP_DATABASE_URL`, `AGE_RECIPIENT` (clé publique) et, si nécessaire, `PG_BIN_DIR`. Accéder à la DB via le réseau interne ou un tunnel SSH temporaire administrateur ; ne pas publier de port PostgreSQL.

```sh
npm run backup -- create /private/path/game-backup.age
```

Le fichier est créé en 600 sans écraser un fichier existant. Aucun repli non chiffré n’est permis. Vérifier le succès avant de transférer l’archive vers le futur stockage indépendant. Conserver les droits et inventaires de clés séparément. Prévoir ultérieurement un compte de sauvegarde dédié, une destination S3 compatible, la rétention, la planification et les alertes d’échec.

## Restaurer sans toucher à la base active

Créer au préalable une base vide portant un nom `game_restore_*`. Configurer `RESTORE_DATABASE_URL` et `AGE_IDENTITY_FILE` dans l’environnement privé.

```sh
npm run backup -- restore /private/path/game-backup.age
```

Le script refuse les autres noms et une base contenant déjà des tables publiques. Il n’exécute aucun `--clean`, ne supprime pas de volume et restaure sans reprendre les propriétaires/ACL de l’environnement source. Vérifier les données, les droits DB, `/ready`, les sessions et les permissions avant toute promotion manuelle.

## Répétition de test

Avec une base isolée réelle `game_test`, PostgreSQL 18 et age :

```sh
npm run test:backup
```

La suite sauvegarde et chiffre les données fictives, crée une nouvelle base `game_restore_*`, restaure, compare quatorze tables représentatives (comptes, RBAC, SMTP et toutes les tables CMS), puis supprime uniquement cette base temporaire créée par le test. Aucun volume ni donnée existante n’est supprimé.

## Migrations et rollback

`npm run db:migrate` est une commande opérateur séparée ; elle n’est jamais appelée au démarrage web. Utiliser le compte de migration avec une seule connexion. Les migrations Drizzle sont versionnées et journalisées ; `npm run db:seed` est idempotent et ne crée pas de compte.

Les migrations de phase 3 ajoutent des tables sans supprimer les structures de phase 2 ; l’image phase 2 reste compatible avec la base enrichie. En cas de rollback, revenir à l’image/commit précédent en conservant la DB et ses volumes. Ne pas annuler une migration par suppression de données. Pour les futures modifications destructives, prévoir une stratégie d’extension puis retrait et une compatibilité testée avec les deux versions avant de migrer.

Conserver et restaurer séparément la clé privée `SMTP_SETTINGS_SECRET` avec les paramètres privés de l’application. Une archive PostgreSQL seule ne permet pas de déchiffrer les identifiants Gmail sans cette clé. Sa perte impose de reconfigurer un mot de passe d’application depuis le panel. Ne pas changer cette clé sans migration de chiffrement ou reconfiguration contrôlée.

## Médias chiffrés

Sur un poste autorisé disposant d’un accès privé au volume, configurer MEDIA_STORAGE_DIR et AGE_RECIPIENT, puis :

```sh
npm run backup:media -- create /private/path/game-media.age
```

Flux chiffré sans archive intermédiaire en clair, noms générés autorisés, SHA-256 par fichier, refus des liens symboliques. Limites de sécurité : 10 Mo/fichier, 10 000 fichiers, 1 Go par archive ; ajuster par évolution contrôlée si les besoins dépassent ces limites.

Restaurer exclusivement dans un répertoire vide indépendant dont le nom commence par game_media_restore_ : définir MEDIA_RESTORE_DIR et AGE_IDENTITY_FILE puis `npm run backup:media -- restore /private/path/game-media.age`. Le script vérifie noms, tailles et empreintes et refuse le répertoire actif ou l’écrasement. La suite d’intégration exécute une sauvegarde/restauration de fichiers fictifs, en plus de la restauration PostgreSQL réelle isolée.

Avant migration staging : sauvegarder les paramètres Dokploy en privé, créer un pg_dump chiffré et sauvegarder les médias s’ils existent. Conserver les clés auth/SMTP sans rotation. La destination distante, les horaires, la rétention et les alertes restent à définir ; aucune planification hors site n’est opérationnelle.

## Phase 4 — cohérence DB/médias

La sauvegarde DB inclut les onze tables de participation, réponses, preuves et outbox. `test:backup` découvre toutes les tables applicatives et compare leurs comptes après restauration isolée. Les sauvegardes réelles doivent capturer DB et volume média à un point cohérent : figer uniquement les écritures GAME dev pendant la capture, puis rétablir le réplica même en cas d’échec. Ne pas confondre pg_dump cohérent seul avec un snapshot cohérent du couple DB/fichiers.

Conserver les archives age, paramètres privés et manifeste des empreintes dans un répertoire 700, fichiers 600, hors Git. Tester la restauration dans `game_restore_*` et `game_media_restore_*`, vérifier les checksums et ne supprimer que les ressources de test. Conserver les clés de chiffrement application et identité age existantes ; la restauration fonctionnelle Gmail/MFA en dépend. Outbox : les anciens envois restaurés peuvent nécessiter une revue avant réactivation pour éviter des notifications indésirables.

La destination indépendante, planification, rétention, RPO/RTO et alertes restent à décider. Les sauvegardes manuelles et tests ne constituent pas une protection hors site automatique. Cette limitation participe au maintien des inscriptions réelles fermées.

## Phase 5 — registre et credentials d’accès

Les sauvegardes incluent les dix nouvelles tables, le registre immuable, remboursements, tickets chiffrés et historique de présence. Conserver les clés existantes pour retrouver MFA/Gmail et restituer les QR privés. Restaurer DB/médias/paramètres cohérents dans un environnement isolé, appliquer les migrations sur la copie et vérifier empreintes, comptes, attributions et données phase 4. Les tests parcourent toutes les tables applicatives ; aucune donnée financière réelle de recette. Maintenir les six activations opérationnelles fermées dans une restauration tant que la file de notifications et le registre ne sont pas rapprochés. Pas de sauvegarde distante planifiée opérationnelle à ce jour.
