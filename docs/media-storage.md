# Médiathèque

Le stockage staging est un volume Docker dédié à l’application Site GAME dev, monté sur `/app/data/media`, via Dokploy. `MEDIA_STORAGE_DIR` désigne ce chemin. Le runtime Node non privilégié (UID 1000) doit pouvoir y écrire ; répertoire 700 et fichiers 600. Les fichiers ne sont ni dans Git ni dans la couche éphémère du conteneur. `compose.yaml` monte un volume équivalent pour le développement local seulement.

L’interface MediaStorage expose put/get/remove. Un futur adaptateur S3 peut conserver les clés opaques et contrôles d’accès applicatifs. Ne pas servir ce répertoire directement avec un proxy : la route `/media/{uuid}` vérifie visibilité, droits et parents à chaque requête.

## Contrôles

Maximum 10 Mo par fichier, 24 mégapixels, 8000 pixels par axe ; deux optimisations simultanées au maximum. PNG/JPEG/WebP sont détectés par leur contenu et réencodés en WebP avec miniature, sans EXIF/GPS. Les SVG actifs, externes ou non sûrs sont rejetés ; les SVG acceptés sont convertis en bitmap. Les noms d’origine ne deviennent jamais des chemins de stockage.

Les PDF sont limités à 50 pages, non chiffrés et retraités par Poppler avec limite de durée. Le résultat est un PDF aplati sans scripts/pièces jointes du document source, servi en téléchargement avec CSP sandbox et nosniff. Le traitement ne remplace pas une politique de contrôle éditorial ni une solution antivirus dédiée si les usages futurs l’exigent.

Chaque média est initialement privé. L’approbation publique exige alt FR/EN et référence d’autorisation. Une preuve téléversée reste privée, dans un périmètre compatible. Une image approuvée mais seulement liée à un brouillon demeure inaccessible au public. Les photos explicitement autorisées peuvent alimenter la galerie de leur édition publiée. Les médias de tournois masqués et les éditions privées restent protégés. Aucune photo du partage historique n’est publiée automatiquement.

Les références des brouillons et instantanés publiés empêchent la suppression d’un fichier utilisé ; retirer les références et republier avant de supprimer. Une preuve référencée ne peut être supprimée par FK. Les droits et preuves ne sont jamais renvoyés par le ContentRepository public.

Les deux ressources officielles déjà présentes dans le dépôt sont référencées par des entrées média builtin en lecture seule. Les nouveaux fichiers et copies d’identité utilisent le volume ; les copies deviennent privées et doivent être réapprouvées.

## Sauvegarde et restauration

Voir backup-restore.md. La base contient les références, le volume les octets : sauvegarder les deux et les clés privées séparément. Un volume persistant ne constitue pas une sauvegarde. Aucune sauvegarde distante planifiée n’est configurée à ce jour.

## Avatars personnels

Les avatars sont des WebP 256 × 256 détenus par profile.avatar_key, sur le même volume persistant, avec clés UUID générées. Leur téléversement/suppression ne passe pas par les permissions CMS ; seules les routes personnelles déduisent le propriétaire depuis la session. Ils ne sont jamais listés dans la médiathèque ou les galeries. Lecture authentifiée uniquement, sans cache public. Les mêmes archives chiffrées du volume incluent leurs octets ; préserver les références DB lors de la restauration et prendre en compte les avatars lors des futures purges. Détails et recette dans community-identity.md.

## Médias depuis les formulaires CMS

Les champs affiche, logo, illustration et documents disposent d'un sélecteur de médiathèque avec aperçu, retrait du brouillon et ajout/remplacement depuis le même écran. Les documents filtrent les PDF, les visuels les images ; les preuves restent exclues. Une édition doit d'abord être enregistrée pour recevoir des médias. Un tournoi existant crée les nouveaux fichiers dans son propre périmètre ; les fichiers communs d'édition peuvent être référencés selon les contrôles existants.

Sélecteur de fichier au clavier et dépôt par glisser-déposer, textes alternatifs FR/EN, limite de 10 Mo avant transfert et contrôle réel serveur. La progression distingue transfert et traitement ; aucun succès avant réponse serveur. Une erreur conserve les textes et le fichier choisi pour réessayer. Les sauvegardes sont bloquées pendant les transferts ; la sortie du navigateur signale les opérations en cours.

Les nouveaux médias restent privés et ne deviennent publics ni par téléversement ni par simple sélection : enregistrer le brouillon, puis approuver les droits et publier dans la médiathèque avant la publication du contenu. Retirer un média du brouillon ne supprime pas le fichier ni ses autres références. Les médias privés ajoutés puis abandonnés restent administrables dans la médiathèque ; leur suppression utilise les contrôles de références existants. Aucun stockage du fichier dans Git ni service supplémentaire.

Recette automatisée : refus d'un fichier au contenu invalide, réessai, upload privé scoped tournoi, progression, refus de sauvegarde pendant le transfert, aperçu, enregistrement/réutilisation/retrait, anonymes refusés, FR/EN mobile/desktop et axe. Les contrôles serveur d'optimisation et d'isolation existants restent couverts par la suite PostgreSQL.
