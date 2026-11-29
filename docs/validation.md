# Validation de phase 1

Vérifications locales du 29 novembre 2026 :

- `npm run check` : aucun diagnostic TypeScript/Astro.
- `npm test` : modèle de contenu, multi-éditions, brouillons, frontières temporelles, traductions et autorisation des photos.
- `npm run build` : génération SSR Node réussie sans base, SMTP ou secrets.
- Playwright Chromium : parcours FR/EN sur desktop 1440 px et mobile 390 px, 24 pages par langue et format, statuts HTTP, absence de débordement horizontal et analyses axe WCAG A/AA.
- Parcours de changement de langue et persistance, menu mobile, navigation, 404, maquettes sans formulaires ni saisie, boutons désactivés et en-tête noindex.
- Inspection visuelle en navigateur de l’accueil desktop/mobile et de l’administration anglaise.
- Affiche WebP : environ 72 Ko ; logo SVG : environ 20 Ko. Polices servies localement avec licences incluses.
- Dépendances initiales : audit npm sans vulnérabilité signalée lors de l’installation.

Un défaut de scripts bloqués par CSP a été détecté pendant les premiers tests et corrigé par des modules JavaScript locaux externes, sans autoriser les scripts inline.

La première exécution CI Linux a révélé une attente du serveur de test sur une adresse différente de celle interrogée. La configuration impose désormais HOST=127.0.0.1 et PORT=4321 pour rendre le démarrage reproductible.

## Limites

Docker n’est pas installé sur le poste : la construction et le smoke test du conteneur sont délégués à la CI. Le succès du build Node ne prouve pas à lui seul celui de Docker. Les tests axe ne constituent pas une certification exhaustive d’accessibilité ; la lecture avec technologies d’assistance, le zoom natif et les autres navigateurs devront compléter la recette de staging.

Aucun test de charge, d’authentification ou de droits d’un backend réel n’est revendiqué pour cette phase. Les scénarios d’isolation serveur obligatoires des futures phases sont dans `permissions.md` et `roadmap.md`. Aucun test ni déploiement n’a été exécuté sur la production.
