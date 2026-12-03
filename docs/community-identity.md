# Identité communautaire — lot initial

Le compte Better Auth et son UUID restent inchangés. Le pseudo d’affichage `nickname` n’est pas unique et conserve sa valeur existante. Le username GAME est une référence humaine distincte, choisie depuis Mon profil ; aucun username n’est généré depuis l’email, le nom administratif ou Discord. Les comptes existants peuvent continuer sans le renseigner.

## Username

Forme canonique : NFKC, espaces extérieurs retirés, minuscules, 3–24 lettres ASCII/chiffres/underscores, début et fin alphanumériques. Les noms officiels/système sont réservés. La validation serveur est l’autorité ; une contrainte SQL protège le format et l’unicité, un verrou transactionnel sur le compte et sur le nom sérialise les changements concurrents.

`username_claim` réserve les noms anciens et actuels. Un ancien nom peut être repris par son propriétaire initial, jamais par un autre compte. La suppression du compte conserve la réservation avec propriétaire nul : aucune réattribution automatique. Les changements sont audités sans copie du username dans le journal. La conservation de cette protection contre l’usurpation doit être intégrée à la politique de conservation encore à valider.

Le profil ajoute une bio facultative de 280 caractères et une découvrabilité volontaire, désactivée par défaut. La recherche communautaire et les invitations visuelles sont décrites dans le lot ID-03 ci-dessous ; le réglage ne crée pas d’annuaire public. Aucune coordonnée ni nom administratif n’est exposé par ces ajouts.

## Avatar personnel

Le propriétaire téléverse, recadre et supprime son avatar depuis Mon profil, sans droit CMS. JPEG, PNG et WebP uniquement, 5 Mio maximum, dimensions maximales 4096 × 4096, une seule image. Le type annoncé et le nom du fichier ne sont jamais considérés comme une preuve du contenu. SVG, documents, animations et fichiers invalides sont refusés.

Le serveur applique l’orientation, le recadrage carré (positions normalisées et zoom 1–4), puis produit un WebP 256 × 256 sans métadonnées EXIF/GPS. Deux conversions au maximum dans un processus ; dix opérations par minute et par compte via le rate limiter partagé. Aucun téléchargement d’URL distante n’est proposé : aucun proxy arbitraire ou accès réseau issu d’une URL utilisateur. L’import/cache Discord reste à développer séparément.

Les octets utilisent l’abstraction de stockage et le volume média existants. `profile.avatar_key` contient uniquement une clé générée côté serveur. Les originaux ne sont pas conservés. Une transaction verrouille le compte et remplace la référence ; le nouveau fichier est retiré en cas d’échec de transaction, l’ancien après validation. Un échec de nettoyage signale seulement une opération à reprendre, sans donnée personnelle dans les logs.

Lecture par `/api/avatar?userId=UUID` : compte connecté, email vérifié et propriétaire de l’image actif ; image uniquement, sans coordonnées, noms, bio ni historique. Les autres joueurs connectés peuvent voir un avatar dont ils connaissent la référence, comme indiqué au propriétaire. Aucun accès anonyme, cache privé désactivé et `nosniff`. Le serveur détermine toujours le compte à modifier depuis la session ; un champ `userId` injecté dans un téléversement ou une suppression est refusé. Origine et rate limiting contrôlés. L’avatar de secours est une ressource SVG locale fixe.

Les fichiers d’avatars sont inclus dans la sauvegarde du volume. Lors d’une future purge définitive, traiter leurs références et octets avec la politique de conservation ; la désactivation rend déjà l’avatar inaccessible. La médiathèque CMS ne liste ni ne supprime ces fichiers personnels.

## Migrations et retour arrière

0014 ajoute les réservations et les champs optionnels username/bio/découvrabilité ; 0015 ajoute la référence d’avatar. Aucune génération automatique, aucun remplacement des pseudos ni changement des UUID. Migrations additives, sans suppression ni conversion des valeurs historiques. Le web précédent peut continuer à lire et modifier les anciens champs ; le rollback applicatif n’exige pas de supprimer les nouvelles colonnes ni les fichiers. Tester la restauration DB/médias/paramètres et la conservation des anciennes colonnes avant migration réelle.

## Recette

Sur des comptes fictifs en base isolée : collision concurrente de casse, noms réservés, changement/reprise par le propriétaire, interdiction de réattribution après suppression, client ancien sans nouveaux champs, maintien des UUID/pseudos ; téléversement réel, recadrage, suppression des métadonnées, limites/type, CSRF, refus d’un destinataire injecté, remplacement des fichiers, lecture authentifiée et suppression personnelle. Parcours FR/EN mobile/desktop et clavier, erreurs/retry du profil et absence de régression auth/MFA/CMS/inscriptions/finances.

## Recherche et invitations visuelles — lot ID-03

La route GET /api/players exige une session vérifiée ; aucun annuaire anonyme. Requête normalisée de 3 à 40 caractères, dix résultats maximum, trente requêtes par minute par compte. Un username exact, éventuellement préfixé par @, peut être partagé et recherché même sans découvrabilité partielle. La recherche partielle de pseudo/username et la recherche exacte du pseudo Discord renseigné sont réservées aux profils ayant accepté la découvrabilité. Ce pseudo Discord saisi manuellement n’est pas une preuve de liaison OAuth.

Les résultats renvoient uniquement référence interne, pseudo, username et URL d’avatar ; aucun email, téléphone, nom administratif ou secret. Compte désactivé, non vérifié ou en suppression exclu. Les wildcards SQL saisies sont échappées ; aucune requête globale vide. Le capitaine sélectionne visuellement un joueur et confirme avant l’envoi. La route d’invitation continue à vérifier son équipe, son édition, les verrous, les doublons, l’expiration et l’accord individuel du destinataire. Une recherche ne confère jamais de permission ni d’adhésion. L’ancien ciblage UUID reste une compatibilité API interne, sans champ UUID à partager dans l’interface.

Les membres et compositions utilisent pseudo/@username et avatar local, avec avatar de secours. Renommer un compte ne réécrit pas les compositions historiques ni les relations ; un UUID n’est pas utilisé comme libellé humain. L’interface d’administration étendue reste un lot suivant. L’envoi des invitations et la gestion des équipes restent soumis aux verrous événementiels existants, fermés sur GAME dev.
