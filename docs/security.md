# Sécurité de la phase 2

## Frontières

Les pages publiques restent ouvertes, mais ne collectent aucune inscription événement/tournoi. Les comptes staging sont réservés aux adresses explicitement autorisées dans `STAGING_SIGNUP_ALLOWLIST`, sans code d’invitation. Une liste vide interdit la création de comptes, même si les drapeaux publics sont activés. `noindex` et `Cache-Control: no-store` complètent les contrôles d’accès des espaces privés ; ils ne les remplacent pas. Un compte personnel de test exige une demande explicite du titulaire ; la collecte générale de participants reste désactivée avant validation des textes légaux, durées de conservation et modalités.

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

PostgreSQL 18 et Mailpit appartiennent exclusivement à Site GAME dev. Pas de port PostgreSQL publié. Le volume PG18 monte `/var/lib/postgresql`. `game_dev` et `game_migrate` sont des rôles non-superutilisateurs distincts ; seul le second possède le schéma. Les secrets de migration ne sont pas dans l’environnement du processus web. Le compte initial d’administration DB est réservé aux opérations privées.

Mailpit n’a ni relais SMTP ni domaine public. SMTP est uniquement sur le réseau interne ; l’interface HTTP est liée à `127.0.0.1:8025` sur la VM, accessible par SSH. Ne pas l’ajouter à NPM/DNS ni utiliser un relais réel sans validation.

## Tests et limites

Les suites testent PostgreSQL réel, TOTP, codes de récupération, désactivation, révocation, injection de rôle, CSRF, limites de tentatives, périmètres et substitutions d’UUID via services et routes HTTP. Playwright contrôle les parcours et les interfaces bilingues. Les données sont fictives et les boîtes SMTP privées.

Une destination de sauvegarde indépendante n’est pas encore disponible. Les commandes chiffrées et la restauration de test sont livrées, sans prétendre qu’une protection automatisée hors site est active. Le stockage, la rétention, la supervision et les objectifs RPO/RTO doivent être décidés avant une collecte réelle.
