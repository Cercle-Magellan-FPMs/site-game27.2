# Comptes réellement sans email — étude du 3 décembre 2026

## Résultat

USER-02 est bloqué par le contrat de la version stable de Better Auth, sans bloquer les autres lots. Aucun compte sans email n’est créé, aucune adresse fictive n’est générée et aucune fonctionnalité correspondante n’est présentée comme opérationnelle.

La version installée et la dernière stable du registre npm sont 1.7.29 ; 1.8.0-beta.12 est une préversion. Aucune dépendance n’a été modifiée. La documentation officielle précise que chaque utilisateur doit encore avoir un email et renvoie le support des utilisateurs sans email à l’issue amont #9124.

Sources primaires consultées :

- [OAuth — fournisseurs sans email](https://better-auth.com/docs/concepts/oauth#handling-providers-without-email).
- [Suivi amont #9124](https://github.com/better-auth/better-auth/issues/9124), ouvert, étiqueté changement majeur au moment de l’étude.
- [Plugin username](https://better-auth.com/docs/plugins/username) : connexion par username sur le socle email/mot de passe ; la création native utilise encore signUp.email.
- Code du paquet 1.7.29 installé : `@better-auth/core/dist/db/get-tables.mjs` rend email obligatoire ; `better-auth/dist/plugins/admin/routes.mjs` exige et valide un email pour create-user ; le plugin anonymous génère un email de remplacement. Vérification du registre par `npm view better-auth dist-tags --json`.

## Pourquoi les contournements sont exclus

Le plugin username ne supprime pas le contrat email du compte. Le plugin anonymous et les fallbacks de fournisseurs créent des adresses de remplacement : ils ne satisfont pas la demande de vrais comptes sans email et sont explicitement interdits par les consignes. Forcer email à null dans PostgreSQL ou surcharger uniquement le schéma laisserait les chemins natifs de création, liaison, vérification, récupération, MFA et session avec un contrat incompatible. Aucun fork non maintenu, patch du paquet ou système parallèle de sessions/mots de passe n’est introduit.

## Possibilités conformes en attendant

Les comptes ordinaires utilisent un véritable email vérifié ; leur username communautaire reste facultatif et indépendant du login actuel. Les contrôles MFA, sessions, UUID et permissions restent inchangés. L’administration des utilisateurs, les avatars, les autres modules et Discord pour les comptes disposant d’un email réel peuvent continuer.

Une connexion Discord sans email retourné par le fournisseur doit être refusée explicitement, sans inventer d’adresse. Ce cas fera partie des tests OAuth ; il ne justifie pas une fusion de comptes sur pseudo ou email.

## Condition de reprise

Réexaminer une version stable et maintenue offrant officiellement un User.email nullable à travers création/connexion, liaison/dissociation, MFA, récupération et sessions. Une migration majeure doit être préparée sur une restauration isolée et préserver tous les comptes existants, sans activation prématurée. Si une telle version n’est pas disponible, un changement de bibliothèque ou des contraintes métier nécessiterait une décision du porteur ; aucune modification d’architecture n’est effectuée ici.

À la reprise, implémenter la permission explicite de création (superadmin par défaut), secret initial natif à usage unique et expiration, activation/changement obligatoire, récupération sécurisée, MFA administrative, rattachement ultérieur email/Discord, notifications internes et éligibilité événementielle configurable désactivée par défaut. Ces éléments restent à développer, pas validés par cette étude.
