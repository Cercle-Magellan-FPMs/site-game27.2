# Authentification — phase 2

Better Auth 1.7.29, adaptateur Drizzle 1.7.29 et PostgreSQL 18. Aucun SSO ni fournisseur social. Les mots de passe sont exclusivement dérivés et vérifiés par Better Auth ; l’application ne stocke jamais de mot de passe en clair.

## Parcours

Les routes `/{fr|en}/account/` proposent création, vérification email, connexion, déconnexion, récupération, changement de mot de passe et d’email, profil, sessions et MFA. Le compte reste indépendant de toute édition. L’email est obligatoire et vérifié ; pseudos et téléphone sont facultatifs. Téléphone validé par libphonenumber-js, pays BE par défaut et format E.164 en base.

La création d’un compte reçoit uniquement le rôle standard `user`, depuis un hook serveur. Les propriétés administratives Better Auth ont `input:false` ; l’API d’inscription rejette explicitement les tentatives d’injection de rôle. Aucun endpoint d’écriture générique du profil Better Auth n’est exposé ; le service profil applique un schéma Zod strict.

Les liens email sont générés et validés par Better Auth. Ils sont transportés dans le fragment d’une URL de l’interface, jamais dans une URL HTTP exposée au reverse proxy. Le navigateur les transmet ensuite dans un corps POST JSON. Les liens de vérification ont, en plus de la signature/expiration natives, un registre de consommation atomique dans `auth_verification` ; une seconde utilisation est refusée. Les réinitialisations de mot de passe emploient le stockage à usage unique natif.

Le changement d’email vérifie successivement l’ancienne et la nouvelle adresse, sans mise à jour non vérifiée. Les messages SMTP sont FR/EN selon la langue du compte. Mailpit capture les messages en staging ; aucun relais vers de vrais destinataires n’est configuré.

## Sessions et MFA

Cookies sécurisés sur l’URL HTTPS explicitement configurée, HttpOnly/SameSite natifs, pas de cache de session dans les cookies. Chaque accès privé relit la session et l’état du compte en base. Les droits sont relus à chaque opération ; aucun rôle administratif n’est embarqué dans un JWT durable.

La MFA TOTP est facultative pour un compte standard et obligatoire pour tout accès administratif. Le secret et les codes de récupération sont chiffrés par Better Auth. La session porte une date `mfaVerifiedAt`, définie seulement après une vérification TOTP ou d’un code de récupération réussie. Un simple `twoFactorEnabled=true` n’accorde aucun accès. Les appareils de confiance sont désactivés. Les anciens cookies/session sans preuve MFA ne donnent pas accès à l’administration.

Les opérations sensibles exigent une réauthentification récente (10 minutes) ; le mot de passe est vérifié par l’API serveur native Better Auth. Les administrateurs ne peuvent pas désactiver la MFA tant qu’ils ont des droits administratifs. Une réinitialisation administrative révoque toutes les sessions, supprime l’enrôlement et bloque l’accès administratif jusqu’à un nouvel enrôlement vérifié.

## Staging fermé

`APP_ENV=staging`, `PUBLIC_SIGNUP_ENABLED=false`, `REAL_DATA_COLLECTION_ENABLED=false`. Aucun code d’invitation n’est demandé. La variable privée `STAGING_SIGNUP_ALLOWLIST` contient les seules adresses autorisées, séparées par des virgules ; elle est vide par défaut (inscription fermée). Le serveur normalise espaces et casse et vérifie cette liste à chaque création et changement d’email en staging. Même avec les deux drapeaux publics à true, une adresse absente de cette liste est refusée. Cette exception staging ne permet pas de contourner les drapeaux d’ouverture en production.

Ajouter une adresse dans les paramètres privés Dokploy, puis redéployer GAME dev. Ne jamais commiter la liste réelle. Le titulaire d’un compte personnel de test doit en faire explicitement la demande ; les tests automatisés utilisent toujours des données fictives. Les inscriptions événement/tournoi et la collecte générale restent désactivées. La commande historique `invite-test` et le champ d’invitation ont été retirés.

## Premier superadministrateur

Aucun compte administrateur par défaut, aucun bootstrap HTTP et aucun administrateur réel créé automatiquement. Faire valider l’identité avant toute attribution personnelle. En staging, utiliser une adresse de test autorisée dans la configuration privée et vérifier le compte via Mailpit privé. Aucun email réel n’est expédié par Mailpit.

```sh
npm run admin -- prepare-bootstrap --output /private/path/bootstrap.token
npm run admin -- bootstrap --email verified@example.invalid --token-file /private/path/bootstrap.token
```

La première commande refuse si un superadmin existe déjà. Le secret expire après 15 minutes et ne s’utilise qu’une fois. La seconde commande exige un compte existant, actif et vérifié, prend un verrou transactionnel, attribue le rôle et écrit l’audit dans la même transaction. L’utilisateur doit ensuite configurer TOTP et vérifier sa session avant d’accéder au panel.

## Récupération et passation

Priorité aux codes de récupération à usage unique. Un autre superadmin vérifié peut réinitialiser la MFA d’un compte via le panel après validation de son identité et réauthentification. Pour un unique superadmin, l’opérateur ayant déjà accès à l’environnement privé peut exécuter :

```sh
npm run admin -- prepare-recovery --output /private/path/recovery.token
npm run admin -- recover-mfa --user-id UUID --token-file /private/path/recovery.token
```

Ce secret expire en 15 minutes, se consomme atomiquement et ne crée aucune session. Après récupération, le mot de passe, l’email vérifié et un nouvel enrôlement TOTP restent nécessaires. L’action est auditée. Ne pas désactiver les contrôles MFA pour récupérer un compte.

Pour la passation : vérifier l’identité du successeur, lui faire vérifier son email et sa MFA, lui attribuer le rôle, tester son accès dans une session distincte, puis retirer les droits de l’ancien responsable. Le dernier superadmin actif ne peut pas être supprimé/désactivé par le panel.

## Suppression

La demande authentifiée et réauthentifiée désactive le compte et révoque ses sessions immédiatement. Elle conserve `deletionRequestedAt` pour traitement par le responsable selon la politique de conservation encore à valider. Aucune suppression définitive ou durée légale inventée. Un superadmin doit transférer ses accès avant de demander sa suppression.
