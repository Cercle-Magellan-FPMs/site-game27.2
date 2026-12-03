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
