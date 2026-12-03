# Authentification — phase 2

Better Auth 1.7.29, adaptateur Drizzle 1.7.29 et PostgreSQL 18. Aucun SSO ni fournisseur social. Les mots de passe sont exclusivement dérivés et vérifiés par Better Auth ; l’application ne stocke jamais de mot de passe en clair.

## Parcours

Les routes `/{fr|en}/account/` proposent création, vérification email, connexion, déconnexion, récupération, changement de mot de passe et d’email, profil, sessions et MFA. Le compte reste indépendant de toute édition. L’email est obligatoire et vérifié ; pseudos et téléphone sont facultatifs. Téléphone validé par libphonenumber-js, pays BE par défaut et format E.164 en base.

La création d’un compte reçoit uniquement le rôle standard `user`, depuis un hook serveur. Les propriétés administratives Better Auth ont `input:false` ; l’API d’inscription rejette explicitement les tentatives d’injection de rôle. Aucun endpoint d’écriture générique du profil Better Auth n’est exposé ; le service profil applique un schéma Zod strict.

Les liens email sont générés et validés par Better Auth. Ils sont transportés dans le fragment d’une URL de l’interface, jamais dans une URL HTTP exposée au reverse proxy. À l’ouverture du lien de vérification, le navigateur retire le fragment de l’URL puis transmet automatiquement le jeton dans un corps POST JSON. Aucun second clic n’est nécessaire ; le succès redirige vers la connexion. Les erreurs de lien expiré ou déjà utilisé sont affichées en FR/EN. Les liens de vérification ont, en plus de la signature/expiration natives, un registre de consommation atomique dans `auth_verification` ; une seconde utilisation est refusée. Les réinitialisations de mot de passe emploient le stockage à usage unique natif.

Le changement d’email vérifie successivement l’ancienne et la nouvelle adresse, sans mise à jour non vérifiée. Les messages SMTP sont FR/EN selon la langue du compte. Le comité configure un compte Gmail par édition depuis le panel ; les emails de compte utilisent celui de l’édition mise en avant.

## Sessions et MFA

Cookies sécurisés sur l’URL HTTPS explicitement configurée, HttpOnly/SameSite natifs, pas de cache de session dans les cookies. Chaque accès privé relit la session et l’état du compte en base. Les droits sont relus à chaque opération ; aucun rôle administratif n’est embarqué dans un JWT durable.

La MFA TOTP est facultative pour un compte standard et obligatoire pour tout accès administratif. Le secret et les codes de récupération sont chiffrés par Better Auth. La session porte une date `mfaVerifiedAt`, définie seulement après une vérification TOTP ou d’un code de récupération réussie. Un simple `twoFactorEnabled=true` n’accorde aucun accès. Les appareils de confiance sont désactivés. Les anciens cookies/session sans preuve MFA ne donnent pas accès à l’administration.

Les opérations sensibles exigent une réauthentification récente (10 minutes) ; le mot de passe est vérifié par l’API serveur native Better Auth. Les administrateurs ne peuvent pas désactiver la MFA tant qu’ils ont des droits administratifs. Une réinitialisation administrative révoque toutes les sessions, supprime l’enrôlement et bloque l’accès administratif jusqu’à un nouvel enrôlement vérifié.

## Bêta ouverte

Sur GAME dev : `APP_ENV=staging`, `PUBLIC_SIGNUP_ENABLED=true`, `REAL_DATA_COLLECTION_ENABLED=true`. Toute adresse peut créer un compte, sans code ni liste d’adresses autorisées. Les mêmes drapeaux contrôlent l’ouverture dans tous les environnements ; les valeurs par défaut restent fermées. Le rôle initial reste exclusivement `user`. Les inscriptions événement/tournoi ne sont pas implémentées.

L’envoi dépend de la configuration Gmail dans `/{lang}/admin/mail/`, accessible au comité de l’édition et au superadministrateur après MFA. Sans SMTP configuré, les comptes peuvent être créés mais restent non vérifiés ; l’interface indique l’attente et permet de redemander un lien après configuration. La vérification native n’est jamais désactivée. Les fixtures automatisées emploient exclusivement un SMTP local sans relais et des destinataires fictifs.

## Premier superadministrateur

Aucun compte administrateur par défaut, aucun bootstrap HTTP et aucun administrateur réel créé automatiquement. Faire valider l’identité avant toute attribution personnelle. Le bootstrap exige un compte existant actif et vérifié. Le premier compte de cette bêta a été vérifié pendant l’initialisation privée avant le retrait de Mailpit. Gmail est désormais configuré ; les nouveaux comptes utilisent les liens email natifs.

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

## Conservation en phase 3

Le CMS ne recrée ni comptes, ni sessions, ni enrôlements MFA. La bêta reste ouverte à toutes les adresses selon les paramètres autorisés, sans code ni liste. La vérification automatique au clic et les contrôles de réauthentification sont conservés. Le choix de l’édition mise en avant ne change pas le Gmail utilisé pour les emails de comptes : l’activation d’une autre configuration est explicite dans le panel Emails. Les nouvelles fonctions CMS exigent les mêmes preuves MFA côté serveur ; aucun lien de prévisualisation ne contourne ces contrôles.

## Comptes sans email

L’étude du 3 décembre 2026 confirme que Better Auth 1.7.29, dernière stable vérifiée, impose encore un email à chaque compte. Aucun compte local avec fausse adresse, schéma nul forcé, fork ou système d’authentification parallèle. USER-02 reste bloqué par le support stable amont ; voir local-accounts-study.md pour les sources, preuves et conditions de reprise. Les autres fonctionnalités et les comptes ordinaires continuent indépendamment.
