# Architecture de la plateforme

Monolithe modulaire Astro SSR / Node 26, TypeScript, Tailwind, PostgreSQL 18, Drizzle et Better Auth. Le design system et les comptes FR/EN restent ceux des phases précédentes. React n’est pas nécessaire pour ces formulaires ; le client TypeScript utilise des composants DOM réutilisables.

- `src/pages` : pages publiques, espace personnel, administration et routes API.
- `src/server/auth`, `services/permissions` : sessions, preuve MFA et RBAC relu à chaque requête.
- `src/server/cms/model.ts` : schémas Zod et invariants de publication ; blocs structurés, sans HTML arbitraire.
- `cms/service.ts` : transactions, révisions optimistes, publication, duplication, formulaires et audit.
- `cms/repository.ts` : adaptateur PostgreSQL du ContentRepository public ; seulement les instantanés publiés et leurs parents visibles.
- `cms/import.ts` : import initial transactionnel et idempotent, avec marqueur durable ; les fichiers historiques sont uniquement des sources d’import et fixtures.
- `cms/storage.ts`, `media.ts` : abstraction de stockage, contrôle des fichiers, droits et visibilité. Volume local persistant actuellement ; une implémentation S3 pourra remplacer cette interface.
- `src/lib/cms-fields.ts`, `src/scripts/cms.ts` : libellés FR/EN, champs adaptés aux contenus, dates localisées, interface CMS sans édition de JSON.

## Source de vérité et publication

PostgreSQL est nécessaire à la vitrine. Aucune absence volontaire de contenu ne déclenche un fallback statique. Les erreurs de connexion donnent une réponse 503 explicite. Les lectures sont exécutées à chaque requête SSR : pas de rebuild pour publier. Chaque ressource distingue `draft` et `published`, avec numéro de révision et verrou optimiste. Les anciennes routes d’édition/tournoi restent réservées comme alias après changement de slug.

Les UUID et legacyIds historiques de GAME 27 sont conservés. Les nouvelles éditions et tournois reçoivent de nouveaux UUID. Publication et cycle temporel sont distincts : les dates permettent de déterminer à venir/en cours/terminé, indépendamment de draft/published/archived.

## Comptes et emails conservés

Better Auth reste indépendant de tout SSO. L’ouverture de la bêta et la validation automatique du lien email sont inchangées. MFA effective par session et réauthentification récente protègent les mutations. Les secrets Gmail restent chiffrés sous la clé existante.

`site_settings` sépare l’édition mise en avant et l’édition qui fournit Gmail pour les emails de comptes. Changer la première ne change pas la seconde. Le panel Emails propose une activation explicite avec vérification du transport. Aucun hôte SMTP arbitraire n’est accepté par le formulaire Gmail ; Mailpit reste arrêté.

## Exploitation

Migrations opérateur séparées, jamais au démarrage web ; comptes runtime/migration distincts. Docker multi-stage sous utilisateur non privilégié, Poppler pour neutraliser les PDF, Sharp pour images et miniatures. `/health` teste le processus ; `/ready` vérifie DB, schéma CMS, stockage et SMTP. Aucun service supplémentaire hors volume média sur GAME dev. Les inscriptions, équipes, paiements et check-in ne sont pas implémentés.

## Phase 4 — services de participation

`src/server/participation` sépare événements, équipes, inscriptions, cycle de vie, lecture, administration et notifications. Les API `/api/participation/*` appliquent sessions, origines, Zod, quotas de requêtes et permissions ; les services réappliquent les contrôles métier et transactions. Le CMS reste l’unique configuration éditoriale. Un verrou PostgreSQL par édition sérialise les mutations qui affectent capacité/compatibilité, y compris depuis le CMS. Aucune transaction ne dépend d’un appel SMTP. PostgreSQL sert aussi d’outbox, sans Redis ni nouveau service ; traitement intégré au SSR et commande opérateur. Voir registrations.md, teams.md, tournament-registrations.md et notifications.md.

## Phase 5 — registre financier et accueil

`src/server/finance` sépare modèle/validation, services de registre, lecture/statistiques, billetterie et interface de futur prestataire. Le verrou PostgreSQL d’édition existant couvre inscriptions, CMS et finances ; reconcileEdition met à jour les obligations dans la transaction de participation, sans appel SMTP/bancaire. Prix généraux et propositions tournoi restent dans le CMS ; PaymentConfiguration ne contient que modalités, coordonnées organisationnelles et activations. Les commandes, transactions, billets et présences sont indépendants. L’outbox existante reçoit les notifications, worker toujours désactivé à la livraison. ZXing local côté navigateur ; aucune nouvelle infrastructure.

## Identité communautaire

lib/username.ts centralise la normalisation pure ; services/profile.ts applique les réservations sous verrous PostgreSQL. services/avatar.ts gère le recadrage sûr et la propriété des fichiers personnels sur le stockage existant ; pages/api/avatar.ts contrôle session, origine, taille des requêtes et rate limiting. ProfileAvatar.astro et scripts/avatar.ts proposent un aperçu local sans URL externe. L’UUID Better Auth demeure l’identité relationnelle. Voir community-identity.md ; recherche et Discord restent des lots distincts.

## Recherche de joueurs et invitations visuelles

services/players.ts borne les résultats aux identités publiques minimales, contrôle l’activité du demandeur, le consentement aux recherches partielles et le rate limiting. GET /api/players exige une session vérifiée ; scripts/player-picker.ts fournit la sélection avatar/pseudo/@username et une confirmation explicite, puis réutilise le service d’invitations existant par UUID. lib/player-identity.ts centralise les libellés sans noms administratifs ni UUID affichés. Les verrous et l’acceptation individuelle restent ceux du module inscriptions ; aucune adhésion n’est créée par la recherche.

## Annuaire administratif et fiche utilisateur

user-directory et user-record utilisent user-scope pour les relations édition/tournoi ; chaque requête réévalue les permissions depuis PostgreSQL. Pagination serveur et projection explicite des colonnes ; aucune réponse de formulaire ou secret ne sort du service. Le client partage feedback et garde de formulaire. Voir [users.md](users.md). Pas de migration supplémentaire pour ce lot.

## Printable badges

A pure Node PDF renderer accepts a validated template and a minimised internal DTO. PostgreSQL services authorise selection and each sensitive field before rendering; no financial or admission mutation is called. Runtime has no font download or external PDF service. Pinned fonts/licences are prepared at build and embedded/subset in PDFs; Unicode shaping and bidi runs are handled explicitly. One real export at a time, bounded batch/output and rate limits. See [badges.md](badges.md).

## Restauration

Module `server/catering` autonome : modèles purs, catalogue/version publiée, réservations, lecture cuisine, permissions et médias dédiés. UUID et clés étrangères composées par édition, transactions et verrou commun pour stock/capacité, idempotence et projections minimales. Aucun appel de mutation de finance/ticket/check-in. Les prix sont uniquement descriptifs. Le même volume média et le pipeline de réencodage existant sont réutilisés ; trois nouveaux verrous opérateur fermés par défaut. Voir [catering.md](catering.md) et les preuves de livraison dans progress.md.
