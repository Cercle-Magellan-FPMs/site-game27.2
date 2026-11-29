# GAME — plateforme multi-éditions

Phase 1 du GAME 27, LAN du Cercle Magellan. Site public FR/EN, Astro SSR Node, design system et maquettes explicitement non fonctionnelles. Aucun compte, inscription, paiement ou collecte de coordonnées n’est activé.

## Démarrer

Node 26 LTS et npm. Les versions applicatives exactes sont enregistrées dans `package.json` et `package-lock.json`.

```sh
npm ci
npm run dev
```

Ouvrir http://localhost:4321/fr/ ou http://localhost:4321/en/. Aucun `.env`, serveur de base de données ou service email n’est requis. Pour les options locales : copier `.env.example` en `.env` sans y placer de secrets de production.

```sh
npm run check
npm test
npm run build
npm start
npx playwright install chromium
npm run test:e2e
```

La suite navigateur démarre automatiquement le serveur compilé. `npm run build` doit donc la précéder. Les rapports sont dans `test-results/` en cas d’échec.

## Docker

```sh
docker compose up web
docker build -t game:local .
docker run --rm -p 127.0.0.1:4321:4321 game:local
```

Le profil optionnel `backend` prépare PostgreSQL : définir un mot de passe local non vide puis `docker compose --profile backend up`. Sans mot de passe, PostgreSQL refuse de démarrer ; le site public n’en dépend pas. Le port PostgreSQL n’est pas publié sur l’hôte.

## Contenus et routes

Les données de départ sont dans `src/content/`, validées avec Zod et exposées via `ContentRepository`. Les pages n’accèdent pas directement aux fichiers d’édition. À cette phase, éditer les contenus nécessite un build ; l’administration dynamique sera ajoutée en phase 3 en conservant ce contrat.

- `/{fr|en}/` : édition mise en avant.
- `/{fr|en}/editions/game-27/` : édition et tournois.
- `/{fr|en}/maquettes/{participant|equipe|inscription|administration}/` : démonstrations sans enregistrement, exclues de l’indexation.
- `/{fr|en}/design-system/` : palette et composants.
- `/health` : vérification technique sans données privées.

Le français est le défaut. Le choix de langue est mémorisé pendant un an ; les routes explicites priment sur le cookie.

## Passation

Lire `docs/architecture.md`, `docs/data-model.md`, `docs/permissions.md`, `docs/roadmap.md`, `docs/deployment.md`, `docs/open-questions.md` et `docs/resources.md`.

La CI vérifie la qualité et l’image Docker ; elle ne déploie rien. Aucun changement au réseau ou au reverse proxy n’est nécessaire à cette livraison. Aucun webhook Dokploy n’est ajouté.
