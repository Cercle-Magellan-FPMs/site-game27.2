# Livraison phase 3 — 30 novembre 2026

Périmètre : uniquement GAME dev, avec conservation des comptes, sessions, profils, MFA, attributions, Gmail, domaine et paramètres de bêta ouverte. Aucun déploiement de production ni modification de proxy/DNS ou des autres projets.

## Fonctionnalités

- ContentRepository PostgreSQL, import initial transactionnel et idempotent des contenus vérifiés. UUID/legacyIds conservés, aucun retour silencieux aux fichiers après suppression CMS.
- Éditions : création, modification, prévisualisation privée, publication, archivage, mise en avant et duplication sélective. Permission explicite edition-creator, nouveaux UUID, points à réviser, groupes de responsables vides ; aucun ancien rôle, résultat ou secret copié.
- Tournois : création atomique avec ensureTournamentRole, plusieurs responsables, contenus FR/EN, confirmation/visibilité, règlements, récompenses, paramètres préparatoires d’inscription et frais distincts soumis au comité. Counter-Strike reste non confirmé.
- Formulaires : sept types, portée, contraintes, options et textes FR/EN, prévisualisation, versions publiées immuables. Aucun dépôt de réponses ni inscription réelle.
- CMS : pages et informations pratiques, activités, FAQ/règlements, programme associé aux tournois, sponsors/niveaux configurables, annonces et résultats. Brouillons séparés, traductions manquantes explicites, conflits de révision, recherche/filtres/pagination et restauration des suppressions logiques.
- Médiathèque : images optimisées, miniatures, PDF aplatis, noms générés, suppression EXIF/GPS, alt FR/EN, autorisations et preuves privées, références empêchant les suppressions accidentelles. Stockage persistant indépendant du conteneur et interface adaptable à S3.
- Vitrine dynamique : publication sans rebuild, liens stables et anciens slugs conservés, archives et programme responsive, SEO/sitemap dynamiques, staging non indexable. Les nouvelles éditions sans affiche/logo n’utilisent pas implicitement ceux de GAME 27.
- RBAC/MFA et audit étendus ; gestion utilisateurs/permissions/emails de phase 2 conservée. Le choix de l’édition mise en avant ne change plus implicitement le transport Gmail des comptes.

## Données et architecture

22 tables au total. Deux migrations additives : cms_resource, cms_route, cms_import, site_settings, form_version, media_asset et media_reference ; contraintes composées, index, FK et trigger d’immutabilité. Les comptes runtime/migration restent séparés et non-superutilisateurs. Aucun lancement automatique de migration au démarrage web.

Astro SSR/Node, Drizzle, Better Auth et design system conservés. Blocs structurés échappés, Zod serveur, transactions, révisions optimistes. Sharp explicite pour les médias, Poppler dans le Docker runtime non privilégié. Aucun nouveau serveur DB, SMTP ou Mailpit.

## Validation

Typage sans diagnostic, 12 tests unitaires, 27 tests d’intégration PostgreSQL réel et 22 scénarios Playwright FR/EN desktop/mobile. Contrôles de publication sans rebuild, confidentialité des brouillons/médias, seed sans écrasement, duplication, limites de périmètre/UUID, MFA, origine HTTP, formulaires immuables, fichiers invalides et PDF actifs. Les suites d’authentification/Gmail utilisent un transport simulé et des identités fictives.

Sauvegarde/restauration chiffrée PostgreSQL et médias testée en environnement isolé. La sauvegarde privée de GAME dev précédant la migration a également été restaurée localement sans application ni envoi SMTP ; empreintes des huit tables sensibles identiques, puis suppression de cette seule copie de recette.

La CI inclut le build Docker et son smoke test. L’exploitation doit compléter la recette distante décrite dans deployment.md : health/ready, HTTPS, routes, logs, ressources, persistance après remplacement du conteneur et comparaison des services. Le commit effectivement déployé et les mesures sont fournis dans le rapport de livraison du chat, sans secret dans Git.

## Limites et suite

Aucun sponsor, règlement, horaire, récompense ou photo historique manquant n’est inventé. Aucune photo du partage historique n’est importée sans autorisation. Les vérifications automatiques de champs sensibles et de fichiers complètent l’examen humain ; elles ne remplacent pas une politique éditoriale ou une solution antivirus dédiée selon l’usage futur.

La destination distante, la planification et la supervision des sauvegardes restent à définir. Le volume seul n’est pas une sauvegarde. Les textes de confidentialité, durées de conservation, règles mineurs et modalités restent à valider ; les drapeaux de collecte existants ne sont pas modifiés.

Recette comité : suivre docs/cms.md, vérifier ses rôles avec MFA, créer une édition brouillon, publier un texte dans les deux langues, dupliquer et réviser, affecter deux responsables, tester un formulaire et un média privé/public. Confirmer la réception Gmail en recette métier. Ensuite seulement préparer la phase 4 (inscriptions et équipes). Paiements, check-in, QR, brackets, placement et Discord restent hors périmètre.
