# Administration des utilisateurs

## Parcours FR/EN

Ouvrir Administration → Utilisateurs, puis choisir une édition ou la vue plateforme si elle est autorisée. La liste dispose de recherches combinées, rôle, statut, vérification, tournoi, tri et pagination serveur de 25 ou 50 comptes. Les filtres MFA, méthode de connexion, activité et la recherche par nom/email sont réservés à la gestion globale des comptes. L’activité est la dernière mise à jour des sessions encore conservées, pas un historique exhaustif.

La vue scoped liste uniquement les comptes ayant une relation avec l’édition/tournoi : inscriptions, équipes ou attributions. Les identités affichent pseudo, @username et avatar ; noms administratifs et coordonnées restent privés. Pour affecter un nouvel organisateur externe à l’édition, utiliser la recherche visuelle dans Permissions : cette intention permet uniquement son identité communautaire et les attributions du périmètre, pas ses inscriptions ou ses coordonnées.

La fiche conserve le contexte édition/tournoi, y compris au changement de langue. Chaque rubrique vérifie sa propre permission serveur : profil privé/sécurité globale, rôles, inscriptions, équipes, finances, billets/présence et audit. Les aperçus sont bornés et indiquent leurs limites ; les modules métier conservent les décisions, exports et listes complètes. Restauration reste explicitement à venir. Aucun billet, paiement ou check-in n’est créé en ouvrant une fiche.

## Actions sensibles

Les opérations globales nécessitent MFA effective et réauthentification récente : modification du profil, désactivation/réactivation, révocation des sessions, réinitialisation MFA et demande de réinitialisation du mot de passe. Le dernier superadmin et les restrictions existantes restent protégés. La demande de mot de passe utilise le lien natif Better Auth ; aucun secret ou jeton n’est affiché. Les tests utilisent uniquement le SMTP simulé.

Le gestionnaire global peut corriger nom, prénom, pseudo, username, bio, Discord, téléphone et langue. Il ne peut pas modifier la découvrabilité consentie par le propriétaire, son email vérifié, son avatar ou ses secrets depuis ce formulaire. La validation commune normalise les téléphones E.164 et conserve les réservations de usernames. L’audit enregistre l’auteur administratif et la cible, sans copie des valeurs personnelles.

Le comité affecte/retire uniquement les rôles spécialisés et de responsables dans ses éditions. Le superadmin dispose des périmètres globaux. Les sélecteurs affichent les noms des éditions et tournois ; UUID et contrôle serveur restent les références de sécurité. Un catalogue de plus de 500 rôles invite à sélectionner une édition ; les rôles de base restent triés avant ceux des tournois. Une révocation prend effet dès la requête suivante.

## Confidentialité et sécurité

Réponses privées et non cachables. Les recherches nominatives sont envoyées en POST, pas dans les URL. Aucun token de session, secret MFA, QR, réponse de formulaire ou credential n’est renvoyé. Pas d’annuaire anonyme. Accès direct et substitutions d’UUID vérifiés côté serveur, indépendamment de la navigation. Audit des lectures de fiche et des modifications sensibles ; limites de fréquence côté serveur.

Le formulaire conserve la saisie après erreur, bloque les doubles soumissions et annonce uniquement le résultat confirmé par le serveur. La sortie avec modifications non enregistrées est signalée ; aucune donnée personnelle n’est mise en stockage navigateur persistant. Les modifications concurrentes du profil ne disposent pas encore d’un contrôle optimiste de révision : cette consolidation reste dans UX-02.

## Recette

Sur base isolée et avec des comptes fictifs : rechercher plusieurs champs, combiner les filtres et parcourir deux pages ; inspecter une fiche, changer de langue et de contexte ; modifier un profil après réauthentification ; attribuer/retirer un rôle ; demander un lien de réinitialisation capturé ; révoquer les sessions puis désactiver/réactiver. Vérifier les refus d’un comité d’une autre édition et l’absence de coordonnées dans sa vue. En dev, utiliser uniquement les comptes propres aux opérateurs pour une recette autorisée ; aucun compte personnel n’a été modifié automatiquement par ce lot.

La création de comptes ordinaires conserve le parcours public avec vérification propriétaire. Les comptes réellement sans email ne sont pas simulés : voir [local-accounts-study.md](local-accounts-study.md). OAuth Discord et restauration sont des lots distincts non livrés ici. Les verrous événementiels, financiers et d’accueil restent fermés.
