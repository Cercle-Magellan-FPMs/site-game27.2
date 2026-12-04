# Badges imprimables

## Nature et activations

Un badge est un support visuel, sans attribution de rôle, inscription, paiement, billet ou présence. Sa catégorie est un texte FR/EN configurable, pas une preuve d'autorisation. Les données financières et coordonnées sont exclues.

Les exports de personnes réelles exigent `BADGE_EXPORTS_ENABLED=true` **et** un modèle explicitement activé pour son édition. Le défaut est fermé ; cette livraison ne modifie aucun verrou réel. Les aperçus fictifs, marqués DEMO - NO ADMISSION, permettent de préparer les modèles avec les exports fermés. Un aperçu ne lit aucun billet ni profil participant.

## Comité et accueil

Administration → Badges imprimables, choisir l'édition puis un modèle ou Nouveau modèle. Configurer nom, catégorie FR/EN, dimensions en mm, orientation, format de feuille (A4 par défaut), marges, espacement, fond perdu, repères, couleurs et logo commun approuvé de l'édition. Les dimensions 85 × 55 mm proposées sont un exemple technique à confirmer selon les porte-badges, pas une donnée officielle.

Choisir les informations utiles : pseudo, @username et avatar ; nom/prénom, équipe, liste des tournois et QR restent configurables. Les noms administratifs et QR exigent des permissions distinctes. Les nouveaux modèles sont désactivés ; leur modification est versionnée, avec conflit explicite et conservation de saisie. Supprimer un modèle ne modifie pas les copies déjà imprimées. Les logos référencés ne peuvent pas être supprimés de la médiathèque ; leur approbation est requise pour un export réel.

Filtrer par tournoi, équipe, pseudo/@username et état de l'inscription GAME. La recherche d'équipe permet de retrouver des résultats au-delà des vingt premières propositions. La liste est paginée par 25 comptes, vérifiés et actifs, liés au périmètre. Un responsable de tournoi ne voit que son tournoi ; un changement de filtre remet la sélection à zéro. Les sélections sur plusieurs pages sont conservées et dédupliquées par UUID, avec 200 personnes maximum par fichier. Les comptes sans nom communautaire affichent GAME, jamais un email en remplacement.

Le PDF peut être une planche ou une page aux dimensions de chaque badge. Télécharger puis contrôler le rendu avant impression **à 100 %**, sans adaptation à la feuille. La préparation montre un état d'attente et le nombre réel de badges/pages confirmé par le serveur. Les dimensions, marges et nombre par feuille sont calculés côté serveur. Un contenu trop long pour rester lisible bloque la génération : augmenter le format ou réduire les rubriques, sans omission silencieuse des tournois.

## Permissions et confidentialité

- `badge.read` : modèles et sélection minimale du périmètre.
- `badge.manage` : création/modification/suppression des modèles d'une édition.
- `badge.export` : PDF de personnes du périmètre, avec MFA effective et réauthentification récente.
- `badge.names` : noms administratifs dans le PDF, uniquement si le modèle le demande.
- `badge.qr` : réutilisation privée du jeton d'un billet existant, jamais son émission.

Superadmin et comité reçoivent ces permissions dans leurs périmètres respectifs. Accueil et responsables de tournoi disposent de lecture/export dans leur périmètre, sans gestion des modèles, noms ni QR par défaut. La création d'un nouveau tournoi ajoute les permissions de lecture/export à son groupe transactionnellement. Retrait de droits effectif dès la requête suivante. Les protections natives de session/MFA et de CSRF restent applicables aux API.

Aucun PDF personnalisé n'est stocké publiquement sur le serveur. Les réponses sont `private, no-store`, les requêtes de sélection/export en POST, les noms de téléchargement génériques. L'audit enregistre auteur, modèle, édition/tournoi et compteurs, sans copie des noms ou jetons. Une copie téléchargée relève des procédures privées de l'organisation ; ne pas la déposer dans Git ou une galerie publique.

## QR et avatars

Le QR éventuel contient uniquement le jeton opaque existant du billet. Il exige aussi les activations de billetterie existantes et un billet encore valide. Aucun QR n'est créé pour une personne sans billet ; un billet révoqué n'est plus réutilisé. Un QR déjà imprimé reste soumis à la vérification serveur et à la révocation immédiate. Scanner ou ouvrir le PDF ne fait aucun check-in.

Les avatars locaux WebP sont relus sur le stockage privé et convertis en PNG pour PDFKit ; aucune requête distante vers une URL utilisateur. Avatar de secours vectoriel en cas d'absence. Logos convertis depuis les médias contrôlés, jamais depuis HTML ou URL arbitraire.

## Moteur PDF et polices

PDFKit 0.21.0 / Fontkit 3.0.0, génération Node.js locale. Les polices libres Noto Sans, Noto Sans Arabic, Noto Sans CJK, Devanagari, Hebrew, Symbols et Noto Emoji sont embarquées et sous-ensemblées. Le manifeste fonts.json fige URL sur commit, taille et SHA-256 ; `npm run fonts:prepare` vérifie les fichiers et licences au build. Cache local `.cache/badge-fonts`, ignoré par Git, copié dans l'image runtime. Aucune dépendance réseau à l'exécution ; `BADGE_FONT_DIR` peut fournir le chemin de ces fichiers préparés.

La composition utilise l'algorithme bidirectionnel Unicode bidi-js et le façonnage de Fontkit, avec validation visuelle pour les écritures concernées. Les polices couvrent notamment latin, grec, cyrillique, arabe, japonais, coréen, hébreu, devanagari et des emoji monochromes. Un caractère absent bloque un export réel plutôt que d'imprimer une identité altérée. Les caractères de contrôle de direction arbitraires sont retirés. Une police supplémentaire nécessitera une source/licence contrôlée et une nouvelle recette ; aucun fallback réseau silencieux.

Limites : 200 badges/fichier, 50 Mo de sortie, un export réel simultané par processus, rate limiting, aperçu fictif limité en fréquence. Les médias et polices ne sont pas exécutables ; aucun HTML, script, pièce jointe active ou formulaire PDF n'est ajouté.

## Vérifications et recette physique restante

Tests : géométrie A4, rotation, marges/fond perdu et absence de chevauchement ; conflits concurrents ; services et HTTP, isolation édition/tournoi, CSRF, MFA/retrait de droits ; confidentialité ; logos référencés ; déduplication et absence de mutation financière/billetterie/présence/rôles ; PDF en mm, pagination, textes internationaux, avatars et QR décodé depuis le PDF, puis révocation.

Recette physique à faire séparément : dimensions des porte-badges, feuille à l'échelle 100 %, repères/marges imprimables réelles, lisibilité, logo autorisé et scan Android/iOS. Aucun résultat de test automatisé ne vaut validation du papier ou autorisation d'ouverture. Les activations demeurent fermées avant validation opérationnelle.
