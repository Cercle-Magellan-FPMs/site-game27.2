# Objectif global GAME — développement autonome

## Mission

Obtenir une plateforme GAME complète, cohérente, sécurisée, administrable, testée et déployée sur Site GAME dev, techniquement prête pour une future promotion en production. Respecter [AGENTS.md](../AGENTS.md) et les [décisions validées](decisions.md). Toutes les fonctionnalités obligatoires réalisables ci-dessous font partie de l'objectif. Le socle phases 1 à 5 doit être préservé et consolidé. Base de référence : 5652ebf (phase 5 annoncée déployée), à vérifier avec le workspace et le serveur avant travaux.

Aucune mise en production ni activation des opérations réelles. Les dépendances externes non disponibles doivent être isolées, documentées et ne pas bloquer les autres lots. Les critères ci-dessous restent applicables même si l'ordre change.

## 1. UI/UX et design system

Audit du site public, compte, administration ; identité rétro gaming Magellan conservée, liberté d'amélioration. Navigation sticky responsive, page active, menus, contexte d'édition, fils d'Ariane pertinents, navigation entre ressources. Feedback intégré (bouton avec loader, coche/texte/couleur après confirmation serveur, statut actualisé, erreurs locales, progression, skeleton, réessai), toasts exceptionnels. Actions persistantes sur formulaires longs, état non sauvegardé, avertissement de sortie, conservation de saisie, conflits de révision, prévention des doubles soumissions, confirmations sensibles. Composants communs, accessibilité et réduction des animations.

Acceptation : principaux parcours FR/EN mobile/desktop testés avec chargement, succès, erreur, réessai et clavier ; aucune réussite affichée avant réponse serveur.

## 2. Identité communautaire

Username GAME court, unique, insensible à la casse, normalisé, protégé contre collisions/usurpation/noms réservés/réattribution abusive ; pseudo affiché non unique, avatar local/Discord, bio facultative, langue et découvrabilité. Préserver les pseudos existants, choix du username à la transition sans blocage inutile ni dérivation depuis l'email. UUID interne immuable ; noms administratifs et coordonnées privés. Avatar par défaut, upload/recadrage carré/optimisation/suppression EXIF/GPS, limites de fichiers, suppression et remplacement par le propriétaire sans droit CMS. Stockage local et traitement sécurisé des images externes (SSRF, types, taille).

Recherche par username exact, username Discord autorisé, recherche partielle par pseudo/username selon découvrabilité ; résultats avatar/pseudo/@username. Pas d'annuaire anonyme par défaut, anti-énumération et anti-spam. Invitations par sélection visuelle et confirmation du destinataire ; conserver ciblage UUID, usage unique, expiration et accord individuel. Identité cohérente dans équipes, invitations, compositions, notifications, administration, résultats autorisés et badges ; historique cohérent lors des changements. Pas de messagerie privée ni réseau social complet.

Acceptation : rejoindre une équipe sans communiquer UUID/email ; changement de username sans perte des relations ; concurrence, confidentialité et permissions vérifiées.

## 3. Administration des utilisateurs et comptes locaux

Liste avec recherche multicritère, filtres combinables (édition/tournoi/rôle/statut/vérification/MFA/type de compte), tri, pagination serveur, avatar et dates d'activité disponibles. Fiche centralisée : profil, comptes associés, rôles, inscriptions, équipes, finances, billets/présence, restauration, sessions/sécurité et historique ; permissions distinctes par rubrique. Faciliter création, modification, désactivation/réactivation, rôles, révocation, réinitialisations mot de passe/MFA et demandes de suppression. MFA, réauthentification, audit et dernier superadmin protégés.

Comptes administratifs réellement sans email : permission explicite (superadmin par défaut), identifiant unique, nom/prénom/pseudo/langue, mot de passe temporaire ou activation sécurisée à usage unique, changement obligatoire du secret initial, récupération administrative auditée et révocation, expiration facultative, email vérifié ou Discord associable ultérieurement, notifications internes sans tentative SMTP. Ne jamais conserver le secret initial en clair. Étudier Better Auth et ses extensions supportées, pas de fausse adresse ni seconde session ; si incompatibilité fondamentale, documenter et poursuivre. Éligibilité événementielle configurable, fermée par défaut jusqu'à validation des usages.

Acceptation : comptes standards et locaux correctement isolés, tests de connexion/récupération/MFA/absence d'élévation, email standard inchangé, aucun contournement des vérifications métier.

## 4. Discord OAuth2 et profils

Fournisseur officiellement supporté par Better Auth : connexion/inscription facultatives, droits ordinaires uniquement pour nouveaux comptes ; liaison explicite authentifiée avec réauthentification récente, Discord ID unique, pas de fusion sur simple email/pseudo, dissociation protégée si dernière méthode de connexion. Préserver UUID et MFA GAME. Scopes identify/email si nécessaires ; guilds.members.read uniquement si fonction serveur réellement utilisée ; pas d'accès messages/amis/autres serveurs. Import ID, username, nom d'affichage, avatar ; email vérifié seulement si confirmé. Sources pseudo/avatar indépendantes (local, Discord, éventuellement surnom/avatar du serveur) ; username GAME distinct. Synchronisation initiale, connexion, manuelle et automatique facultative, cache, rate limits, erreurs/révocation/expiration ; ne pas écraser les valeurs personnalisées. Pas d'appel API à chaque page. Tokens chiffrés au repos, state, PKCE si supporté, redirections contrôlées ; jamais d'exposition.

Panel Intégrations → Discord : configuration/activation, callback réel (à vérifier, attendu /api/auth/callback/discord), nombre de liaisons, synchronisations et erreurs non sensibles. Variables privées et applications distinctes dev/prod. Si credentials absents, tests OAuth simulés, intégration désactivée, instructions de configuration exactes. Nettoyage des données de liaison lors de la dissociation selon politique validée.

Acceptation : création/connexion/liaison/dissociation, collision et MFA testées ; site utilisable si Discord indisponible ; recette réelle séparée, bloquée en l'absence de credentials.

## 5. Médias

Upload directement depuis formulaire tournoi et autres formulaires pertinents : drag-and-drop, progression, aperçu, sélection médiathèque, remplacement et retrait. Logo, illustration, bannière, règlement PDF selon champs. Réutiliser stockage et références ; contrôle type réel, taille, optimisation, alt FR/EN, autorisations, confidentialité et scope. Nouveaux médias privés jusqu'à publication autorisée. Nettoyage des fichiers temporaires sans supprimer de média référencé.

Acceptation : parcours depuis formulaire, confidentialité, refus de fichiers invalides et accès inter-tournoi, persistance vérifiée.

## 6. Badges imprimables

Génération individuelle ou groupée par édition/tournoi/équipe/participant/statut, dédupliquée. Modèles par édition/catégorie (joueur, comité, organisateur, staff, responsable, visiteur), identité visuelle/logo/dates/pseudo, username/avatar/nom/prénom facultatifs, équipe et liste de tournois. Aucune coordonnée ni donnée financière. Dimensions mm, orientation, marges, espacement, A4 par défaut, repères, fond perdu éventuel, aperçus, PDF local individuel/lot, pagination, réimpression, progression. Polices et rendu nets ; avatar de secours. QR facultatif réutilisant billet existant et révocation ; aucune émission automatique ni paiement/check-in par impression. Catégorie visuelle sans droit supplémentaire. Permissions par édition, exports privés non cachés publiquement, audit sans copies inutiles.

Acceptation : dimensions exactes à 100 %, pagination, pseudos longs/internationaux, avatars, QR décodable, doublons et autorisations testés ; recette physique distincte selon porte-badges.

## 7. Restauration — réservation uniquement

Onglet Restauration et Mes commandes. Menu administrable FR/EN par édition : catégories, descriptions, photos, prix indicatifs, options/variantes, allergènes validés, stocks, limites par utilisateur, disponibilité, horaires, publication. Panier, quantités, créneau obligatoire, remarque facultative bornée, confirmation et référence courte unique. Modification/annulation selon règles, suivi des états brouillon, réservée, en préparation, prête, retirée, annulée, non retirée.

Créneaux : jours/heures, durée, capacité commandes/portions, délai minimum, date limite, disponibilité par produit et fermeture exceptionnelle ; sélectionner seulement créneaux réellement disponibles. Transactions PostgreSQL pour stock et capacité, vérification à chaque réservation/modification, libération à l'annulation autorisée, réduction de capacité sans suppression silencieuse. Instantané des produits/options/quantités/prix indicatifs. Rôle catering par édition, permissions configuration/consultation/préparation/retrait/annulation/export, MFA ; pas d'accès aux finances, sessions ou coordonnées inutiles. Vue cuisine tablette/mobile, quantités cumulées par produit/créneau, filtres, commandes en retard, changements groupés cohérents, exports minimisés, historique. Retrait explicite idempotent par référence ; QR de retrait facultatif indépendant du billet. Notifications internes/outbox FR/EN ; emails et Discord soumis à verrous. Menu publiable sans réservation ouverte ; éligibilité configurable sans dépendance financière. Duplication éventuelle de structure du menu uniquement, sans commandes/stocks réservés/créneaux actifs/rôles.

Règle absolue : aucun paiement intégré, état payé, transaction, remboursement, QR EPC, portefeuille, obligation financière ou effet sur le solde/éligibilité GAME. Prix uniquement informatifs ; paiement éventuel hors site. Ne pas inventer menu/prix/allergènes.

Acceptation : parcours complet de réservation à retrait, courses concurrentes dernières portions/places, modification/annulation, transitions, double retrait, isolation et absence totale d'écriture financière testés.

## 8. Carte interactive 3D

Onglet Plan du GAME, rotation/déplacement/zoom, sélection de zone, animation de caméra vers le tournoi, fiche et lien, espaces communs (accueil/restauration/sanitaires), modèle optimisé GLB/glTF et bibliothèque web adaptée (Three.js proposé). Configuration par édition et zones liées aux UUID de ressources ; import, visibilité, libellés FR/EN, mobile, fallback 2D accessible au clavier. Pas de placement individuel ni réservation de places.

Pas de géométrie réelle inventée. Sans plans/dimensions/autorisations, construire moteur/import/configuration/interactions avec modèle fictif explicitement marqué ; documenter les sources requises.

Acceptation : navigation fluide, zoom sur zone, configuration multi-éditions, fallback et modèle démo testés ; fidélité du plan réel à valider sur plans officiels.

## 9. Compétitions internes et externes

Choix par tournoi : interne, externe ou gestion manuelle simple. Interne : génération depuis inscriptions acceptées, joueurs/équipes, seeding configurable, élimination simple, double et groupes avec qualification au minimum, brackets publics, calendrier des matchs, scores/validation, progression automatique, forfaits/disqualifications, corrections auditées, classement et publication. Prévoir autres formats selon règlements ; ne pas inventer de règles officielles. Protéger concurrence, transitions, corrections après propagation, cohérence des résultats et droits par tournoi.

Externe : adaptateurs avec au moins une intégration concrète à API officielle (Challonge ou Toornament selon faisabilité, sans abonnement imposé). Configuration et association de compétition externe, synchronisation participants/matchs/résultats selon capacités, source de vérité explicite par donnée, réconciliation des conflits, liens et affichage, retries/indisponibilité, secrets privés. Pas de double synchronisation incontrôlée. Aucun service payant ni compétition réelle sans autorisation.

Acceptation : simulation complète de l'inscription à la publication, formats minimaux, corrections et concurrence vérifiées, adaptateur concret testé avec réponses simulées ; recette réelle dépend des credentials et conditions fournisseur.

## 10. Discord avancé

Bot dédié, service indépendant Site GAME dev si justifié, mêmes services métier et DB avec accès minimal. GAME source de vérité ; rôles Discord ne confèrent jamais de droits GAME. Config par édition : serveur, correspondances des rôles, salons/catégories, événements, activations séparées, état du bot, erreurs/historique, resynchronisation manuelle, dry-run.

Rôles : compte lié, inscription, éligibilité financière, tournoi, équipe/capitaine, responsable, comité et staff ; ajout/retrait uniquement des rôles gérés explicitement. Respecter hiérarchie, permissions minimales (pas Administrator par défaut), ne pas toucher rôles manuels. Salons de tournoi et privés d'équipe activables, permissions, cycle de vie, archivage/réconciliation ; pas de suppression automatique d'historique.

Commandes slash proposées : /profil, /inscription, /equipe, /tournois, /planning, /matchs, /resultats, /paiement, /billet, /menu, /commande, /map, /sync, /support. Mêmes règles d'autorisation, réponses privées pour données personnelles, liens authentifiés de préférence pour données sensibles/billets. Notifications persistantes : invitations, décisions, attente, rappels, horaires/matchs, résultats, annonces, commande prête ; préférences, déduplication, retries, rate limits, erreurs, fallback interne. Adhésion facultative au serveur uniquement après consentement explicite (guilds.join si nécessaire).

Acceptation : bot testé en environnement isolé, synchronisation idempotente et limitée, commandes autorisées, permissions et outbox ; recette sur serveur de test dédié si accès fournis. Aucun changement de rôle/salon/message officiel non autorisé.

## 11. Looking For Team

Module facultatif activable par édition : annonces volontaires joueurs/équipes, critères/rôle en jeu/tournoi, disponibilité, description, filtres, demande de contact/adhésion, invitation existante, fermeture/expiration, signalement et modération. Pseudos/avatars/usernames, aucune coordonnée privée ; pas de messagerie générale.

Acceptation : publier/rechercher/répondre/modérer/expirer une annonce ; visibilité, spam et isolation testés.

## 12. Consolidation du socle

Recette complète : auth/email/MFA, CMS/publication/duplication, rôles, invitations et capitaines, inscriptions GAME/solo/collectives, formulaires versionnés, quotas transactionnels et FIFO, notifications, paiements manuels/rapprochements/ajustements/gratuités/remboursements enregistrés, billet unique/révocation, check-in explicite, exports/statistiques. Préserver l'entrée incluse dans les tournois payants, tarif inconnu distinct de gratuité, montants en centimes et états indépendants. Aucun nouveau paiement en ligne ni prestataire bancaire actif.

Acceptation : non-régression des suites et parcours représentatifs ; anciennes données, règles et permissions intactes.

## 13. Sécurité, performances, exploitation et préparation à la production

Audit des routes/API/RBAC, dépendances, fuites et risques ; tests de charge et concurrence reproductibles, mesures CPU/RAM/disque et frontend mobile/desktop, optimisation DB/assets/modèles. Supervision app/DB/bot/outbox/intégrations, alertes et procédures d'incident ; utiliser infrastructure existante autant que possible. Sauvegardes chiffrées DB/médias/paramètres, restauration vérifiée, préparation de planification/rétention/supervision/adaptateurs distants sans destination configurée. Procédures rollback, guides d'exploitation/passation, textes et mécanismes de confidentialité/conservation à valider, recette caméra physique Android/iOS, réception Gmail réelle et impression badges. Procédure future de promotion reproductible, secrets requis et checklist de mise en service, sans aucun changement en production.

Acceptation : preuves de restauration, charge, sécurité, supervision et guides ; décisions légales, tarifs/règlements/IBAN, plans, credentials, physique et destination indépendante documentés séparément. Ne pas prétendre avoir activé la sauvegarde hors site.

## 14. Critères globaux et condition d'arrêt

Toutes les fonctionnalités obligatoires réalisables implémentées et testées de bout en bout ; CI/build Docker verts, autorisations et isolation vérifiées, lots stables déployés et contrôlés sur GAME dev, données existantes préservées, restauration isolée réussie, documentation à jour, aucun bug critique/majeur connu ou blocage technique résoluble restant, production et autres services inchangés.

Distinguer code implémenté, tests automatisés, recette réelle, déploiement et autorisation d'usage. Ne jamais déclarer une intégration réelle validée sur la seule base de mocks. Lorsque seules des dépendances externes subsistent, bilan technique conditionnel : preuves, blocages exacts, responsable/action requise et critères restants. Ne pas déclarer la mise en service effective.

## Commande à lancer dans Codex

```text
/goal Finaliser de manière autonome la plateforme GAME selon AGENTS.md et docs/goal.md : implémenter toutes les fonctionnalités obligatoires du backlog, préserver le socle, tester et corriger les régressions, maintenir roadmap/backlog/decisions/progress, pousser directement sur main et déployer chaque lot stable exclusivement sur Site GAME dev après CI verte. Continuer sans s'arrêter entre les phases tant que des tâches réalisables restent. Documenter les dépendances externes et poursuivre les tâches indépendantes ; demander un accord uniquement dans les cas prévus par AGENTS.md. Respecter tous les verrous, ne modifier ni la production ni les autres services ni Discord officiel. Ne clore qu'après preuves des critères d'acceptation, ou avec un bilan technique conditionnel si seuls des blocages externes subsistent.
```
