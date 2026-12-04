# Restauration — réservations indépendantes

Implémentation en recette, non activée sur GAME dev. Aucun menu, prix, allergène ou créneau officiel inventé. Voir backlog FOOD-01–04 et progress.md pour les preuves et le commit effectivement déployé.

## Séparation des domaines

Les prix sont descriptifs, en centimes entiers, avec `null` distinct de zéro. Aucun paiement, état payé, transaction, remboursement, QR EPC, portefeuille, billet ou contrôle financier n'est créé ou modifié. L'éligibilité peut exiger une inscription GAME acceptée, ou seulement un compte actif vérifié ; elle ne lit jamais le solde. Les commandes gardent leurs propres UUID, référence et états.

Trois verrous opérateur indépendants, faux par défaut : FOOD_MENU_ENABLED, FOOD_RESERVATIONS_ENABLED, FOOD_KITCHEN_ENABLED. La collecte réelle doit aussi être autorisée pour les réservations. Les autorisations par édition publiées se combinent avec ces verrous. Le menu peut être consultable sans réservation ouverte. Retirer le menu n'empêche pas une annulation encore autorisée si le verrou de réservation reste ouvert. Toutes les opérations restent fermées dans le déploiement prévu.

## Configuration

Dans Administration → Menu restauration : catégories, produits, variantes, options et leurs libellés FR/EN, photos, allergènes revérifiés, prix indicatifs, stocks partagés/variantes et limites par personne, disponibilité et créneaux. Sauvegarde de brouillon séparée de publication ; révisions optimistes et saisie conservée en cas d'erreur. La publication impose les traductions et l'attestation des allergènes. Une absence de stock/capacité configuré n'est jamais interprétée comme illimitée. Les quantités illimitées doivent être choisies explicitement.

Les photos sont créées privées via le formulaire du produit déjà enregistré. JPEG/PNG/WebP réels uniquement, limites et réencodage du pipeline média existant, EXIF supprimé, fichiers sur le volume existant. Une approbation explicite avec alt FR/EN et référence des droits précède leur utilisation publique. Le rôle catering peut lire ses médias dédiés ; il n'obtient aucun accès général aux preuves/documents privés du CMS. Une référence brouillon ou publiée interdit la suppression. Les contraintes SQL protègent aussi les références contre une ancienne version web.

Les dates de créneau utilisent des valeurs ISO avec fuseau explicite ; affichage localisé dans l'interface. Statuts brouillon/ouvert/fermé, capacité en commandes et/ou portions, délai minimum, cutoff et fermeture exceptionnelle. Les horaires d'un créneau avec réservations ne peuvent plus changer silencieusement. Réduire une capacité ou un stock sous l'utilisation existante est refusé.

## Réservations et cuisine

Menu public `/fr/restauration/` et `/en/restauration/`. Espace propriétaire `/[lang]/account/catering/` : panier en mémoire seulement, variantes/options, quantité, créneau obligatoire, remarque 300 caractères sans donnée médicale, brouillon ou confirmation avec référence courte. Les stocks ne sont pas retenus par un brouillon ; la confirmation revérifie les données actuelles. Les identifiants de produit/version viennent du serveur ; les prix et totaux envoyés par un client sont refusés.

États : draft → reserved → preparing → ready → collected. Annulation possible avant préparation et délai configuré pour le propriétaire. Le personnel peut annuler avec raison ; après préparation, stock/capacité restent consommés par défaut et leur libération exige une action explicite. `no-show` nécessite un créneau terminé. Les retraits sont des POST explicites, jamais une consultation ou un scan GET ; le double retrait est idempotent. Aucun QR de retrait n'est requis pour ce lot.

Administration → Cuisine et retraits : recherche référence/pseudo, filtres créneau/état/retard, pagination, quantités cumulées sur la file filtrée complète, sélection groupée bornée à 50, transactions atomiques et export CSV minimisé. Pas de coordonnées, noms légaux ou informations financières. La référence courte permet une recherche ; elle n'est pas un secret d'authentification.

Un verrou transactionnel PostgreSQL par édition est partagé par **toutes** les modifications de configuration, publication, stocks, capacités et commandes. Il protège les dernières portions/places entre connexions ou réplicas ; les autres éditions restent indépendantes. Les commandes et événements sont idempotents, avec hash canonique et contraintes uniques. Les versions publiées et instantanés de lignes conservent les intitulés, options, portions et prix indicatifs d'origine. Une modification explicite du panier utilise la version courante et est refusée si le menu a changé sans révision par le participant.

Notifications internes/outbox FR/EN, sans copie des remarques. Les verrous existants d'emails/worker restent fermés ; aucun envoi réel pendant les tests. La future diffusion Discord reste indépendante.

## Autorisations et duplication

Rôle `catering` limité à l'édition ; permissions food.read/configure/publish/prepare/collect/cancel/export. MFA effective et réauthentification récente aux mutations/exports. Le comité peut attribuer ce rôle dans ses propres éditions. Aucun droit finances, sessions, coordonnées ou superadmin n'en découle. Le retrait prend effet à la requête suivante. Audit des configurations/publications/actions/export sans contenu personnel inutile.

La duplication d'édition propose explicitement **la structure du menu sans photos** : nouvelles catégories/produits/variantes/options, brouillons seulement. Prix remis à inconnu, stocks à configurer, allergènes à revérifier, disponibilité et activations fermées. Aucune commande, réservation de stock, créneau actif, ancienne attribution ou configuration financière/SMTP n'est copiée.

## Avant ouverture réelle

Validation des menus, allergènes, horaires/capacités, modalités de retrait et personnes responsables (EXT-08). Confidentialité, conservation des commandes/remarques, habilitations et procédure d'effacement (EXT-07). Sauvegarde indépendante toujours à définir. Aucun de ces points n'est remplacé par une recette fictive ; aucune activation réelle n'est autorisée par le développement de ce module.
