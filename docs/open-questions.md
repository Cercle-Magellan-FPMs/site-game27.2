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

Choix techniques désormais appliqués : PostgreSQL 18, Drizzle, Better Auth autonome, TOTP, comptes runtime/migration distincts et Gmail configuré depuis le panel. UUID stables mappés aux contenus historiques. Aucune vraie identité administrateur n’est créée automatiquement.

Décision du porteur : pas encore de destination indépendante de sauvegarde ; préparer les commandes et la restauration, reporter la planification. Restent à choisir le stockage, la rétention, RPO/RTO, le propriétaire des clés de chiffrement et la supervision.

À finaliser pour la bêta et avant les inscriptions événementielles : politique de confidentialité complète, durées par catégorie, procédure de suppression/export, responsable du traitement et règles concernant les mineurs. À la demande du porteur du projet, la création de comptes est ouverte à toutes les adresses sur GAME dev ; aucun code ni liste d’adresses n’est conservé. Gmail est configuré depuis le panel ; conserver ses secrets. La réception finale des emails reste à vérifier en recette métier ; Mailpit reste arrêté.

## Après phase 3

- GAME 27 : confirmer dates détaillées des activités/tournois, Counter-Strike, prix, sponsors actuels, récompenses et règlements manquants. Ne pas confondre les indications de l’affiche avec les coordonnées officielles validées.
- Fonctionnel : valider les textes confidentialité/conservation, règles mineurs/remboursements et finalités des champs supplémentaires. Les comptes de bêta restent ouverts selon l’autorisation reçue ; aucune inscription événementielle n’est ouverte.
- Technique : choisir stockage distant chiffré, planification/rétention/alertes, RPO/RTO et éventuelle migration S3 ; antivirus dédié à évaluer selon les usages des PDF.
- Comité : remplir FR/EN, prix/conditions, niveaux et sponsors vérifiés, dates et points à réviser des copies, édition mise en avant et droits médias.
- Responsables : confirmer paramètres de tournoi, traductions, règlements, programme associé et définitions de formulaires minimales. La soumission attend la phase 4.

## Après phase 4 — conditions encore ouvertes

- Informations GAME 27 : règlements/modalités FR/EN définitifs, mineurs, annulations, prix/gratuité, horaires, périodes, critères et confirmations de tournois (Counter-Strike inchangé).
- Décisions fonctionnelles : validations GAME/tournois, profils réellement nécessaires, quotas facultatifs, remplaçants, incompatibilités et responsabilités ; rétention/base légale des réponses, preuves, historiques et notifications. LFT facultatif reporté et inactif.
- Décisions techniques/opérationnelles : stockage indépendant et planification des sauvegardes, fréquence, rétention, RPO/RTO, alertes d’outbox/DB/SMTP, recette Gmail autorisée, revue de charge avant ouverture.
- Comité : publier les informations et choisir les activations par édition/tournoi après validation, rôles avec MFA et passation. Aucune activation automatique par dates ou duplication.
- Responsables : formulaire publié, effectifs, calendrier/verrouillage, validation, attente, règles/éligibilité, incompatibilités et cas d’exception. Les paramètres financiers généraux restent au comité.
- Exploitant : ouvrir séparément les trois drapeaux événementiels après revue ; ne pas modifier l’ouverture existante des comptes. Les données réelles d’inscription demeurent désactivées dans cette livraison.

## Après phase 5 — à décider avant ouverture

Tarifs officiels, prix des remplaçants, mode par joueur/par équipe et partage entre titulaires ; validation comité de chaque proposition. Bénéficiaire/IBAN/BIC réels vérifiés, méthodes/délais, partiels/collectifs, limites de remises/gratuités, conditions d’annulation et remboursement, tardifs, émission sur place, conditions d’accès et retours. Aucun exemple n’est importé comme tarif officiel. Qualifications fiscales des reçus, conservation des données financières/présence, politique de confidentialité et responsabilités doivent être validées.

Restent à préparer : sauvegarde indépendante et supervision, recette physique Android/iOS, procédure de secours et formation trésorerie/accueil avec MFA. Prestataire en ligne et intégration bancaire non choisis/non activés. Seule une décision ultérieure de mise en service ouvre séparément paiements, billetterie, check-in, inscriptions et notifications ; cette livraison ne le fait pas.

## Dépendance technique — comptes sans email

USER-02 : support natif stable de Better Auth pour User.email nullable encore absent au 3 décembre 2026. Aucune adresse de remplacement ni authentification parallèle autorisée. Reprendre après disponibilité d’une version stable et vérification de migration ; sinon un changement d’architecture ou de contrainte demanderait une décision explicite. Voir local-accounts-study.md ; ne bloque pas les lots indépendants.

## Badge physical validation

Confirm actual holder dimensions, orientation, printable margins and design; 85 x 55 mm is an example, not an official choice. Review the rendered PDF at 100%, paper cut/bleed and phone scan before enabling exports. Decide which categories need names/QR and who may retain the downloaded PDFs. No real print/export gate is opened by this delivery.

## Restauration — avant activation

EXT-08 : menu, allergènes et validation des recettes/options/variantes, prix uniquement indicatifs, stocks, portions et limites, créneaux/capacités, personnel et règles de libération des produits déjà préparés. EXT-07 : finaliser information des personnes et conservation/effacement des commandes et remarques ; ne demander aucune donnée médicale. Les configurations peuvent être préparées sous verrous ; aucune ouverture réelle du menu/réservations/cuisine n'est déduite des tests. La duplication propose une structure sans photos/stock/prix opérationnels, à revoir explicitement.
