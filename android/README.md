# DrYAE pour Android

Version Android de DrYAE (navigateur + téléchargements). Elle est **au tout début** et se construit **pas à pas**.

DrYAE pour PC est une application Electron ; Electron ne tourne pas sur Android, donc cette version
est une application Android native (Kotlin), avec une interface pensée pour le téléphone.

## État (étape 1)

- **Navigateur** : WebView, barre d'adresse (recherche ou adresse), précédent / suivant, accueil,
  tirer pour actualiser, ouverture des liens depuis d'autres apps.
- **Téléchargements** : les liens de fichiers sont téléchargés (pour l'instant via le gestionnaire
  de téléchargement d'Android), avec un écran « Téléchargements ».

## À venir (étapes suivantes)

- Moteur de téléchargement maison (plusieurs morceaux à la fois, reprise, limite de vitesse).
- Détection et téléchargement des **vidéos** (yt-dlp).
- **Torrents** (libtorrent).
- **Traducteur** de pages et de scans.
- Onglets, favoris, vie privée, thèmes.

## Construire l'APK

L'APK se construit tout seul dans **GitHub Actions** (workflow « Build Android »). À chaque envoi qui
touche `android/`, l'APK de test est produit et disponible dans les « Artifacts » de l'exécution.

Pour construire à la main (avec le SDK Android installé) :

```
cd android
./gradlew assembleDebug
```

L'APK se trouve alors dans `app/build/outputs/apk/debug/app-debug.apk`.

## Détails techniques

- Langage : Kotlin · minSdk 24 (Android 7) · targetSdk 35 · Gradle 8.14.3 · AGP 8.7.3
- Interface : vues XML + Material 3 (légères, accessibles au tactile)
