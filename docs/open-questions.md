# Questions ouvertes

## Informations manquantes concernant le GAME 27

- Prix d’entrée, conditions d’accès visiteurs et mineurs, modalités d’accueil.
- Validité actuelle de l’invitation Discord, horaires détaillés, prix et récompenses.
- Confirmation de Counter-Strike, formats et modalités encore non publiés.
- Sponsors confirmés de cette édition ; anciens partenaires à maintenir distincts.
- Règlement général et règlements tournoi validés.
- Accès transport, stationnement, accessibilité et consignes d’installation.
- Photos et résultats historiques accompagnés de sources et autorisations explicites.
- Accès effectif aux fichiers Drive ; le dossier a été identifié mais la recherche de son contenu est vide. Les albums GAME 24, 25 et 26 ont été repérés après une lecture initialement lente ; leurs preuves de publication restent à obtenir.

## Décisions fonctionnelles

- Paiement individuel ou collectif, frais par tournoi, gratuités et remboursements.
- Règles de départ/exclusion après verrouillage, remplaçants et validation manuelle.
- Recherche de joueurs/équipes activable par édition.
- Politique de conservation par catégorie, traitement des mineurs, identité du responsable et procédures d’exercice des droits. Validation nécessaire avant collecte.
- Procédure de passation du comité et attribution du droit de création d’une nouvelle édition.

## Décisions techniques

- Fournisseur de paiement : aucun choix arrêté.
- SMTP, domaines d’envoi, stockage média durable, sauvegarde, RPO/RTO et monitoring.
- Versions PostgreSQL/Drizzle/Better Auth compatibles à figer au démarrage de la phase backend.
- Vérification dans Dokploy de l’absence de webhook de production sur `main` ; aucune configuration infrastructure modifiée ici.

## À configurer par le comité

Édition mise en avant, informations FR/EN, affiche et identité, tarifs, ouverture/fermeture des inscriptions événement, conditions, programme, partenaires, FAQ, contacts, liens officiels, annonces et médias autorisés. Désignation des responsables et validation des contenus publics.

## À configurer par les responsables de tournoi

Descriptions FR/EN, formats, effectifs et remplaçants, quota facultatif, liste d’attente, calendrier, validation automatique/manuelle, verrouillage, règlement, récompenses, formulaire et validations autorisées, annonces et résultats. Aucune collecte sensible ou non nécessaire via les champs personnalisés.

## Choix déjà arrêtés

Fin à 17 h le 7 mars 2027 selon la demande utilisateur ; français par défaut ; CTA « bientôt disponibles », sans anciens formulaires ; preuve explicite pour publier une photo ; aucun fournisseur de paiement activé ; aucun déploiement automatique.

## Mise à jour phase 2

Choix techniques désormais appliqués : PostgreSQL 18, Drizzle, Better Auth autonome, TOTP, comptes runtime/migration distincts et Mailpit privé. UUID stables mappés aux contenus historiques. Aucune vraie identité administrateur n’est créée automatiquement.

Décision du porteur : pas encore de destination indépendante de sauvegarde ; préparer les commandes et la restauration, reporter la planification. Restent à choisir le stockage, la rétention, RPO/RTO, le propriétaire des clés de chiffrement et la supervision.

À finaliser pour la bêta et avant les inscriptions événementielles : politique de confidentialité complète, durées par catégorie, procédure de suppression/export, responsable du traitement et règles concernant les mineurs. À la demande du porteur du projet, la création de comptes est ouverte à toutes les adresses sur GAME dev ; aucun code ni liste d’adresses n’est conservé. Le comité doit désormais configurer le compte Gmail d’envoi dans le panel. Les emails attendent cette configuration ; Mailpit n’est plus requis.
