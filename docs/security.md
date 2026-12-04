# Sécurité de la phase 2

## Frontières

Les pages publiques et la création de comptes de la bêta sont ouvertes. Aucun code d’invitation ni restriction par adresse n’est appliqué. Les deux drapeaux `PUBLIC_SIGNUP_ENABLED` et `REAL_DATA_COLLECTION_ENABLED` doivent être activés pour permettre les créations ; `.env.example` conserve des valeurs fermées par défaut. Le rôle initial reste `user` et la vérification email obligatoire. Gmail est configurable par édition par le comité authentifié avec MFA. L’absence de configuration est indiquée dans les interfaces. Aucune inscription événement/tournoi n’est proposée. `noindex` et `Cache-Control: no-store` complètent les contrôles des espaces privés ; ils ne les remplacent pas.

Le code ne fait confiance ni au slug, ni au rôle, ni à l’UUID d’une requête sans résoudre la ressource et vérifier ses autorisations. Les fonctions de services et les routes API effectuent les contrôles. Les coordonnées de compte ne sont jamais exposées par le site public.

## Défenses

- Validation Zod serveur, requêtes Drizzle paramétrées et données de présentation échappées.
- POST JSON seulement pour les mutations ; origine égale à `BETTER_AUTH_URL` exigée, y compris sans en-tête Origin. Protection d’origine native Better Auth conservée ; aucune confiance dynamique dans Host/X-Forwarded-Host.
- Limitation distribuée des tentatives Better Auth en PostgreSQL ; budgets supplémentaires atomiques pour la réauthentification et les mutations de compte. Les en-têtes IP de la chaîne proxy doivent rester contrôlés par le reverse proxy existant ; le contrôle ne repose pas sur le navigateur.
- Réponses de récupération/réémission génériques et protections d’énumération natives. Erreurs d’authentification présentées via codes et textes FR/EN ; les détails internes ne sont pas renvoyés.
- CSP locale (scripts/images/polices locaux, frames interdites), formulaires limités à l’origine ; aucun HTML utilisateur arbitraire. Les scripts privés sont des modules externes compatibles avec la CSP.
- Sessions en DB sans cache de droits/cookie ; révocation et désactivation effectives sur la requête suivante. Session MFA vérifiée obligatoire pour les permissions administratives ; fraîcheur supplémentaire de 10 minutes pour les changements sensibles.
- Pas de mot de passe, token, URI TOTP, codes de secours, chaîne de connexion ou copie intégrale de profil dans l’audit. Le logger natif Better Auth est désactivé pour empêcher des diagnostics d’adaptateur contenant des valeurs sensibles. L’application journalise seulement des échecs génériques.

## Infrastructure

PostgreSQL 18 appartient exclusivement à Site GAME dev. Pas de port PostgreSQL publié. Le volume PG18 monte `/var/lib/postgresql`. `game_dev` et `game_migrate` sont des rôles non-superutilisateurs distincts ; seul le second possède le schéma. Les secrets de migration ne sont pas dans l’environnement du processus web. Le compte initial d’administration DB est réservé aux opérations privées.

Gmail utilise smtp.gmail.com:465 avec TLS natif et vérification de certificat. Le mot de passe d’application est chiffré par Better Auth sous une clé dédiée `SMTP_SETTINGS_SECRET` hors base/Git. Les secrets ne sont pas affichés dans l’interface ni les erreurs. Les changements nécessitent `mail.manage`, MFA, réauthentification récente, validation d’origine et rate limiting, et sont audités. Le test d’envoi n’accepte aucun destinataire arbitraire. Aucun Mailpit n’est requis en staging.

## Tests et limites

Les suites testent PostgreSQL réel, TOTP, codes de récupération, désactivation, révocation, injection de rôle, CSRF, limites de tentatives, périmètres et substitutions d’UUID via services et routes HTTP. Playwright contrôle les parcours et les interfaces bilingues. Les données sont fictives et les boîtes SMTP privées.

Une destination de sauvegarde indépendante n’est pas encore disponible. Les commandes chiffrées et la restauration de test sont livrées, sans prétendre qu’une protection automatisée hors site est active. Le stockage, la rétention, la supervision et les objectifs RPO/RTO doivent être décidés avant une collecte réelle.

## CMS et médias — phase 3

Les mêmes exigences MFA et origine HTTP protègent les routes CMS. Les révisions optimistes refusent les écrasements concurrents ; les contrôles de droits utilisent les UUID et la relation édition/tournoi côté serveur. Le rôle edition-creator n’accorde aucun accès aux anciennes éditions. L’import ne réécrit ni comptes, ni attributions, ni secrets et ne ressuscite pas les contenus supprimés.

Les blocs sont structurés et échappés ; aucun HTML/CSS/JS arbitraire. Les lectures publiques filtrent état, version publiée, suppression et visibilité des parents. Les routes privées et médias sont no-store, les réponses staging noindex. Les PDF conservent une CSP sandbox spécifique et sont téléchargés après aplatissement. Limites, encodage des images, retrait des métadonnées, références et preuves privées sont détaillés dans media-storage.md.

Les champs de formulaire acceptent uniquement une liste de types/contraintes et finalités de jeu, avec interdiction des libellés secrets/sensibles et vérification humaine nécessaire. Aucun formulaire d’inscription n’accepte encore de soumission. Aucun changement d’ouverture ou de collecte n’accompagne cette phase.

## Phase 4 — collecte événementielle et invariants

Les nouvelles inscriptions réelles restent fermées par verrou opérateur, indépendamment de l’ouverture existante des comptes. Les activations comité utilisent le CMS publié et les dates ne suffisent pas. Les routes de participation vérifient origine/CSRF, compte actif/vérifié, permissions métier, MFA administrative, réauthentification et rate limiting. Les mutations sensibles sont transactionnelles, verrouillées par édition et auditées sans copie de réponses/coordonnées. Invitations ciblées, HMAC email, réponse anti-énumération, durée bornée et usage unique ; pas d’annuaire email.

Les réponses privées ne sont visibles que par leur auteur et les responsables autorisés du tournoi ; le capitaine ne voit que la confirmation. Exports à colonnes sélectionnées et cellules neutralisées ; audit sans contenu. Les logos ne sont accessibles qu’aux membres actuels et au comité autorisé. La désactivation/suppression demandée transfère le capitaine ou dissout et retire les participations, sans purge automatique des historiques. Les durées et bases légales de conservation doivent encore être validées. Acceptation du règlement distincte de la confidentialité.

LFT et listes publiques restent inactifs. Les tests emploient game_test et un SMTP simulé ; aucune recette automatisée n’envoie de notification aux vrais comptes. Voir notifications.md pour les garanties et limites de livraison SMTP.

## Phase 5 — fonds et QR

Toutes les routes finance utilisent la session serveur, Zod strict, origine/CSRF et rate limiting. Les données client ne déterminent jamais un solde ni une éligibilité. Verrou transactionnel d’édition, clés uniques, contrôles SQL et écritures append-only empêchent doubles affectations, remboursements et réécriture de reçus. Le contrôle de devise est sérialisé avec la création des obligations. Les nouveaux rôles ne donnent aucun accès aux secrets Gmail ou à la recherche générale de comptes.

Les QR de billets sont des tokens aléatoires sans donnée personnelle, hachés pour vérification et chiffrés pour restitution privée. Les anciens tokens sont invalidés à la réémission. Le token n’autorise jamais une connexion ni une action administrative. Le contrôle et l’arrivée sont des POST distincts ; GET ne crée pas de présence. Caméra et décodage restent locaux. Tous les espaces privés sont no-store/noindex, exports audités et cellules neutralisées.

Finalités nouvelles : suivi des obligations et fonds, preuve d’encaissement/ajustement/remboursement, contrôle d’accès et présence. Fixer conservation, accès, exercice des droits et obligations associatives/fiscales avant activation ; aucune purge arbitraire. Aucun IBAN personnel de remboursement ou credential bancaire stocké. Les six verrous d’événement/notifications/finances/accueil restent fermés à la livraison, les comptes existants restent ouverts.

## Identité et avatar personnels

Username/pseudo/avatar ne confèrent jamais de rôle et ne remplacent aucun UUID d’autorisation. Unicité canonique et réservation des anciens usernames sont transactionnelles ; noms administratifs et contacts ne sont pas publiés. Découvrabilité volontaire désactivée par défaut, pas d’annuaire anonyme. Voir community-identity.md.

POST/DELETE /api/avatar dérivent le propriétaire de la session native vérifiée, refusent les cibles injectées et contrôlent l’origine. POST borne la lecture en flux avant le parsing multipart (5 Mio + en-têtes bornés), vérifie le contenu raster, refuse les images animées/actives et réencode sans EXIF/GPS. GET est authentifié et ne révèle que l’image d’un compte actif ; cache privé désactivé, nosniff et CSP restrictive. Aucune URL distante ni nom de fichier utilisateur utilisé pour le stockage. La future intégration Discord devra avoir son propre téléchargement à liste autorisée et ses protections SSRF ; aucun proxy arbitraire n’est livré ici.

## Badge printing

Private POST exports, no-store/private responses and non-personal filenames; no server-public PDF storage. No contacts or financial fields in the DTO. Names and existing ticket tokens need additional permissions; no automatic role, ticket, payment or check-in mutation. Scoped UUID validation, recent MFA session, audit counters and concurrency/rate/output bounds. Files and fonts come only from controlled storage/build assets; no user-controlled remote URL or active PDF content. Missing glyphs or unreadable overflow block a real export. Physical prints remain subject to the live ticket checks if a QR is included.

## Réservations restauration

Les trois nouveaux verrous sont indépendants et faux par défaut. Validation stricte des UUID, types, quantités/options/versions, dates et contraintes ; prix/totaux/états financiers fournis par un client refusés. Sérialisation PostgreSQL par édition, clés d'idempotence et révisions protègent courses, doubles requêtes et modifications simultanées. Retrait POST explicite, MFA et permission ; référence courte sans valeur d'authentification. Aucun écrit financier ni contrôle de paiement. Exports sans coordonnées ou remarques ; audit sans copies de panier ou notes. Uploads raster privés réencodés, métadonnées supprimées, approbation des droits et scope dédiés. La conservation des commandes/remarques nécessite validation avant activation réelle.
