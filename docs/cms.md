# Utiliser le CMS

Se connecter, vérifier la MFA et réauthentifier son compte si demandé. Ouvrir Administration puis choisir une édition. Le choix persiste dans un cookie sécurisé ; seules les éditions et rubriques autorisées sont proposées. Les listes proposent recherche, filtres, pagination et états vides. Les fonctionnalités de phase 2 sont conservées.

## Éditions

Le superadmin crée toutes les éditions. Pour déléguer cette possibilité, attribuer le rôle **edition-creator** à un membre du comité depuis Permissions. Cette permission ne donne accès à aucune édition préexistante.

Renseigner nom, année, slug, dates dans le fuseau sélectionné (Europe/Brussels par défaut), lieu/adresse, présentation FR/EN, identité visuelle, contacts et modalités. Enregistrer reste privé. Prévisualiser, puis Publier. La mise en avant est une action distincte ; elle ne change pas Gmail. Archiver conserve les pages publiques. Une édition s’archive au lieu d’être supprimée.

La duplication propose les catégories à reprendre : informations, identité, tournois, formulaires, règlements, informations pratiques, FAQ et structure de programme. Elle crée des UUID neufs et un brouillon. Dates, prix, fenêtres d’inscription et quotas sont remis à réviser ; les contrôles de publication bloquent tant que les points ne sont pas validés. Aucun sponsor, résultat, compte, ancienne attribution, équipe, paiement ou secret SMTP n’est copié. Les responsables des nouveaux tournois sont initialement vides. L’auteur reçoit uniquement une nouvelle attribution sur sa création.

Les médias d’identité autorisés copiés obtiennent des fichiers/UUID distincts, privés et sans preuve d’autorisation copiée : réexaminer les droits avant publication.

## Tournois et formulaires

Le comité crée un tournoi dans son édition : UUID et groupe responsable sont créés atomiquement. Attribuer ensuite les responsables depuis Permissions. Un responsable peut éditer uniquement ses tournois et leurs contenus associés. Counter-Strike reste non confirmé jusqu’à décision explicite.

Configurer format, nombre de joueurs, remplaçants, quota facultatif, fenêtres et verrouillage, liste d’attente, règles, conditions, récompenses et liens. Les dates et compositions incohérentes sont refusées côté serveur. Le prix général reste réservé au comité ; toute proposition de frais spécifiques doit être approuvée par lui.

Le constructeur propose sept types de champs, ordre, UUID stable, portée individuelle/collective, options et libellés FR/EN, caractère obligatoire, contraintes et finalité. Les champs secrets ou sensibles sont refusés ; le responsable doit aussi appliquer la minimisation et examiner les intitulés avant publication. La prévisualisation ne soumet rien. Une version publiée devient immuable ; une modification crée une version suivante. Aucune inscription réelle n’est ouverte.

## Contenus, programme et sponsors

Modifier les pages, activités, FAQ/règlements, annonces et résultats avec des blocs structurés. Aucune injection de HTML/CSS/JS. Les modifications restent en brouillon tant que Publier n’est pas choisi. L’anglais manquant est signalé dans le panel et explicitement indiqué au public lors du recours au français. Une suppression logique retire le contenu public ; le filtre Supprimés permet sa restauration en brouillon.

Le programme utilise des dates/heures, salle, catégorie et association à un tournoi. Le comité gère l’ensemble ; un responsable uniquement son tournoi. Les dates historiques non connues ne sont pas inventées.

Créer les niveaux de sponsoring, puis les sponsors confirmés avec logo, lien, ordre et éventuel niveau. Distinguer les partenaires historiques. Aucun sponsor fictif n’est importé.

## Conflits et disponibilité

Deux éditeurs ne s’écrasent pas silencieusement : un conflit de révision impose de recharger. PostgreSQL est la source de vérité et les publications apparaissent dès la requête suivante. Les anciens slugs publics restent des alias. Sans base disponible, le site répond 503 ; une suppression ne réactive pas les fichiers historiques.

## Recette

1. Créer une édition brouillon, vérifier son absence publique, puis publier et la consulter en FR/EN.
2. Modifier un texte : le public conserve l’ancienne version jusqu’à publication.
3. Dupliquer : contrôler les dates/prix remis à réviser, les nouveaux UUID et l’absence d’anciens responsables.
4. Créer un tournoi, attribuer deux responsables, tester le refus sur un autre tournoi avec leurs sessions MFA.
5. Publier un formulaire, le modifier et vérifier la conservation de sa première version.
6. Charger une image, vérifier sa confidentialité avant approbation et publication du contenu ; retirer le contenu avant suppression du fichier.
7. Ajouter programme, niveau et sponsor confirmé ; vérifier mobile/desktop et archives. Revenir à GAME 27 comme édition mise en avant si cette recette utilise une édition fictive.

## Phase 4 — ouverture et impact des inscriptions

L’édition ajoute `registrationEnabled`, mode de validation GAME, champs de profil requis et durée d’invitation. Le tournoi ajoute `registrationEnabled` (modification réservée au comité), condition d’inscription GAME et incompatibilités UUID au sein de l’édition. Les responsables conservent leurs modalités et quotas ; ils ne peuvent ouvrir seuls la collecte. Le verrou opérateur reste prioritaire. Les duplications réinitialisent les activations et incompatibilités ; aucune inscription, équipe, réponse ou notification n’est dupliquée.

Les modifications affichent le nombre d’inscriptions concernées, conservent les historiques, refusent une baisse de quota sous les places acceptées et les paramètres invalidant un effectif accepté. Les changements significatifs publiés créent des notifications transactionnelles ; une simple sauvegarde de brouillon ne modifie pas la configuration publique. Une nouvelle version de formulaire ne force pas une réinterprétation des anciennes réponses : la demande de mise à jour d’une inscription est une action motivée distincte.
