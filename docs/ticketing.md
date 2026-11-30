# Billetterie individuelle

Un seul billet par compte et édition, indépendamment du nombre de tournois. Unicité SQL participant/édition, référence lisible, UUID et génération. La source d’accès peut être entrée générale, tournoi payant incluant l’entrée, gratuité ou modalité sur place autorisée. Aucune duplication de billet par tournoi.

## Conditions

Émission : opérateur `TICKETING_ENABLED`, configuration ticketsEnabled et conditions d’accès validées, compte actif/vérifié, inscription GAME acceptée, profil requis complet, règlements actuels acceptés et tarification connue. L’exception financière doit être résolue. En mode paid, le solde est nul ; en mode on_site, un billet peut être émis avant encaissement mais affiche **paiement sur place restant dû**. Le check-in reste bloqué jusqu’à l’enregistrement du paiement effectif, même si ce billet existe. Les paiements sur place ne deviennent jamais artificiellement confirmés.

La validité d’accès est revérifiée lors de chaque contrôle et arrivée, pas seulement à l’émission. Une annulation GAME ou désactivation invalide le billet tout en conservant le registre et l’historique. Un nouveau règlement non accepté bloque l’accès. Les drapeaux d’inscriptions, paiement, billet et accueil sont indépendants ; tous les drapeaux opérationnels restent faux à la livraison.

## Jeton et révocation

Le QR encode seulement 32 octets aléatoires en base64url, sans nom, email, donnée bancaire ou identifiant de session. La recherche utilise SHA-256 ; la copie nécessaire à l’affichage personnel est chiffrée via Better Auth sous une clé dérivée avec séparation de domaine de la clé d’authentification existante. Ne pas changer les clés pendant migration ou restauration. Ce jeton ne donne aucun accès à un compte, donnée privée ou API administrative.

Le propriétaire consulte son billet et télécharge le QR PNG ; la page est imprimable/enregistrable en PDF avec le navigateur. Un responsable ticket.manage peut révoquer/réémettre avec motif, MFA récente et audit. La réémission conserve le billet individuel, augmente sa génération et remplace le jeton ; l’ancien jeton devient immédiatement inconnu. Le simple rafraîchissement ne réémet pas un billet révoqué.

Le QR partagé peut être photographié : le contrôle d’identité minimal reste une procédure d’accueil. Une vérification GET ou l’ouverture d’une page ne produit jamais de présence. Le check-in nécessite une action POST authentifiée explicite. Ne pas publier les billets dans des journaux, captures publiques ou Git.
