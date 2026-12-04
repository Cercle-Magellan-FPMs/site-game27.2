# Modèle de données de la plateforme

Les tables du socle et leurs extensions sont typées avec Drizzle ; migrations versionnées dans `db/migrations`. Le lot identité porte le schéma à 44 tables après application des migrations 0014/0015. Voir progress.md pour la version déployée.

| Table             | Usage                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| app_user          | Identité Better Auth, prénom, nom, langue, email vérifié, désactivation, demande de suppression et activation MFA. |
| profile           | Pseudos et téléphone E.164 facultatifs, pays BE par défaut ; relation 1:1 au compte.                               |
| auth_account      | Credentials natifs Better Auth ; mots de passe dérivés uniquement par la bibliothèque.                             |
| auth_session      | Sessions, expiration, preuve de MFA et fraîcheur de réauthentification ; cascade à la suppression du compte.       |
| auth_verification | Vérifications natives, liens email consommables et secrets CLI hachés/expirables.                                  |
| auth_two_factor   | Secrets et codes de secours chiffrés, enrôlement, budget d’échecs et verrouillage natifs.                          |
| auth_rate_limit   | Compteurs atomiques partagés entre processus.                                                                      |
| edition           | UUID stable, legacyId unique, slug, dates, lieu et statut vérifiés.                                                |
| tournament        | UUID stable, UUID d’édition, legacyId unique, slug par édition, confirmation et quota annoncé facultatif.          |
| role_definition   | Définition dynamique, type de périmètre, caractère administratif et tournoi éventuel.                              |
| permission        | Actions disponibles.                                                                                               |
| role_permission   | Liaison N:N des rôles aux actions.                                                                                 |
| role_assignment   | Liaison utilisateur/rôle/périmètre, édition/tournoi ; unique par attribution.                                      |
| audit_event       | Auteur, cible, action, ressource, périmètre et date ; aucune copie de profil ou secret.                            |

## Intégrité

Les comptes ont un email unique et une langue FR/EN. Le téléphone est nullable et contraint au format E.164. Les dates d’édition sont ordonnées et les quotas positifs lorsqu’ils sont présents.

Une attribution plateforme n’a aucune édition ni tournoi ; une attribution édition a une édition seule ; une attribution tournoi comporte les deux UUID cohérents. Les clés étrangères composées imposent la cohérence entre tournoi/édition, rôle/type de scope et rôle/tournoi. Les rôles responsables sont liés à un tournoi précis, même si un futur tournoi reprend le même slug.

Les événements d’audit conservent des identifiants minimaux après traitement d’un compte ; aucun email, IP, password, token ou secret MFA n’est enregistré dans ces événements. La durée de conservation reste à valider.

## Seed et transition

`db:seed` initialise GAME 27 et les tournois LoL, Smash et Counter-Strike à partir des contenus existants. Counter-Strike reste non confirmé. Aucun prix ou règlement manquant n’est inventé. Les UUID sont explicitement mappés aux legacyIds dans `resource-ids.ts`.

Aucun compte, administrateur, paiement, équipe, inscription, bracket ou check-in n’est créé par le seed. Les définitions de formulaires sont administrables en phase 3, sans table de réponses.

`mail_configuration` : une ligne par édition (FK UUID), adresse Google et nom d’expéditeur, mot de passe d’application chiffré, auteur et date de dernière modification. Suppression d’une édition : cascade ; suppression de l’auteur : référence mise à null. Le journal de configuration ne copie aucune adresse ni credential. Migration additive `0002_secret_cardiac.sql`, compatible avec l’application précédente.

## Ajouts CMS — migrations 0003 et 0004

| Table           | Usage                                                                                                                                                     |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| cms_resource    | UUID, édition/tournoi, type, clé stable, brouillon et instantané publié JSONB validés Zod, état, ordre, révisions, points à réviser, suppression logique. |
| cms_route       | Slugs actuels et alias conservés, unicité par type/périmètre.                                                                                             |
| site_settings   | Singleton : édition mise en avant et édition Gmail distinctes.                                                                                            |
| form_version    | Définitions typées, version unique par tournoi, brouillon ou version publiée immuable.                                                                    |
| media_asset     | Clé de stockage générée, type réel, dimensions/taille, alt FR/EN, catégorie, périmètre, publication/autorisation et preuve privée.                        |
| media_reference | Références des brouillons et instantanés publiés ; empêche la suppression d’un fichier utilisé.                                                           |
| cms_import      | Marqueur d’import initial : ne jamais supprimer pour réimporter un site administré.                                                                       |

Contraintes composées édition/tournoi, FK sur preuves et références, index de recherche/périmètre et unicité des ressources. Un trigger interdit UPDATE/DELETE des versions de formulaires publiées. Les migrations sont additives : aucun compte, session, MFA, rôle existant ou configuration Gmail n’est réinitialisé. `db:seed` complète les définitions de permissions sans remplacer les attributions existantes.

Les prix sont des entiers en centimes ; null signifie inconnu, zéro signifie gratuit. Aucun quota global. Les quotas et fenêtres de tournois sont préparatoires et n’activent aucune inscription. Les résultats restent des contenus éditoriaux, sans brackets.

## Phase 4 — onze tables supplémentaires

33 tables applicatives après 0005–0008. EventRegistration unique(user,édition) ; Team avec capitaine unique et noms normalisés ; TeamMembership confirmé avec départ historisé ; TeamInvitation ciblée par compte ou empreinte HMAC d’email ; TournamentEntry individuel XOR équipe, état et version de formulaire ; EntryPlayer avec position, engagement actif, confirmation, première confirmation et empreinte du règlement ; FormResponse append-only par portée et version ; RegulationAcceptance append-only avec empreinte/instantané ; RegistrationHistory append-only ; Notification et NotificationOutbox transactionnelles.

Les FK composées lient édition/tournoi/équipe/inscription/version. Les triggers différés imposent un capitaine confirmé actif et la cohérence des joueurs. Seuls les engagements confirmés actifs participent aux tests d’incompatibilité ; seules les inscriptions acceptées consomment une place. Les montants restent dans le CMS en centimes ; aucune table financière ajoutée. Les références média de logos restent privées et durables. Les identités, secrets et données Gmail existants ne sont pas recréés. Les booléens LFT sont inactifs, sans annuaire livré.

## Phase 5 — dix tables financières/opérationnelles

43 tables après 0009–0013. PaymentConfiguration par édition, FinancialOrder unique(compte,édition) et référence stable, OrderItem figé par source, TournamentPriceSnapshot unique par inscription acceptée, PaymentTransaction avec idempotence/référence de reçu et compensation, PaymentAllocation multi-commandes même édition/devise, FinancialAdjustment signé append-only, Refund avec cycle d’approbation/exécution, Ticket unique(compte,édition) avec token haché/chiffré et génération, CheckInEvent append-only.

Montants integer en centimes, sommes calculées en entier sûr ; jamais de float monétaire. FK composées pour édition/commande/tournoi/inscription, unicités et contrôles différés sur allocations/remboursements. Les transactions validées ne sont pas modifiables ; les corrections sont compensatoires. Un litige/revue financière est séparé du statut dérivé. Aucun credential bancaire, carte ou IBAN de participant. Les prix et secrets/configurations bancaires ne sont pas recopiés par duplication d’édition.

## Identité communautaire (migrations 0014–0015)

44 tables au total après ce lot (les 43 du socle et username_claim). profile ajoute username canonique unique nullable, bio facultative bornée, discoverable false par défaut et avatar_key nullable. username_claim réserve les noms par propriétaire UUID et conserve les réservations sans référence au compte supprimé. Aucun pseudo existant ni relation métier n’est remplacé. Voir community-identity.md pour les transactions et limites de confidentialité. État de déploiement et preuves dans progress.md.

## Badge templates

`badge_template` stores a UUID, edition UUID, name, disabled-by-default activation, optimistic revision, validated JSON configuration, timestamps and optional logo FK. JSON logo ID must equal the FK; referenced media cannot be deleted. No new participant, financial, ticket or attendance data is stored. Migrations 0016 and 0017 are additive; render/export uses existing identities and associations.

## Restauration (migration 0018 en recette)

Huit tables dédiées : food_configuration, food_category, food_product, food_media, food_slot, food_reservation, food_reservation_line, food_reservation_event. Identifiants UUID et FK composées édition/ressource ; unicités d'idempotence, référence courte globale, révisions et index cuisine/propriétaire/stock. food_media marque le périmètre d'un upload pour ne pas donner au catering accès à toute la médiathèque privée. La contrainte unique additive media_asset(edition_id,id) précède les nouvelles FK dans la migration.

Brouillon/publication distincts pour le catalogue, versions et instantanés des lignes. Stocks et capacités recalculés depuis les réservations qui les consomment ; pas de compteur client ni de stock fictif illimité. Les commandes et événements n'ont aucune référence à une commande financière, un paiement ou un billet. Montants indicatifs en centimes nullable. Les UUID existants du socle restent inchangés.
