# Autorisations — phase 2

Les attributions sont dynamiques, additives et vérifiées côté serveur. Les noms sont lisibles ; ils ne constituent jamais la décision de sécurité. Les UUID d’édition et de tournoi sont résolus avant contrôle.

| Rôle                   | Périmètre                   | Capacités actuelles                                                                                                                        |
| ---------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| user                   | Compte propre               | Profil, sécurité, sessions et demande de suppression ; aucun accès administratif.                                                          |
| superadmin             | Plateforme                  | Panel global, utilisateurs, attributions de comité/superadmin et tournoi, audit.                                                           |
| comitee                | Édition attribuée           | Recherche minimale d’utilisateurs et attribution/retrait des responsables des seuls tournois de cette édition ; audit limité au périmètre. |
| resp-tournament-[slug] | Tournoi UUID + édition UUID | Consultation administrative de son tournoi ; gestion de contenu prévue en phase 3. Aucun droit de gestion de permissions.                  |

Un capitaine d’équipe reste une future permission métier, pas un rôle administratif.

## Garanties

- MFA réellement vérifiée pour la session obligatoire avant toute autorisation administrative ; configuration TOTP seule insuffisante.
- Réauthentification de moins de 10 minutes pour les modifications sensibles.
- Permissions relues en DB à chaque requête ; retrait effectif immédiatement, même avec une session existante.
- Seul le superadmin peut attribuer/retirer le comité et les rôles plateforme. Un comité ne peut pas se promouvoir ou promouvoir un autre comité.
- Un responsable ne peut ni changer ses droits ni substituer l’UUID d’un autre tournoi/édition dans une URL ou requête JSON.
- La recherche comité retourne uniquement UUID, nom, prénom et pseudo, avec trois caractères minimum ; aucune liste de coordonnées globale. Les recherches sont envoyées dans un corps POST, pas dans l’URL.
- La désactivation, la révocation administrative, la réinitialisation MFA et les mutations de permissions sont transactionnelles et auditées. Aucun secret dans l’audit.
- Le dernier superadmin actif est protégé contre retrait/désactivation ; les opérations administratives sur son propre compte sont limitées.

## Création future des tournois

`ensureTournamentRole` prépare un rôle dynamique lié à l’UUID du tournoi et ses permissions minimales. L’administration complète de création des tournois reste en phase 3 ; elle devra créer tournoi et groupe associé dans une transaction commune.

## Tests

Les tests d’intégration PostgreSQL vérifient les services et les routes HTTP : absence de MFA, substitution d’UUID, même slug dans une autre édition, auto-promotion, retrait immédiat, rôle responsable mal borné, désactivation et codes de récupération rejoués. Voir aussi `authentication.md` pour le bootstrap CLI et la passation.

## Emails Gmail

`mail.manage` est accordé au rôle `comitee` uniquement dans ses attributions d’édition et au `superadmin` au niveau plateforme. Les responsables de tournoi n’obtiennent pas cette permission. GET/POST du SMTP résolvent l’UUID d’édition et recontrôlent ces attributions ; les mutations imposent également MFA vérifiée et réauthentification récente. Un retrait prend effet dès la requête suivante. La configuration d’une autre édition ne change pas le transport de l’édition actuellement mise en avant. Les actions `mail.configured` et `mail.tested` portent l’UUID d’édition et l’auteur, jamais le secret ou l’adresse Google.
