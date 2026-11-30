# Accueil et check-in

`/{lang}/admin/operations/checkin/` est une interface responsive privée, réservée aux permissions checkin.read/manage de l’édition avec MFA effective. `CHECK_IN_ENABLED` et checkInEnabled doivent être activés séparément ; ils restent faux à la livraison. Une personne peut être autorisée à l’accueil sans obtenir les permissions de trésorerie, Gmail ou comptes.

## Scan et contrôle

Le scanner utilise ZXing dans le navigateur, avec getUserMedia sous HTTPS et décodage local compatible avec les navigateurs Android/iOS ; pas de dépendance à BarcodeDetector, aucun envoi de frames ou service externe. La caméra démarre sur action, peut être arrêtée et est libérée à la sortie. Alternative : référence saisie ou recherche minimale par nom/pseudo dans l’édition. Les tokens sont envoyés dans le corps POST de vérification, jamais dans une URL de navigation.

Le résultat montre identité minimale, pseudo, édition/référence, éligibilité et présence précédente, sans email, téléphone, formulaire privé ni transactions. Codes : entrée autorisée, déjà arrivé, paiement dû, inscription non acceptée, règlement/profil incomplet, billet révoqué/inconnu, mauvaise édition, compte indisponible, exception financière ou activation fermée. Un paiement dû impose un passage en trésorerie ; l’opérateur d’accueil ne peut enregistrer un paiement avec son seul rôle.

## Présence explicite et corrections

Vérifier un QR ne crée rien. L’opérateur clique explicitement pour enregistrer une arrivée autorisée. Transaction PostgreSQL avec verrou d’édition, clé idempotente et relecture de la dernière présence : deux appareils simultanés ne créent qu’une arrivée. Les requêtes constatant une présence déjà enregistrée gardent aussi leur clé dans l’audit, afin qu’un retry tardif après correction/sortie ne produise pas une nouvelle arrivée. L’historique append-only retient compte/édition, billet, date, opérateur et méthode, sans token.

Un second scan signifie déjà arrivé, jamais une sortie. Les sorties et retours nécessitent allowReturns. Une correction undo est motivée, auditée et exige réauthentification récente ; elle n’efface pas l’événement original. Une sortie autorisée exige également une action explicite. Les états courants se calculent depuis l’historique ordonné.

## Statistiques et exports

`/{lang}/admin/operations/statistics/` distingue personnes uniques, inscriptions tournois et équipes, états acceptés, complétude financière, billets, arrivées/absents et évolution des premières arrivées. Les responsables de tournoi sont limités à leurs UUID et reçoivent des indicateurs simples. Les exports d’accueil portent des colonnes minimales choisies, protégées contre les formules et auditées. Aucune donnée financière détaillée dans ces exports.

## Secours manuel

Avant l’événement, le comité autorisé prépare un export minimal chiffré ou une liste imprimée contrôlée pour l’édition. En panne réseau/serveur : suspendre le scan, vérifier l’identité/référence sur cette liste, noter heure/opérateur et anomalie sur un registre à accès restreint ; rediriger tout paiement douteux vers la trésorerie. Ne pas prendre des photos de billets ou copier des coordonnées bancaires. À la reprise, un opérateur réauthentifié rapproche les arrivées par recherche/référence et consigne les corrections motivées ; pas de synchronisation hors ligne automatique ni de contournement des droits. Fixer la destruction sécurisée de cette liste dans la politique de conservation.

## Recette

Tests automatisés : génération puis décodage réel d’un QR local par ZXing, refus caméra simulé, vérification sans présence, référence manuelle, enregistrement explicite, concurrence entre deux connexions, réutilisation/révocation, mauvaises éditions, paiements et corrections, FR/EN/mobile/desktop. Ils ne remplacent pas la recette physique caméra : tester Safari iOS et Chrome Android sous HTTPS, permission refusée, caméra arrière, éclairage, impression et écran, QR réémis et absence de réseau. La validation physique doit être réalisée avant ouverture ; ne pas la présenter comme exécutée automatiquement.
