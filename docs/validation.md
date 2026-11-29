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

## Phase 2 — validation locale

Le 29 novembre 2026, PostgreSQL 18 réel et données exclusivement fictives :

- Typage Astro/TypeScript : 59 fichiers, aucun diagnostic.
- 8 tests unitaires ; 16 tests d’intégration services et HTTP : authentification, email et liens expirables à usage unique, profil E.164, sessions, invitations fermées, MFA et anciennes sessions sans preuve, récupération, bootstrap, CSRF, limitation des tentatives, permissions et isolation UUID entre éditions/tournois.
- Sauvegarde chiffrée age puis restauration réelle dans une base temporaire distincte : six comptages de tables identiques.
- Build SSR réussi ; 14 scénarios Playwright FR/EN, desktop/mobile, parcours complets avec SMTP de test et PostgreSQL, QR TOTP, administration, régressions vitrine et analyses axe WCAG A/AA.
- Le contrôle axe a permis de corriger l’accès clavier aux tableaux administratifs défilants sur mobile.
- Aucun compte réel ni administrateur de staging créé par ces tests locaux. Les comptes administratifs des tests sont limités à la base isolée `game_test`.

La CI exécute aussi une construction Docker et un smoke test du processus sans secrets ni migrations automatiques. Les vérifications du déploiement réel sont effectuées séparément, uniquement sur GAME dev. Aucune sauvegarde distante ou planification n’est active : le stockage et les modalités seront choisis ultérieurement.

## SMTP configurable depuis le panel

17 tests d’intégration couvrent désormais aussi la configuration Gmail par comité, son refus sans MFA ou hors édition, les DTO sans secrets, le chiffrement natif, l’audit minimal, le retrait immédiat de permissions, l’échec de connexion sans écrasement et le destinataire de test fixé au compte Google. Les connexions Google sont simulées dans ces tests, aucune configuration Gmail réelle n’est inventée. Playwright contrôle également la page SMTP FR/EN, son champ secret vide et son accessibilité.

## Vérification automatique — 30 novembre 2026

Typage : 62 fichiers, aucun diagnostic ; 8 tests unitaires, 17 tests d’intégration PostgreSQL et 18 scénarios Playwright réussis. Les parcours FR/EN desktop/mobile vérifient le lien sans clic supplémentaire, sur ouverture initiale et navigation vers le fragment dans un onglet existant. Le rejeu est refusé et son erreur traduite ; le jeton est retiré de l’URL avant le POST. Les protections serveur d’expiration, d’usage unique et d’origine restent identiques.

Avant la correction, le contrôle de GAME dev donne /health=200 et /ready=200, avec Gmail configuré depuis le panel. Aucun email réel supplémentaire n’a été envoyé pour ces tests automatisés, qui utilisent leur SMTP local isolé.
