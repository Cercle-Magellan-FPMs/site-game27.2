# Paiements manuels et instructions

## Activation

Aucun prestataire externe ni banque n’est connecté. Le flux est un virement manuel préparé localement, ou un encaissement sur place enregistré par un opérateur autorisé. `PAYMENTS_ENABLED=true` et la collecte autorisée doivent être combinés à `PaymentConfiguration.paymentsEnabled` pour toute écriture financière. La configuration de l’édition peut être préparée sans activer l’opérateur. La livraison laisse tous les verrous faux et les inscriptions événementielles fermées ; les comptes restent ouverts.

## Configuration

Le tarif général et la devise restent dans le CMS de l’édition, accessible depuis la configuration financière ; pas de deuxième source de prix. PaymentConfiguration contient bénéficiaire, IBAN/BIC, moyens autorisés, délai, paiements partiels/collectifs, limites de réductions, gratuités, instructions FR/EN, conditions de remboursement, politique d’annulation et règles d’accès. Elle n’est jamais copiée lors d’une duplication. Les coordonnées doivent rester vides tant qu’elles ne sont pas validées. Le serveur vérifie longueur nationale et mod-97 de l’IBAN. Un changement bancaire impose MFA récente, confirmation explicite, révision optimiste, audit et avertissement administratif. Aucun credential bancaire ou numéro de carte.

Avant activation, le comité choisit explicitement si les frais de tournoi annulés sont conservés ou libérés. Aucun remboursement n’est automatiquement exécuté, quelle que soit cette politique. Les cas particuliers restent des ajustements motivés. `latePolicy=review` conserve le dossier pour revue ; `block` empêche l’émission impayée après échéance. Aucune annulation automatique d’inscription.

## Référence et QR EPC

Chaque FinancialOrder dispose d’une communication unique stable sans nom/email. La fiche personnelle affiche bénéficiaire, IBAN, BIC, solde exact, communication, échéance et instructions, avec copie individuelle, téléchargement texte et impression/PDF via navigateur. Le QR est généré sur le serveur avec qrcode, sans service tiers. EPC069-12 v3.1, payload version 002, UTF-8, SCT, référence non structurée, correction M et limite 331 octets ; seulement EUR et montant positif. Le BIC est requis hors EEE. Si les données ne permettent pas un QR conforme, les instructions textuelles restent disponibles ; aucun QR approximatif.

Référence normative vérifiée : [European Payments Council — EPC069-12 v3.1](https://www.europeanpaymentscouncil.eu/sites/default/files/kb/file/2024-03/EPC069-12%20v3.1%20Quick%20Response%20Code%20-%20Guidelines%20to%20Enable%20the%20Data%20Capture%20for%20the%20Initiation%20of%20an%20SCT.pdf). Le QR prépare une instruction bancaire ; il ne prouve jamais l’exécution ou la réception.

## Encaissement et affectation

La trésorerie confirme une réception effective avec montant entier en centimes, méthode, date, référence unique de l’encaissement et motif. Pour les virements, utiliser l’identifiant de ligne/relevé bancaire, distinct de la communication GAME du payeur ; plusieurs versements partiels ont chacun une référence d’encaissement différente. Aucune copie complète d’extrait bancaire n’est conservée. La référence unique et la clé d’idempotence empêchent les doublons ; un retry doit réutiliser la même clé et le même contenu.

Une transaction reçue peut rester non rapprochée. Les affectations désignent exactement les commandes individuelles couvertes ; leur somme ne dépasse jamais le reçu. Le paiement collectif doit être autorisé et ne compte qu’une fois dans les recettes. Les paiements partiels sont explicitement configurables. Les trop-perçus sont signalés, sans virement automatique.

Les reçus téléchargés récapitulent les affectations propres au joueur, pas les coordonnées ou le montant global d’un autre payeur. Ce sont des relevés de paiement, **pas des factures fiscales**. La qualification légale/fiscale doit être validée avant usage réel.

## Futur prestataire

`src/server/finance/provider.ts` décrit l’adaptateur d’essais asynchrones, références externes et vérification de webhooks signés. Aucun adaptateur en ligne actif, aucun endpoint webhook permissif et aucun credential fournisseur. Les événements futurs devront appeler le même registre idempotent après vérification serveur des montants et devises.
