# Registre des décisions GAME

## Décisions du porteur du projet (validées)

| ID   | Décision                                                                                                                                                                |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-01 | Toutes les fonctionnalités du backlog validé doivent être réalisées ; conserver et consolider phases 1–5.                                                               |
| D-02 | Compétitions internes et intégrations externes, configurables par tournoi.                                                                                              |
| D-03 | Discord complet : OAuth2 facultatif, profils, bot, rôles, salons, slash commands, notifications. Site source de vérité ; pas de droits GAME issus des rôles Discord.    |
| D-04 | Carte 3D interactive uniquement ; aucun placement ou réservation de places individuelles.                                                                               |
| D-05 | Identité rétro gaming et charte Magellan conservées ; liberté d'améliorer les interfaces.                                                                               |
| D-06 | Autonomie technique ; accord uniquement pour secrets, décisions métier importantes et opérations risquées (voir AGENTS.md).                                             |
| D-07 | Déploiement après chaque lot stable et testé exclusivement sur GAME dev ; push direct main, sans PR.                                                                    |
| D-08 | Objectif GAME dev techniquement prêt pour production ; aucune modification ou activation de production.                                                                 |
| D-09 | Préparer système de sauvegarde indépendante sans configurer de destination.                                                                                             |
| D-10 | Restauration = réservation anticipée avec créneau de retrait, sans paiement intégré ni écriture financière.                                                             |
| D-11 | Feedback intégré plutôt que toasts ; navigation sticky et interactions visibles.                                                                                        |
| D-12 | Pseudos, usernames et photos de profil pour les interactions, UUID internes ; possibilité d'utiliser profil Discord.                                                    |
| D-13 | Création administrative de comptes réellement sans email, sans affaiblissement de l'authentification.                                                                   |
| D-14 | Upload direct des médias en édition de tournoi ; badges imprimables.                                                                                                    |
| D-15 | L'achat d'une place de tournoi payant inclut l'entrée GAME ; inscription générale administrative distincte.                                                             |
| D-16 | Création publique des comptes maintenue ouverte, opérations événementielles réelles fermées jusqu'à autorisation.                                                       |
| D-17 | Conserver Astro SSR, Better Auth, PostgreSQL/Drizzle, multi-éditions, FR/EN et infrastructure actuelle. Pas de modification NPM/DNS/pfSense/Kubernetes/autres services. |
| D-18 | Ne pas activer de prestataire bancaire réel ou paiement en ligne dans cet objectif ; préserver le registre financier manuel.                                            |

## Cadrage technique proposé (adopté pour l'objectif, choix précis à confirmer par l'agent)

- T-01 : username GAME distinct du username Discord, sources pseudo/avatar indépendantes ; protection des anciens usernames ; découvrabilité volontaire.
- T-02 : utiliser extensions supportées Better Auth ; documenter un blocage réel des comptes sans email plutôt que créer de fausses adresses ou un système d'auth parallèle.
- T-03 : modèle badge configurable, A4 par défaut, QR facultatif réutilisant le billet ; aucune mutation financière ou présence lors de l'impression.
- T-04 : rôle catering par édition ; référence courte, stocks/capacités transactionnels, vue cuisine, QR de retrait facultatif.
- T-05 : GLB/glTF et bibliothèque 3D adaptée (Three.js envisagé) ; démo explicitement fictive en l'absence de plans réels ; fallback 2D.
- T-06 : formats internes minimaux élimination simple/double et groupes avec qualification ; au moins un adaptateur externe concret (Challonge/Toornament selon faisabilité), mode manuel également possible.
- T-07 : Discord dev/prod distincts ; serveur test dédié ; bot service indépendant si justifié ; permissions minimales et dry-run, rôles/salons explicitement gérés, archivage sans suppression automatique d'historique.
- T-08 : LFT volontaire, modéré, sans annuaire anonyme ni messagerie générale.
- T-09 : déploiement par lots ; migrations compatibles, restauration isolée avant migration, aucune sauvegarde distante annoncée active.
- T-10 : modules opérationnels sous verrous indépendants, simulation isolée et recette réelle distincte.

L'agent peut préciser ou remplacer un choix technique ordinaire avec justification et preuve, sans changer les exigences du porteur. Consigner date, ID, contexte, options, décision et conséquences. Les règles métier, les dépenses et les opérations risquées nécessitent autorisation.

## Décisions métier et validations encore nécessaires

Voir docs/open-questions.md et EXT-01 à EXT-09 de backlog.md : modalités des comptes locaux, tarifs/règlements/IBAN/annulations/mineurs, prix/menu/allergènes/créneaux, dimensions badges, plans autorisés, Discord et fournisseur de compétition, confidentialité/conservation/fiscalité, recette physique, réception Gmail, sauvegarde indépendante. Ne pas inventer ces décisions. Prévoir configuration et valeurs sûres par défaut sous verrous.

## T-11 — 3 décembre 2026 — fondations UX

L’en-tête existant reste le point de navigation unique : position sticky, mesure locale de sa hauteur pour le focus et les ancres, fermeture mobile par Échap et clic extérieur. Le fil d’Ariane utilise les routes localisées et les titres lisibles, sans exposer de référence UUID comme identité humaine.

Le module client partagé form-feedback conserve uniquement un instantané de comparaison en mémoire. Aucun cache de saisie personnelle en localStorage/sessionStorage. Les profils et brouillons CMS signalent les modifications non sauvegardées ; une erreur conserve les valeurs et permet un réessai explicite. La version serveur/révision reste l’autorité pour les conflits ; aucune fusion ou réécriture automatique. Les symboles, textes et annonces accessibles complètent les couleurs ; animation désactivée en préférence de mouvement réduit.

## T-12 — 3 décembre 2026 — identité locale sans migration forcée

Username GAME facultatif pendant la transition, canonique ASCII 3–24 avec normalisation NFKC/casse. Réservations conservées par compte pour empêcher l’usurpation lors d’un changement ; aucune dérivation depuis l’email ou les noms administratifs. Les pseudos restent non uniques. Découvrabilité volontaire, fermée par défaut ; recherche livrée séparément.

Avatar personnel distinct de la médiathèque CMS, fichiers sur le volume existant et référence dans profile. JPEG/PNG/WebP stricts, recadrage serveur carré 256 pixels, aucune conservation de l’original ni de ses métadonnées, aucune URL distante acceptée. La lecture exige un compte vérifié connecté et ne renvoie aucune coordonnée. Ces valeurs locales seront conservées lors de l’ajout ultérieur de sources Discord facultatives.

## T-13 — 3 décembre 2026 — comptes sans email, limite stable confirmée

USER-02 ne sera pas simulé avec le plugin anonymous, des emails de remplacement ou un patch isolé du schéma. Better Auth stable 1.7.29 requiert encore un email dans ses chemins natifs ; source locale, documentation et suivi #9124 vérifiés. Maintenir le socle, documenter la condition de reprise sur support stable nullable et poursuivre les lots indépendants. Aucun assouplissement de l’authentification, de la vérification email ou des exigences de MFA. Sources et fonctionnalités restant à développer dans local-accounts-study.md.

## T-14 — 3 décembre 2026 — permission et contexte d’édition distincts

Un cumul de rôles ne doit jamais transférer une permission d’une édition à une autre. Le panel déduit les éditions accessibles de users.read explicitement attribué et filtre ses données par l’édition choisie ; les autres permissions du compte ne servent pas à élargir cette lecture. Un superadmin conserve ses droits globaux, mais un filtre explicite d’édition est respecté. Régression reproduite puis corrigée dans services et HTTP, sans modifier les attributions existantes ni les UUID. QA-04 précède l’extension du panel USER-01.

## T-15 — 4 décembre 2026 — fiche utilisateur sans élargissement des droits

Réutiliser les permissions métier et services natifs ; une fiche n’est pas une autorisation globale. Relations de périmètre partagées entre annuaire et fiche, aperçu borné par rubrique, contacts/sessions exclusivement à la gestion globale. L’administration ne modifie pas le consentement de découvrabilité du propriétaire. Mot de passe réinitialisé par le lien Better Auth, jamais par un secret affiché. Les états du backlog ont été réconciliés avec les preuves : OAuth et LFT restent TODO malgré leur ancien marquage DEPLOYED sans implémentation ni preuve ; USER-01 est vérifié localement et attend son propre déploiement.

## T-16 - 4 December 2026 - private visual badges

Keep Node SSR and generate PDFs locally with PDFKit/Fontkit, without a remote rendering service or browser in production. Noto fonts/licences are pinned by commit/size/SHA-256 and prepared during build; embedding/subsetting makes the output independent from installed printer fonts. Explicit Unicode bidi runs and whole-run shaping avoid incorrect Arabic word order; rendering and text extraction are both verified. Unsupported glyphs or unreadable overflow block a real export.

Visual categories never grant roles. New templates start disabled; an independent operator gate also remains closed. Reuse an existing live ticket token only under separate permission and existing ticketing gates; no issuance, payment or check-in from printing. Optional legal names need a specific scoped permission. No personalised PDF in public storage; audit counts/resource/scope rather than personal copies. The default 85 x 55 mm is a sample layout, with actual holders/printing still awaiting validation.

## T-17 - 4 December 2026 - explicit private cache policy

Middleware now marks private pages and APIs private, no-store. It previously replaced response-specific private directives with no-store (which already prohibited storage). Keep the stronger explicit policy across the real HTTP response as well as direct route tests. Readiness also checks the additive badge schema before accepting the new application version; migrations remain an explicit operator step, never a web startup action.

## T-18 — 4 décembre 2026 — restauration sans finance

Huit tables dédiées et UUID/FK d'édition, verrou transactionnel commun par édition pour menu/stock/créneaux/réservations. Comptage à partir des lignes et états effectivement retenus, avec libération explicite ; brouillons sans stock réservé. Instantanés et versions publiées, clés d'idempotence et révisions. Aucun appel de mutation financière, de billet ou de présence ; les prix restent descriptifs et l'éligibilité ne lit pas les paiements.

Trois verrous opérateur fermés par défaut, combinés avec configuration publiée par édition. Photos dédiées utilisant le stockage existant sans donner au catering l'accès aux preuves privées du CMS. Duplication optionnelle annoncée comme structure sans photos, avec prix/stocks/validation allergènes/publication à reprendre. Aucune recette réelle ni activation déduite des tests fictifs.
