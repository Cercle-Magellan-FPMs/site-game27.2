# Développement et déploiement

## Application

Node 26 LTS ; HTTP interne sur 4321 ; entrée `dist/server/entry.mjs`. Le conteneur final utilise un utilisateur non privilégié, les dépendances de production et les fichiers compilés. Aucun volume de session, base ou partage réseau n’est nécessaire en phase 1. `/health` répond uniquement sur la disponibilité du processus ; ce n’est pas un contrôle futur de la base.

## Développement

`npm ci && npm run dev`, ou `docker compose up web`. Le port Compose est lié à localhost. Pour préparer PostgreSQL, utiliser le profil `backend` et un mot de passe local non vide dans `.env`. Ne pas exposer le port de la base. La base optionnelle n’est pas utilisée par le site actuel.

## Dokploy — procédure future manuelle

1. Confirmer que le dépôt et la branche ne sont liés à aucun déploiement automatique de production avant le premier push. Ne pas activer de webhook dans cette livraison.
2. Créer d’abord un environnement staging via les mécanismes existants ; construire le Dockerfile et router vers le port interne 4321. Utiliser les paramètres existants du proxy, sans les modifier.
3. Vérifier `/health`, routes FR/EN, images, polices, navigation mobile, statuts HTTP et absence de collecte. Vérifier HTTPS et les en-têtes déjà fournis par l’infrastructure.
4. Compléter les informations légales, autorisations de médias, conditions et coordonnées de l’hébergeur avant toute publication publique.
5. Après validation explicite de la mise en production, promouvoir l’image validée. Conserver le digest précédent et revenir à cette image en cas de régression.

Le dépôt contient uniquement une CI de tests, sans credentials, commande de déploiement ni publication d’image. Un éventuel webhook externe Dokploy ne peut pas être exclu par la lecture du code seul ; le vérifier dans Dokploy avant publication de la branche.

## Phases backend

Secrets par variables d’environnement privées, jamais dans l’image ou Git. Migrations versionnées exécutées par une étape dédiée, sauvegarde préalable et stratégie de compatibilité des versions. Stockage média durable indépendant des conteneurs ; aucune dépendance au partage source.

Prévoir sauvegarde PostgreSQL chiffrée, sauvegarde des médias et preuve de restauration en staging avant activation des inscriptions. Fixer RPO/RTO, durée de rétention, alertes de disponibilité et SMTP, rotation de secrets et procédure de passation. Les logs doivent exclure cookies, jetons et coordonnées inutiles.
