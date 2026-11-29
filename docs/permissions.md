# Autorisations cibles

Spécification pour les phases 2 et suivantes. La phase 1 n’accorde aucun accès administratif réel ; les pages « administration » sont des maquettes publiques sans données réelles.

| Acteur                 | Périmètre                           | Capacités                                                                                                                                |
| ---------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| user                   | Son compte                          | Profil, inscriptions propres, invitations et équipes autorisées par règles métier.                                                       |
| capitaine              | Son équipe                          | Invitations, composition, transfert à un membre confirmé, inscription dans les limites du règlement. Ce n’est pas un rôle administratif. |
| resp-tournament-[slug] | UUID du tournoi + UUID de l’édition | Contenus, règles, formulaires et inscriptions du tournoi ; coordonnées strictement nécessaires, exports autorisés et tracés.             |
| comitee                | Éditions explicitement attribuées   | Gestion de l’édition, tournois, responsables, inscriptions, finances et contenus.                                                        |
| superadmin             | Plateforme                          | Gestion globale et attributions du comité.                                                                                               |

## Évaluation serveur

Refus par défaut. Résoudre la ressource en base puis vérifier action, utilisateur et périmètre. Ne jamais déduire l’autorisation du slug, d’un rôle envoyé par le client, du masquage d’un bouton ou d’une URL. Vérifier aussi les ressources indirectes : membres, exports, fichiers et réponses de formulaire. L’authentification MFA doit être satisfaite avant toute capacité administrative, y compris API et exports.

Les rôles sont additifs. Un compte peut recevoir plusieurs attributions. Créer un groupe responsable lors de la création transactionnelle du tournoi ; le nom lisible n’est pas la clé de sécurité. Le comité peut gérer ces attributions dans ses éditions, jamais se promouvoir superadmin. Journaliser attribution, retrait, auteur, scope et date. Les futurs rôles trésorerie, communication et check-in sont des compositions de permissions, sans changement de logique par nom.

## Initialisation et retrait

Une commande CLI hors HTTP initialisera le premier superadmin à partir d’un compte email vérifié. Aucun utilisateur ni mot de passe par défaut. Exiger un secret éphémère hors dépôt, usage unique, refuser si un superadmin existe déjà, journaliser l’action et imposer l’enrôlement MFA avant accès. Aucun endpoint public de bootstrap.

Les changements de droits prennent effet sur les requêtes suivantes ; éviter les permissions durables mises en cache dans un cookie. Révoquer les sessions selon le niveau de risque. Prévoir la passation sans perte du dernier accès de récupération et sans contourner le MFA.

## Tests de sécurité obligatoires au backend

Créer deux éditions et deux tournois, un responsable limité et un utilisateur standard. Tenter lectures, modifications, exports et fichiers en substituant URL, UUID et corps JSON. Vérifier refus, absence de fuite et audit pertinent. Vérifier aussi comité d’une autre édition, auto-promotion interdite, retrait immédiat et MFA non satisfaite. Tester les permissions directement sur les services et les routes HTTP, pas seulement sur l’interface.
