# Inscriptions individuelles

## Compte, inscription GAME et tournoi

Un compte vérifié et actif peut exister sans inscription. Une inscription GAME est unique par compte et édition ; aucun quota global. Le profil est réutilisé et le comité choisit les champs facultatifs devenant obligatoires (pseudo, Discord, téléphone E.164). Une personne peut participer au GAME sans tournoi. Le tarif inconnu reste distinct de la gratuité et aucun paiement n’est collecté.

## Conditions et ouverture

Les paramètres appartiennent aux brouillons/publications du CMS existant. Le serveur vérifie le verrou opérateur `EVENT_REGISTRATIONS_ENABLED`, `REAL_DATA_COLLECTION_ENABLED`, l’activation publiée `registrationEnabled`, la publication de l’édition et les dates `registrationOpen`/`registrationClose`. Les dates doivent être renseignées et cohérentes. L’ouverture ne modifie jamais `PUBLIC_SIGNUP_ENABLED`. À la livraison, inscriptions événementielles et envois événementiels sont fermés ; les comptes de bêta restent ouverts.

`registrationValidation` vaut `manual` par défaut ou `automatic`. `requiredProfileFields` est vide par défaut. Les états sont `pending`, `accepted`, `rejected`, `cancelled`. La soumission crée pending ou accepted selon la configuration ; une nouvelle soumission ne duplique pas la ligne. Un refus ou une annulation peut être suivi d’une nouvelle demande pendant une période ouverte. L’utilisateur peut annuler même après fermeture ; ses participations aux tournois sont retirées dans la transaction. Le comité peut accepter, refuser ou annuler avec justification et audit dans ses éditions. Il ne fabrique aucune acceptation.

## Règlements

L’acceptation est une action personnelle explicite. Une empreinte SHA-256 couvre les règlements et conditions concernés ; la version FR/EN et la date de première acceptation sont conservées dans une ligne immuable. Un changement du texte impose une nouvelle acceptation, qui reste possible pour une inscription existante après fermeture de la période générale si l’édition reste publiée et activée. Ce mécanisme est distinct de la politique de confidentialité et des consentements facultatifs. Le responsable doit qualifier les changements significatifs et informer les participants ; la version actuelle est contrôlée lors des actions de tournoi.

## Administration et confidentialité

`/{lang}/admin/participants/events/` : recherche, statut, pagination, statistiques, détails, historique, acceptations et export de colonnes sélectionnées. Permission `registration.manage`/`registration.export` limitée à l’édition ; MFA effective et réauthentification récente pour les décisions/exports. Un responsable de tournoi seul n’y a pas accès.

Les coordonnées restent privées. Aucun annuaire public. Les données ont pour finalité l’organisation et la preuve des décisions/acceptations. Les durées de conservation, le responsable des traitements, la notice applicable aux mineurs et les modalités de suppression doivent encore être validés ; aucune purge arbitraire n’est activée. Une demande de suppression désactive le compte, retire ses participations et traite ses équipes sans effacer les historiques.

## Recette et mise en service

Utiliser uniquement `game_test` avec identités fictives et transport SMTP simulé : `npm run test:integration`, puis `npm run build && npm run test:e2e` (séquentiellement). Vérifier participation sans tournoi, validation manuelle, champ obligatoire et relecture d’un règlement modifié. Ne pas ouvrir GAME dev pour cette recette automatique.

Avant ouverture réelle : faire valider règlements FR/EN, conditions de participation/mineurs/annulation, dates, tarif ou gratuité explicite, champs nécessaires, confidentialité/conservation, responsabilités et sauvegardes/restauration. Publier les configurations et activer uniquement les éditions/tournois validés ; l’exploitant ouvre ensuite le verrou global. Cette livraison n’effectue aucune de ces activations.
