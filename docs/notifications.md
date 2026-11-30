# Notifications et outbox

Les notifications internes et tâches email sont écrites dans la transaction métier. Une panne SMTP ne fait jamais échouer une inscription valide. Les tâches référencent des UUID et une notification, sans copie d’email, téléphone, mot de passe ou jeton. Le destinataire courant doit rester actif et vérifié ; sa langue préférée détermine le rendu FR/EN. Les emails réutilisent le transport Gmail et sa configuration chiffrée existante, sans Mailpit sur le serveur.

Sont couverts invitations, réponses, transfert de capitaine, confirmations attendues, soumission/décision, liste d’attente/promotion, modification de tournoi, annulation et rappels. Les notifications internes sont consultables et marquables comme lues dans `/{lang}/account/play/notifications/`. Les messages des responsables sont textuels, bornés, bilingues et limités à leurs participants confirmés. Les rappels sont limités par auteur et dédupliqués par jour.

## Traitement

`notification_outbox` comporte pending/sending/sent/dead/discarded (destinataire devenu inéligible), tentatives, prochaine échéance et bail UUID. Un lot utilise `FOR UPDATE SKIP LOCKED` ; les envois se font hors transaction de collecte. Un bail de cinq minutes permet la reprise après arrêt. Backoff exponentiel 15 secondes jusqu’à une heure, huit essais puis dead. Les erreurs stockées sont des codes génériques. La clé métier unique déduplique la création ; un Message-ID stable facilite la déduplication SMTP.

SMTP ne fournit pas une garantie exactement une fois : si l’envoi réussit mais que son accusé DB est perdu, une reprise peut livrer un doublon. La garantie est une livraison au moins une fois, avec déduplication interne et bail. Ce compromis est explicite et ne remplace pas une supervision de la file.

## Activation et exploitation

Les deux variables `NOTIFICATION_EMAILS_ENABLED` et `NOTIFICATION_WORKER_ENABLED` restent false à la livraison. Elles concernent seulement les messages événementiels : les emails Better Auth continuent à utiliser Gmail. Le worker intégré au processus SSR, idempotent, démarre sur la première requête si les deux drapeaux sont true et l’environnement n’est pas test ; intervalle 15 secondes, aucun service supplémentaire ni Redis. Les verrous permettent plusieurs processus, mais le déploiement reste à un réplica.

Une exécution opérateur ponctuelle : `npm run notifications -- once` (requiert le drapeau emails true). Reprise d’une tâche dead : `npm run notifications -- retry-dead UUID`, accès terminal privé uniquement, avec audit sans contenu. Ne jamais envoyer les tâches de recette via Gmail réel. Le panel des participants présente les compteurs de file par périmètre et l’état de livraison ; prévoir une alerte d’exploitation avant ouverture.

Tests : transport injecté simulé et identités fictives ; essais de panne, retry, déduplication, bail expiré, persistance transactionnelle et absence de coordonnées dans les tâches. La rétention des notifications/historiques doit être fixée avant l’ouverture réelle ; aucune purge non validée.

## Phase 5 — notifications financières et billets

Nouveaux événements : montant dû/instructions, paiement reçu/partiel, rappel manuel d’échéance, ajustement, gratuité, remboursement approuvé/exécuté, billet disponible/révoqué/remplacé. Ils utilisent la même outbox transactionnelle, déduplication et reprise ; ni adresse bancaire personnelle ni token de billet dans les tâches. Les rappels sont des actions autorisées, limitées et dédupliquées par jour, pas une nouvelle tâche planifiée externe. Gmail et ses clés restent inchangés. Les deux drapeaux d’envoi/worker restent faux sur GAME dev ; tests avec transport simulé uniquement.
