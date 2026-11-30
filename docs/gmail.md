# SMTP Gmail depuis le panel

Après connexion et vérification de la MFA, ouvrir `/{fr|en}/admin/mail/`. Les membres `comitee` peuvent gérer uniquement les UUID d’éditions qui leur sont attribués ; le superadministrateur peut gérer toutes les éditions. Les emails de comptes utilisent l’édition Gmail explicitement active dans site_settings. La configuration initiale est conservée ; changer l’édition mise en avant ne la modifie pas. Le bouton « Utiliser pour les emails de comptes » permet une activation explicite après contrôle du transport.

1. Confirmer récemment le mot de passe dans les paramètres de sécurité.
2. Choisir l’édition et renseigner l’adresse du compte Google et le nom d’expéditeur.
3. Activer la validation Google en deux étapes puis générer un mot de passe d’application dédié au GAME : https://support.google.com/accounts/answer/185833?hl=fr. Certains comptes d’organisation ou sous Protection Avancée ne proposent pas cette option ; le panel ne contourne pas ces restrictions.
4. Renseigner le mot de passe d’application de 16 caractères. Le mot de passe normal du compte Google n’est pas demandé.
5. « Tester la connexion et enregistrer » vérifie la connexion avant d’activer la configuration. Une erreur ne remplace pas les derniers paramètres valides.
6. Envoyer un email de test, limité à l’adresse Google configurée. Confirmer la réception puis vérifier `/ready` et un parcours de vérification de compte.

Le serveur utilise smtp.gmail.com:465 avec TLS direct, conformément à https://developers.google.com/workspace/gmail/imap/imap-smtp. L’adresse d’expédition correspond au compte connecté. Les limites de Google s’appliquent ; aucun envoi massif n’est prévu. Un OAuth Gmail pourra être ajouté si la politique Google de l’organisation interdit les mots de passe d’application.

Le secret est chiffré en base avec Better Auth et une clé dédiée dans l’environnement privé ; il ne peut jamais être relu dans le panel. Pour le remplacer, en renseigner un nouveau. Aucune donnée Gmail réelle n’est créée par les tests automatisés : le SMTP distant y est simulé et les contrôles DB/HTTP utilisent une vraie base PostgreSQL. L’envoi Google réel doit être validé après saisie des identifiants par le comité.

Sans configuration, le site indique que l’envoi attend le comité. Les comptes publics reçoivent seulement le rôle `user` et restent soumis à la vérification email. Mailpit n’est plus nécessaire au déploiement.
