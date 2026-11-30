# Équipes et invitations

Une équipe appartient à une édition et peut être utilisée dans plusieurs tournois compatibles. Plusieurs appartenances générales sont autorisées. Aucun lien automatique entre capitaine et rôle administratif. Le créateur devient membre confirmé et capitaine dans une transaction. Le capitaine peut organiser une équipe sans être joueur inscrit au GAME ; chaque joueur sélectionné doit satisfaire les conditions du tournoi.

## Invariants

Une équipe active possède exactement un capitaine, référencé par un unique pointeur et une appartenance confirmée. FK différée et triggers PostgreSQL vérifient ces invariants en fin de transaction. Les membres sont confirmés uniquement par leur propre acceptation. Le transfert vérifie le nouveau membre actif et est atomique ; deux transferts concurrents ne laissent aucun capitaine absent. Le capitaine doit transférer ou dissoudre avant de partir.

Les noms sont normalisés Unicode NFKC, 2 à 40 caractères, limités aux lettres/chiffres/espaces et ponctuation simple. Une clé insensible à la casse et aux espaces successifs évite les collisions dans une édition ; les noms administratifs réservés sont refusés. Aucun HTML libre. Le logo facultatif est contrôlé et converti en WebP sans métadonnées par la chaîne média existante ; il reste privé, hors Git et persistant sur le volume média.

## Invitations ciblées

Invitation par identifiant de joueur partagé directement, ou email connu du capitaine. Aucun moteur de recherche public d’utilisateurs. L’UUID d’invitation ne donne aucun droit : le destinataire doit être connecté, actif, vérifié et correspondre à la cible. Le délai `invitationTtlHours` est configurable par édition (1–168 h, défaut 48 h). Acceptation, refus, expiration et révocation sont à usage unique et audités. Pas de lien générique dans cette livraison.

Pour une cible email, la base conserve une empreinte HMAC liée à un secret existant, pas une adresse dans l’invitation. La réponse au capitaine et l’état initial ne révèlent pas l’existence d’un compte. Aucun email d’invitation n’est envoyé à une adresse inconnue ; un compte vérifié correspondant retrouve son invitation dans son espace. Le capitaine voit les états, pas les coordonnées privées. Limite d’invitations : dix par jour et par auteur, en complément de la limite des routes.

## Départ, exclusion et dissolution

Un membre peut partir ; le capitaine peut exclure un autre membre confirmé. Cela ne modifie pas silencieusement l’instantané d’un tournoi déjà inscrit. Les modifications de composition passent par les règles du tournoi, avec confirmations personnelles. Le capitaine doit reconnaître explicitement l’annulation des inscriptions actives avant dissolution. Invitations révoquées, inscriptions annulées et historique sont conservés.

Une désactivation ou demande de suppression transfère le capitaine au plus ancien membre confirmé actif ; sans successeur, l’équipe est dissoute. Les participations de la personne sont retirées et les places libérées dans la transaction. Une réactivation ne réinscrit personne automatiquement. La modération administrative (renommage, transfert à un membre confirmé, dissolution) exige périmètre édition, MFA récente, motif et audit.

## Interface et limites

`/{lang}/account/play/teams/` et `/invitations/`. Les informations publiques se limitent aux contenus expressément publiés ; aucune liste publique de joueurs/équipes n’est activée. La recherche volontaire Looking For Team est préparée dans le modèle (`lftEnabled`, `lookingForTeam`, `lookingForPlayers`, tous faux), mais son annuaire/contact n’est pas livré ni activable depuis l’interface. Ce module facultatif est reporté pour privilégier les inscriptions et leur sécurité.
