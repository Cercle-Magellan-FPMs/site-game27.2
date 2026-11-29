# Modèle de données cible

Ce document décrit les phases backend ; aucune table ni migration n’est déployée en phase 1.

## Agrégats

| Domaine              | Entités et relations                                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Identité             | User, Profile, tables Better Auth de comptes, sessions, vérifications et MFA. Compte réutilisable entre éditions.                                                  |
| Éditions             | Edition (UUID, slug unique, dates, fuseau, lieu, identité, prix nullable en centimes, publication), EditionTranslation, configuration de l’édition mise en avant.  |
| Participation        | EventRegistration unique par utilisateur/édition, avec état d’inscription et check-in indépendants du paiement.                                                    |
| Tournois             | Tournament lié à une édition, traductions, quota nullable, fenêtres d’inscription, composition et date de verrouillage. Unicité du slug par édition.               |
| Équipes              | Team, TeamMembership confirmé, TeamInvitation expirante à usage unique, historique ; capitaine lié à un membre confirmé.                                           |
| Inscriptions tournoi | TournamentEntry, EntryPlayer et instantané de composition ; inscription solo ou équipe. Références d’édition cohérentes et unicité d’un joueur engagé par tournoi. |
| Formulaires          | FormDefinitionVersion immuable après utilisation, FieldDefinition FR/EN, réponse liée à la version utilisée. Types et limites validés côté serveur.                |
| Finances             | Payment, PaymentTransaction, Refund ; devise explicite, entiers en centimes, références externes uniques et idempotence. États indépendants de l’inscription.      |
| Publication          | Content, ContentTranslation, ScheduleItem, Sponsor, Gallery, Media, Result, Announcement ; édition et statut brouillon/publication.                                |
| Autorisations        | RoleDefinition, Permission, RolePermission, RoleAssignment avec scope plateforme/édition/tournoi et identifiants UUID.                                             |
| Traçabilité          | AuditEvent et NotificationOutbox. Métadonnées minimales, accès restreint, pas de mots de passe, jetons ou copies intégrales de profils dans les logs.              |

## Invariants transactionnels

- Une inscription utilisateur à l’événement ne crée pas automatiquement d’inscription tournoi ; un compte n’impose aucune inscription.
- Aucun quota global d’événement. Les quotas facultatifs des tournois sont vérifiés sous verrou transactionnel, avec liste d’attente et promotion cohérentes.
- Les joueurs doivent accepter individuellement les invitations ; une invitation en attente n’est pas une adhésion confirmée.
- Une équipe active possède exactement un capitaine confirmé. Verrouiller l’équipe et changer le capitaine dans une seule transaction ; la dissolution est un état distinct.
- Une entrée tournoi conserve une composition et une version de formulaire. Bloquer les doubles participations incompatibles, y compris lors d’acceptations ou d’inscriptions simultanées.
- Une modification de quota ne supprime pas silencieusement des inscriptions ; refuser la réduction sous le nombre d’entrées acceptées et demander une résolution explicite.
- Les règles nouvelles ne réinterprètent pas silencieusement les réponses existantes ; publier une nouvelle version et demander une mise à jour si nécessaire.

## Multi-éditions et cycle de vie

Brouillon, publié, en cours, terminé, archivé. La duplication produit de nouveaux identifiants et copie seulement configuration, contenus et règlements sélectionnés. Exclure paiements, inscriptions, compositions inscrites, coordonnées historiques, invitations et attributions de permissions.

Séparer archives publiques (résultats autorisés, textes, photos autorisées) et dossiers personnels. Archiver une édition ne prolonge pas automatiquement la conservation des données personnelles. Les durées, anonymisations et exceptions financières restent à faire valider ; ne pas inventer de durée légale.

## Médias

Les fichiers publiés ont un identifiant, une édition, un chemin public sans chemin source interne, des textes alternatifs FR/EN et une référence non personnelle à une autorisation explicite. Les preuves signées restent dans un espace privé distinct. Les dérivés web suppriment EXIF/GPS et ne nécessitent aucun accès au partage source.
