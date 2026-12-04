# Autorisations — phases 2 et 3

Les attributions sont dynamiques, additives et vérifiées côté serveur. Les noms sont lisibles ; ils ne constituent jamais la décision de sécurité. Les UUID d’édition et de tournoi sont résolus avant contrôle.

| Rôle                   | Périmètre                   | Capacités actuelles                                                                                                                        |
| ---------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| user                   | Compte propre               | Profil, sécurité, sessions et demande de suppression ; aucun accès administratif.                                                          |
| superadmin             | Plateforme                  | Panel global, utilisateurs, attributions de comité/superadmin et tournoi, audit.                                                           |
| comitee                | Édition attribuée           | Recherche minimale d’utilisateurs et attribution/retrait des responsables des seuls tournois de cette édition ; audit limité au périmètre. |
| resp-tournament-[slug] | Tournoi UUID + édition UUID | Contenu, paramètres, programme, médias et formulaires de son tournoi. Aucun droit de gestion de permissions.                               |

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

## Création des tournois

`ensureTournamentRole` crée le rôle dynamique lié à l’UUID du tournoi dans la même transaction que sa création. Les nouveaux groupes n’ont aucun membre ; le comité attribue ensuite plusieurs responsables depuis Permissions.

## Tests

Les tests d’intégration PostgreSQL vérifient les services et les routes HTTP : absence de MFA, substitution d’UUID, même slug dans une autre édition, auto-promotion, retrait immédiat, rôle responsable mal borné, désactivation et codes de récupération rejoués. Voir aussi `authentication.md` pour le bootstrap CLI et la passation.

## Emails Gmail

`mail.manage` est accordé au rôle `comitee` uniquement dans ses attributions d’édition et au `superadmin` au niveau plateforme. Les responsables de tournoi n’obtiennent pas cette permission. GET/POST du SMTP résolvent l’UUID d’édition et recontrôlent ces attributions ; les mutations imposent également MFA vérifiée et réauthentification récente. Un retrait prend effet dès la requête suivante. La configuration d’une autre édition ne change pas le transport de comptes actif. Le changement explicite utilise mail.manage et site.manage sur l’édition choisie. Les actions `mail.configured` et `mail.tested` portent l’UUID d’édition et l’auteur, jamais le secret ou l’adresse Google.

## Permissions CMS

`edition.manage`, `edition.finance` et `site.manage` sont accordées au comité dans ses éditions ; `tournament.manage`, `content.manage`, `content.publish`, `media.manage`, `media.publish`, `form.manage` couvrent les ressources permises par son attribution. Un responsable ne reçoit que ces dernières permissions dans son tournoi. Aucun accès au prix général, aux autres tournois, à la création de tournois ou aux attributions de rôles.

Créer ou dupliquer une édition exige explicitement `edition.create` au niveau plateforme. Le rôle spécialisé **edition-creator** porte uniquement cette permission et ne donne accès à aucune ancienne édition. Seul le superadmin l’attribue, à un membre du comité. Le créateur reçoit une nouvelle attribution comité pour la seule édition créée ; les attributions de l’édition source ne sont jamais copiées.

Toute écriture exige MFA effective et réauthentification récente. La publication exige content.publish ; l’approbation des médias exige media.publish et une référence de droits. Un changement de frais de tournoi annule son approbation, réaccordée uniquement par le comité. Contrôles serveur identiques pour les accès directs API et les prévisualisations ; les médias privés n’acceptent pas une simple connaissance de leur UUID.

Créations, duplication, publications, archivage, prix, réglages, versions de formulaires, médias et permissions sont audités sans copie intégrale du contenu ou des coordonnées.

## Phase 4 — participants

Permissions `registration.manage`/`registration.export` à l’édition et `entry.manage`/`entry.export`/`participant.communicate` au tournoi (héritage comité de l’édition, superadmin global). Le seed complète les rôles existants et ensureTournamentRole prépare les nouveaux ; aucune ancienne attribution dupliquée. La MFA effectivement utilisée et la réauthentification récente restent nécessaires pour décisions sensibles, exceptions, messages et exports. Aucun cache de permission : retrait immédiat.

Capitaine : permission métier d’une équipe seulement ; sélection de membres confirmés, réponses collectives, soumission et annulation. Un joueur confirme uniquement sa participation, ses réponses et ses règlements. Une invitation ne s’accepte que par sa cible vérifiée. Un responsable ne consulte aucune coordonnée d’un joueur n’ayant jamais confirmé dans son tournoi et n’accède pas aux réponses d’un autre tournoi. Les contrôles UUID/édition/tournoi se font dans les services et routes HTTP, pas seulement dans la navigation.

## Phase 5 — spécialisation opérationnelle

Permissions finance.read/configure/manage/adjust/refund/export, ticket.manage, checkin.read/manage/export et operations.read. Superadmin global, comité limité à ses éditions. Treasurer : opérations financières et exports autorisés, sans configuration bancaire/Gmail/comptes. Check-in : identité minimale, validité/présence et exports minimaux, sans transactions, réponses de formulaire ou contacts privés. Le comité attribue/retire treasurer et check-in seulement dans ses éditions ; la gestion users.read du panel général reste requise pour accéder à la recherche de comptes.

Le responsable de tournoi obtient operations.read dans son tournoi, avec indicateurs et exports de présence via entry.export, sans montants. Le capitaine ne reçoit qu’un booléen financier par joueur sélectionné. Le joueur lit seulement ses commandes/billets. MFA effective requise pour toute permission administrative ; réauthentification récente pour mutations sensibles, ajustements, banque, remboursements et exports. Les corrections génériques nécessitent finance.configure pour ne pas contourner les limites du trésorier. Voir finance.md et check-in.md.

## Identité communautaire

Un compte vérifié peut modifier uniquement son profil et son avatar personnel ; aucun droit CMS requis. Le serveur fixe toujours userId depuis la session pour les modifications. Les autres comptes vérifiés peuvent lire uniquement l’image d’un profil actif depuis la route avatar ; aucun email, téléphone, nom administratif ou historique de username n’y figure. Les noms réservés empêchent l’imitation des identités officielles sans jamais devenir une source d’autorisation. Le changement de username conserve toutes les relations UUID et les attributions existantes.

## Cumul des rôles dans le panel

Un droit sans rapport dans une autre édition ne doit jamais élargir users.read. Le sélecteur d’éditions du panel se base sur cette permission explicite, puis les données de tournois, attributions et audit sont filtrées par l’édition choisie. Les contrôles serveur refusent l’édition substituée dans les requêtes. Le cumul de plusieurs rôles reste possible sans union implicite de leurs droits de lecture ; la liste du sélecteur et le périmètre des résultats sont deux notions distinctes. Test de régression QA-04, preuves dans progress.md.

## Fiche utilisateur et annuaire

users.read autorise la liste minimale dans son périmètre, jamais les coordonnées globales. users.manage plateforme ouvre profil privé, sécurité et actions réauthentifiées. Les rubriques exigent respectivement roles.manage (édition), registration.manage, entry.manage, finance.read, checkin.read et audit.read. Le contexte explicite restreint même un compte global. Une recherche de futur responsable externe ne donne qu’une fiche d’affectation minimale. Voir [users.md](users.md) pour les limites et la recette.

## Badges

See [badges.md](badges.md). badge.read, badge.manage, badge.export, badge.names and badge.qr are separate scoped permissions. Committee/superadmin receive them in their own scopes; check-in and tournament organisers only read/export, without names or QR by default. Configuration is edition-only, never granted by a visual category. Effective MFA and recent authentication remain required for changes and real exports; no implicit ticket issuance or attendance.

## Restauration

Rôle catering par édition ; food.read/configure/publish/prepare/collect/cancel/export. Comité et superadmin dans leurs périmètres respectifs. Attribution/retrait par roles.manage sur l'édition ; aucun accès finances, sessions, contacts ou preuves CMS privées. MFA effective et réauthentification récente aux mutations et exports, vérification à chaque requête. Les propriétaires consultent/modifient leurs réservations via des services distincts sans droit administratif. La fiche utilisateur exige séparément users.read et food.read ; la simple réservation ne confère jamais de permission. Voir catering.md.
