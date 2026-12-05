# Mises à jour à la connexion — Android 0.4.6 (code 19)

La 0.4.6 reprend l'accueil hors Wi-Fi de la 0.4.5. Lorsqu'un Wi-Fi avec Internet devient disponible, le cadre recherche immédiatement le manifeste publié et installe une version plus récente sur les appareils gérés, y compris en journée. Cela fonctionne aussi au démarrage sur un Wi-Fi déjà disponible, même après un contrôle réussi le même jour. Le contrôle de minuit reste en place.

## Fonctionnement

- Le signal est la disponibilité d'un transport Wi-Fi validé par Android, et non le succès d'une synchronisation des photos. Les téléchargements des photos et la vérification de mise à jour utilisent des tâches séparées.
- Les notifications répétées d'un même réseau ne relancent pas le contrôle. La disparition puis le retour d'Internet permettent une nouvelle tentative.
- Une reconnexion pendant un contrôle en cours n'est pas perdue : la demande attend, fusionnée avec les autres demandes de reconnexion. Une session d'installation déjà engagée bloque toute nouvelle installation concurrente.
- La version installée doit être strictement inférieure à celle publiée. L'origine, le chemin, la taille, l'empreinte SHA-256, la signature Mosa, le nom de package, le mode release et la compatibilité Android sont vérifiés comme auparavant, y compris juste avant de remettre le paquet à Android.
- Une installation silencieuse qui échoue ne sera pas retentée automatiquement à chaque fluctuation réseau : une tentative par version et par journée, avec nouvelle possibilité le lendemain ou pour une version ultérieure. Une demande explicite de maintenance conserve son comportement existant.
- Sans Internet ou lorsque le cadre est à jour, le diaporama reste disponible. Aucun écran de confirmation d'installation ne s'ouvre automatiquement si un firmware exige malgré tout une intervention.

## Validation

23 tests JVM réussis : horaires et nuit, connexion en journée après contrôle du jour, démarrage connecté, événements répétés, réseaux qui se chevauchent, coupure/reconnexion, attente pendant un contrôle, absence de boucle après échec et refus des versions identiques ou antérieures.

Compilation release et lint terminés. Le lint existant signale toujours une compatibilité de métadonnées Kotlin d'une dépendance Firebase ; la compilation Java et DEX fonctionne. APK signé vérifié, puis copie volontairement altérée rejetée par `apksigner` (échec du contrôle d'intégrité v2).

Le contrôle GitHub a été corrigé en fournissant le manifeste fictif manquant aux tests émulateurs. La 0.4.5 n'a pas été publiée sur Firebase : la 0.4.6 est préparée directement depuis la version Hosting existante, avec conservation de ses fichiers et des anciens APK.

Les tests des événements réseau sont automatisés en JVM. Ils ne constituent pas l'observation d'une mise à niveau silencieuse de jour sur le matériel. Le propriétaire a volontairement retiré le Wi-Fi du cadre de validation ; il reste désactivé pendant l'installation USB.

Pour les cadres restés en 0.4.4, cette première version arrive par le mécanisme existant (minuit ou recherche manuelle). Les reconnexions déclencheront automatiquement les versions suivantes une fois la 0.4.6 installée. Publier le manifeste ne prouve pas que chaque cadre a déjà installé la version.
