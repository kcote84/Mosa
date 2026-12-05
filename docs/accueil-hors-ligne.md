# Accueil des cadres sans Wi-Fi — essai 0.4.5

Version Android 0.4.5, code 18. Le nouveau cadre USB désigné par son propriétaire reçoit d'abord la version signée pour validation. Le code et l'APK sont publiés séparément : un push GitHub ne publie pas l'APK sur Firebase.

Au démarrage sans Wi-Fi, le cadre présente le menu Mosa même si des photos sont déjà enregistrées. Le choix « Français / English » change immédiatement la signature, la consigne et l'unique QR vidéo. Le QR est produit localement et reste disponible sans réseau :

- Français : « Nos moments, chez vous. » — https://youtu.be/tC78mqCiFAQ
- English : « Our moments, in your home. » — https://youtu.be/YosTNFRKhJs

Le bouton bleu affiche seulement « Connexion Wi-Fi » en français ou « Connect to Wi-Fi » en anglais et ouvre les réglages Android avec le retour Mosa existant. La consigne de bas de page est « Connectez votre cadre au Wi-Fi pour continuer. » ou « Connect your frame to Wi-Fi to continue. » Tous ces éléments basculent immédiatement avec la langue choisie ; seuls les deux choix de langue sont toujours présents.

« Voir mes photos hors ligne » / « View my offline photos » laisse défiler les photos enregistrées. Les tentatives de synchronisation ne réouvrent pas le menu. Un bouton Wi-Fi dans la langue choisie reste visible sur le diaporama hors ligne. La connexion ferme automatiquement l'accueil ; une nouvelle perte de Wi-Fi propose de nouveau l'aide. Un nouveau démarrage hors ligne repropose le menu. Le mode nuit continue de masquer l'ensemble ; un toucher réveille temporairement l'écran comme auparavant.

La présence du Wi-Fi est détectée indépendamment de la validation Internet. Un réseau avec portail captif compte comme connecté, même si les téléchargements doivent encore attendre un accès Internet.

## Validation locale

- APK release signé avec le certificat Mosa existant ; pas de version debug installée.
- 15 tests unitaires réussis, dont démarrage hors ligne, choix persistant des photos lors de tentatives répétées, reconnexion puis déconnexion, nuit et horaires des mises à jour.
- Compilation release et lint terminés ; avertissement de compatibilité des métadonnées Kotlin de Firebase avec le moteur lint existant, sans échec de compilation. La validation réelle sur Android 8.1 reste nécessaire.
- Après autorisation de publication : préparer l'APK avec `release:frame`, conserver les anciens APK et le contenu de la PWA en ligne, puis remplacer uniquement le manifeste de mise à jour et ajouter le nouvel APK sur Hosting. Cette publication laisse les cadres vérifier normalement à minuit ou à la demande ; elle n'envoie pas d'ordre de redémarrage.

## Vérification matérielle de l'accueil

- Release installée sur le cadre Rockchip Android 8.1/API 27, écran 1280 × 800 ; APK récupéré du cadre identique à celui compilé (SHA-256 `77fd9252b1271cf7b8de332ef781e2b2aef90fecd647a1f6f9057e5056b2edd6`).
- Mode géré et application d'accueil Mosa confirmés, sans réinitialisation. Frameo reste installé mais désactivé. Le script de préparation l'arrête désormais avant de le désactiver.
- Bascule français/anglais effectuée sans réseau : libellé du bouton dans une seule langue, signature, consigne entièrement visible et vidéo correspondante. Chaque capture réelle contient un seul QR, décodé vers l'URL attendue avec ZXing.
- Réglages Wi-Fi ouverts par le bouton ; service de retour et fenêtre superposée actifs avec l'autorisation prévue.
- Alarme Android `MIDNIGHT_UPDATE` présente, réglée à minuit selon `America/Toronto` (l'affichage de `dumpsys` utilise le fuseau système).

## Première connexion et état final du cadre

- Connexion Wi-Fi testée par le propriétaire. L'enrôlement est confirmé et la préparation à usage unique a été consommée.
- Les 45 photos attribuées ont été reçues : manifeste local 45, fichiers JPEG locaux 45, aucun fichier manquant. Les accès chiffrés sont relus depuis le stockage par le diagnostic USB.
- Recherche du canal public effectuée avec succès, mode géré actif. Le propriétaire a ensuite retiré le Wi-Fi ; la lecture USB finale confirme les 45 photos et l'association persistante avec le Wi-Fi déconnecté.
- Le cadre a ensuite été débranché. Le démarrage à froid après installation et une installation nocturne effective n'ont pas été observés pendant cet essai. L'application HOME, le récepteur de démarrage et l'alarme ont été vérifiés, ce qui reste distinct d'un essai nocturne complet.

Le contrôle GitHub utilise un manifeste fictif uniquement dans `web/dist` pendant les tests émulateurs. Les APK de production ne sont pas versionnés ; leur absence dans un checkout propre ne doit pas faire retourner la page HTML à la place du manifeste de test.
