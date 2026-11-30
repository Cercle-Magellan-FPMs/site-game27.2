# Inscriptions aux tournois

## Contrôles communs

Les services vérifient compte actif/vérifié, édition publiée/activée, tournoi publié, visible et confirmé, activations comité et opérateur, dates et inscription GAME. `eventRegistrationRequirement` peut exiger une inscription GAME acceptée (défaut) ou soumise. Une date CMS seule n’ouvre rien. Counter-Strike conserve sa confirmation actuelle du CMS ; aucune migration ne le confirme.

Le formulaire est fixé à une version publiée précise à la création de l’inscription. Les sept types et contraintes du constructeur phase 3 sont validés côté serveur, par portée individuelle/collective, sans clés inconnues. Chaque révision de réponse est append-only. Le capitaine complète uniquement la partie collective et ses réponses personnelles ; il ne lit ni ne remplit celles des autres joueurs. Le responsable autorisé consulte les réponses pertinentes de ses participants, pas celles des autres tournois.

## États

- `draft` : préparation, aucune place réservée.
- `pending` : soumission éligible attendant une validation manuelle, aucune place réservée.
- `accepted` : inscription acceptée ; seule cette situation consomme une place.
- `waitlisted` : éligible mais quota atteint, avec date FIFO conservée.
- `rejected`, `cancelled`, `disqualified` : inscription inactive, sans place ni engagement actif ; motif/historique conservés.

La soumission vérifie confirmations, règlements actuels, conditions d’éligibilité déclarées, profils requis, inscription GAME, formulaire complet, taille de composition, doubles inscriptions et incompatibilités. L’administration refait ces contrôles lors de l’acceptation. Un refus, une disqualification ou une exception exige motif et MFA récente. Aucune action administrative n’accepte un règlement à la place d’un joueur.

## Composition

Le capitaine sélectionne les titulaires et remplaçants parmi les membres confirmés. Chaque joueur confirme personnellement sa participation, ses conditions, ses réponses privées et son règlement. Un remplaçant est soumis aux mêmes règles d’incompatibilité. L’inscription garde un instantané de l’effectif au moment de la soumission ; quitter ou renommer l’équipe générale ne le réécrit pas.

Avant l’échéance, une modification explicite de composition peut remettre l’inscription en draft ; si elle était acceptée, un avertissement et une reconnaissance explicite de la libération de place sont nécessaires. Les joueurs ajoutés ou dont la position change doivent confirmer à nouveau. Après verrouillage, un responsable autorisé doit motiver une exception ; les nouveaux joueurs restent non confirmés. Un nouveau règlement peut être accepté personnellement après verrouillage en conservant les réponses déjà enregistrées ; ce n’est pas un moyen de changer un identifiant de jeu.

La dépublication, fermeture ou suppression logique du tournoi conserve inscriptions, réponses et historique, tout en interdisant les nouvelles actions de collecte. Retrait/annulation restent possibles. Le CMS affiche le nombre d’inscriptions concernées et refuse les paramètres incompatibles avec les effectifs déjà acceptés.

## Concurrence, quotas et incompatibilités

Le quota facultatif `maxEntries` compte les individus en solo, les équipes en collectif ; null signifie illimité. Aucune limite globale de GAME. Toutes les mutations prennent un verrou transactionnel PostgreSQL par UUID d’édition ; publication et modification CMS utilisent le même verrou. Deux connexions concurrentes ne peuvent attribuer la dernière place, promouvoir deux fois ou réduire le quota sous le nombre accepté.

La liste d’attente éligible est ordonnée par `waitlistedAt`, puis UUID. Une nouvelle soumission ne saute pas la file. Une place libérée entraîne une recherche FIFO des candidats encore éligibles ; les candidats temporairement inéligibles sont conservés et ignorés, sans bloquer les suivants. En mode automatique la promotion est transactionnelle ; en mode manuel une décision du responsable reste nécessaire et respecte l’ordre des candidats éligibles. Sans liste d’attente, le serveur refuse proprement une soumission complète.

`incompatibleTournamentIds` contient des UUID de la même édition. Une incompatibilité déclarée d’un côté est appliquée dans les deux sens. Le même joueur ne peut confirmer plusieurs engagements actifs dans un même tournoi, même comme remplaçant ; les règles sont revérifiées à la confirmation, soumission et acceptation. Aucun chevauchement d’horaire ne crée automatiquement une incompatibilité.

## Évolution des formulaires

Une nouvelle version publiée ne réinterprète pas les réponses existantes. Le responsable peut demander explicitement une mise à jour d’une inscription avec motif : nouvelle version attachée, confirmations réinitialisées, passage en préparation et libération éventuelle de place, notification. Les anciennes réponses/version restent consultables. Les contraintes append-only empêchent leur modification rétroactive.

## Administration

`/{lang}/admin/participants/entries/` : filtres, recherche, pagination, effectifs, statuts, règlements, réponses et historique, décisions, exceptions, nouvelles versions, rappels et messages FR/EN. Les coordonnées d’un joueur sélectionné mais n’ayant jamais confirmé ne sont pas exposées au responsable ; les informations nécessaires d’un participant ayant confirmé sont accessibles dans le bon périmètre. Retrait des permissions effectif dès la requête suivante.

Exports : sélection de colonnes fixes nécessaires (identité, coordonnées, équipe, position, statut, tournoi), uniquement dans le périmètre, audit sans copie des données, cellules neutralisées contre les formules. Les réponses détaillées restent consultables dans la fiche autorisée ; les colonnes de formulaire arbitraires ne sont pas exportées dans cette version. Pas de listes publiques de participants.
