# Architecture

## État livré

Monolithe modulaire Astro SSR, adaptateur Node standalone, TypeScript strict, Tailwind via Vite et validation Zod. La partie publique est rendue côté serveur ; les seuls scripts client gèrent navigation mobile, préférence linguistique et compte à rebours. React n’est pas nécessaire pour les interactions présentes.

Le choix SSR permet de remplacer les contenus embarqués par des lectures PostgreSQL à l’exécution. En phase 1 uniquement, les contenus sont compilés avec l’application : il ne s’agit pas encore d’un CMS sans redéploiement.

## Frontières

- `src/pages` : routes, statut HTTP et composition des pages.
- `src/layouts`, `src/components`, `src/styles` : design system et présentation.
- `src/content` : contenus initiaux, schémas et ressources publiables.
- `src/lib/content-repository.ts` : contrat public de consultation, filtrage des brouillons et isolation par édition.
- `src/lib/i18n.ts` : interface, langues et chemins.

Les futurs modules serveur `auth`, `authorization`, `db`, `services` et `notifications` devront rester distincts. Les handlers HTTP appelleront des services validant les entrées et les permissions ; ils ne devront pas contenir les règles métier. Ne pas créer d’API d’authentification ou d’écriture factice en phase 1.

## Contrat de contenu

`ContentRepository` expose édition mise en avant, édition par slug, archives, liste des tournois et tournoi par édition/slug. Les identifiants restent stables lors d’un changement de slug. Le futur adaptateur Drizzle remplira le même contrat avec des données publiées. Une fixture de seconde édition servira aux tests d’isolation, sans créer une fausse archive publique.

Le modèle sera enrichi pour programme, pages et médias administrables. Les contenus initiaux ont des traductions FR/EN complètes. `translatedContent` représente explicitement une traduction manquante : texte français, langue réelle et indicateur `missing`. Toute future vue utilisant ce remplacement devra afficher un libellé traduit « Traduction indisponible — contenu français » et `lang="fr"` sur le texte ; ne jamais masquer l’absence de traduction.

## Sécurité et absence de collecte

Les maquettes ne comportent aucun champ de saisie ni formulaire et leurs actions sont désactivées. Aucun stockage de profil, service d’authentification, outil analytique ou intégration de paiement n’est présent. Un cookie de préférence linguistique est le seul cookie applicatif explicitement créé ; aucune session Astro n’est utilisée.

Les valeurs éditoriales sont rendues comme texte échappé. Aucun HTML administrable arbitraire n’est accepté. CSP limite les ressources à l’origine, interdit frames et soumissions de formulaires ; les scripts Astro sont des ressources locales. En phase backend, adapter `form-action` et les règles nécessaires sans supprimer globalement la CSP. Les en-têtes HTTPS/HSTS restent du ressort du reverse proxy existant.

## Phases suivantes

PostgreSQL + Drizzle (migrations versionnées), Better Auth autonome et SMTP sont les choix retenus. Aucun code cryptographique maison. Zod et libphonenumber-js assureront la validation et la normalisation E.164 ; Belgique par défaut. Better Auth assurera vérification email, sessions, révocation, changement email et récupération de mot de passe. Ajouter TOTP et codes de secours, avec MFA vérifiée à chaque accès administratif.

Les services futurs géreront transactions PostgreSQL, idempotence, verrouillage des ressources à capacité limitée, outbox d’emails et journal d’audit. Un moteur de paiement n’est pas choisi ; un port fournisseur isolera références, tentatives et remboursements.

Avant la collecte : politique de conservation validée, demandes d’export/suppression, minimisation, contrôles d’accès serveur, CSRF/origin, rate limiting partagé, validation des téléversements et restauration testée.
