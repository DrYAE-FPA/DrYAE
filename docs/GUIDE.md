# Guide d'utilisation de DrYAE

*[English version](GUIDE.en.md)*

## 1. Installer
1. Téléchargez **DrYAE-Setup-x.y.z.exe** dans la page [Releases](https://github.com/DrYAE-FPA/dryae/releases/latest).
2. Lancez-le et choisissez votre langue dans la liste (anglais par défaut).
3. Acceptez la licence et suivez les étapes. L'installateur crée un raccourci sur le Bureau et dans le menu Démarrer.

Windows peut afficher « Windows a protégé votre ordinateur », parce que l'application n'est pas signée par un éditeur payant. Cliquez sur **Informations complémentaires → Exécuter quand même**.

**Version portable :** décompressez le zip et lancez `DrYAE.exe`. Il n'y a rien à installer, mais les mises à jour en un clic ne sont pas disponibles.

## 2. Le gestionnaire de téléchargements
Le gestionnaire s'utilise comme un dossier de Windows :
- **à gauche**, les filtres : Tous, En cours, Terminés, En pause, Planifiés, Échecs, ainsi que les types (Torrents, Vidéos en ligne…) et les catégories (Vidéos, Musique, Documents…) ;
- **en haut**, le bouton **Ajouter**, **Tout reprendre**, **Tout mettre en pause** et la recherche (Ctrl+F ou F3) ;
- **la barre de commandes** : Nouveau, Copier, Copier le chemin, Renommer, Supprimer, Ouvrir, Pause, Reprendre, Propriétés, **Trier**, **Affichage**, ⋯ (plus de commandes) et **Détails** (volet des détails) ;
- **au centre**, la liste, et **en bas** la barre d'état (nombre d'éléments, sélection et taille).

### Affichages
**Affichage** propose : Grandes icônes, Icônes moyennes, Petites icônes, Liste, Détails et Contenu. Vous pouvez aussi utiliser **Ctrl+molette** ou **Ctrl+Maj+2…8**. En affichage Détails, cliquez sur un en-tête de colonne pour trier, et faites glisser son bord pour changer sa largeur.

### Souris
- **Clic** : sélectionne. **Ctrl+clic** et **Maj+clic** : sélection multiple.
- **Double-clic** : ouvre le fichier terminé (ou les propriétés d'un téléchargement en cours).
- **Glisser dans le vide** : sélection au rectangle.
- **Clic droit** sur un élément : ouvrir, dossier, pause, renommer, copier, retirer… ; **clic droit dans le vide** : affichage, tri, coller un lien, tout sélectionner, actualiser.
- **Glisser un fichier terminé** vers un dossier, le Bureau ou une autre application pour le copier.

### Supprimer
- **Suppr** ou **Maj+Suppr** ouvre une petite fenêtre « Retirer de la liste ». La case **Supprimer aussi le fichier de l'ordinateur** envoie le fichier dans la **Corbeille de Windows** (vous pouvez encore le récupérer). Elle est cochée d'office avec Maj+Suppr ; sinon, DrYAE se souvient de votre dernier choix.
- Sans la case, seul l'élément quitte la liste : un bouton **Annuler** apparaît quelques secondes ; **Ctrl+Z** fait la même chose.

### Ajouter un téléchargement
- **Ajouter → Lien :** collez une ou plusieurs adresses (une par ligne). Vous pouvez choisir le dossier, le nom, le nombre de connexions et une limite de vitesse.
- **Glisser-déposer :** déposez des liens ou des fichiers `.torrent` sur la fenêtre.
- **Presse-papiers :** quand vous copiez un lien, DrYAE propose de le télécharger. Vous pouvez désactiver cela dans Paramètres.
- **Lot :** une adresse contenant `[1-50]` est remplacée par 1, 2, 3… jusqu'à 50.

### Doublons
Si un fichier est déjà dans la liste ou déjà téléchargé (même lien ou même titre), DrYAE le dit toujours, que vous l'ajoutiez depuis le gestionnaire ou depuis le navigateur : **Ouvrir le fichier**, **Télécharger quand même**, **Remplacer** ou **Annuler**. Si le fichier a été effacé de l'ordinateur, DrYAE propose **Télécharger à nouveau**. Cochez « Toujours faire ce choix » pour ne plus être interrogé. Avec plusieurs liens, une seule question regroupe tous les doublons.

### Quand un téléchargement échoue
DrYAE explique le problème en clair (dans votre langue) et propose un bouton pour le réparer : **Choisir un autre dossier** (disque plein, dossier interdit ou clé USB retirée), **Libérer de la place**, **Retrouver le lien sur la page** (lien expiré), **Autoriser DrYAE dans le pare-feu** (torrents), **Réessayer**. Si internet est coupé ou si le site a un souci passager, DrYAE **reprend tout seul** quand la connexion revient (l'attente entre deux essais grandit peu à peu). Avant un gros téléchargement, DrYAE vérifie qu'il reste assez de place sur le disque.

### Analyser un programme téléchargé
Pour un fichier .exe, .msi, .zip, .rar… : clic droit → **Analyser avec l'antivirus de Windows** (ou le bouton dans les Détails). DrYAE affiche le résultat de Microsoft Defender.

### Vider la liste
La **corbeille** en haut retire les téléchargements terminés de la liste (les fichiers restent sur le disque). Une confirmation s'affiche ; cochez « Ne plus prévenir » pour la supprimer (réactivable dans Paramètres → Général).

### Si un lien a expiré
Faites un clic droit → **Rafraîchir le lien** et collez un nouveau lien vers le même fichier. Le téléchargement reprend là où il s'était arrêté.

## 3. Vidéos (MP4 / MP3)
1. Ouvrez le **navigateur DrYAE** avec le bouton à gauche ou Ctrl+B, puis allez sur la page de la vidéo.
2. Cliquez sur l'**icône de téléchargement** en haut à droite. Le petit chiffre indique le nombre de vidéos trouvées.
3. Le panneau **Choisir un format** affiche :
   - **Vidéo · MP4**, avec la qualité (1080p, 720p…) et la taille de chaque fichier ;
   - **Audio MP3**, en 320, 192 ou 128 kb/s, ou M4A sans réencodage ;
   - les fichiers détectés pendant la lecture.
4. Cliquez sur **Télécharger**. Le téléchargement continue en arrière-plan, et vous pouvez continuer à naviguer.

La fenêtre **Choisir un format** s'ouvre en **petite fenêtre flottante** qui ne verrouille pas la page : vous pouvez continuer à lire ou à naviguer pendant l'analyse, et la déplacer en la prenant par sa barre de titre.

**Plus d'options** permet de changer le nom, le dossier ou la vitesse, d'ajouter en pause ou de planifier.

Si aucune vidéo n'est trouvée, lancez la lecture puis réessayez. Si une vidéo YouTube ne se télécharge plus, allez dans **Paramètres → Téléchargements → Mettre à jour yt-dlp**.

Les vidéos protégées par DRM (Netflix, Disney+…) ne peuvent pas être téléchargées.

- **Mode turbo (1.7.1)** : bouton ⚡ Turbo sous la vitesse. OneDrive en pause et Windows Update arrêté (avec votre accord) pendant les téléchargements ; tout revient tout seul. **Dossiers** : Paramètres → Général → « Dossier de chaque catégorie » ; case « Utiliser ce dossier pour les prochains téléchargements » sous « Enregistrer dans ».

## 4. Torrents
- **Ajouter → Torrent**, ou cliquez sur un lien `magnet:` / `.torrent` dans le navigateur DrYAE (le choix des fichiers s'ouvre sur la page, sans la quitter), ou déposez un fichier `.torrent`.
- Le moteur torrent (aria2) est natif et très léger : il ne tourne que pendant les téléchargements de torrents.
- DrYAE lit la liste des fichiers. Cochez ceux que vous voulez. Pour un lien magnet, un compteur indique la recherche des pairs (« Recherche de pairs… 12 s ») avec un bouton **Annuler**. Si personne n'est trouvé après 30 secondes, DrYAE explique comment autoriser son moteur de torrents (aria2c) dans le pare-feu de Windows.
- **Fenêtre d'ajout (1.7.1)** : à gauche, **Enregistrer dans** (dossier Torrents par défaut ; dépliez la liste pour choisir le dossier d'une catégorie, ou **Parcourir**), les options (démarrer ou non, en haut de la file d'attente, premiers et derniers morceaux d'abord…) et les informations du torrent ; à droite, les fichiers en arbre, avec un filtre. **Ne plus afficher** ajoute les torrents suivants tout de suite ; pour revoir la fenêtre : Paramètres → Torrents.
- Si vous ajoutez un torrent déjà présent, DrYAE le signale et propose d'**ajouter ses trackers** au téléchargement existant (souvent plus rapide).
- **Téléchargement séquentiel** : permet de regarder une vidéo pendant qu'elle se télécharge : cochez « Séquentiel » (détails du torrent → Fichiers), puis clic droit sur le torrent → **Lire pendant le téléchargement**.
- Le **partage** (seeding) après la fin et le ratio se règlent dans Paramètres → Torrents. Dans les **détails d'un torrent**, vous pouvez aussi demander d'**arrêter le partage après un temps choisi** (en minutes), en plus de l'arrêt au ratio.
- **Plus rapide (1.7.1)** : DrYAE ouvre tout seul le port des torrents sur votre box (UPnP ou NAT-PMP). Le voyant **Paramètres → Torrents → Connexion entrante** dit si la porte est ouverte ; sinon, il explique quoi faire (activer UPnP sur la box, bouton « Autoriser dans le pare-feu Windows », ou adresse partagée par le fournisseur). 3 torrents tournent en même temps (réglable), le plus avancé d'abord.

## 5. Le navigateur intégré
- **Onglets :** Ctrl+T pour un nouvel onglet, Ctrl+Maj+N pour un onglet privé, Ctrl+W pour fermer. Faites glisser les onglets pour les réorganiser. Un onglet ne se charge que lorsque vous l'ouvrez.
- **Souris :** boutons latéraux pour page précédente / suivante ; clic du milieu ou Ctrl+clic sur un lien pour l'ouvrir dans un onglet en arrière-plan ; clic du milieu sur un onglet pour le fermer ; double-clic dans la barre d'onglets pour en ouvrir un ; Ctrl+molette pour le zoom.
- **Menu ⋮ :** nouvel onglet, onglet privé, **Mots de passe et saisie automatique**, **Historique** (avec les onglets fermés récemment), **Téléchargements**, **Favoris**, **Extensions**, effacer les données de navigation, zoom, imprimer, traduire la page, rechercher, enregistrer sous, outils supplémentaires, aide, **Paramètres**.
- **Pages de gestion :** Historique (Ctrl+H), Favoris (Ctrl+Maj+O), Mots de passe, Extensions (Ctrl+Maj+X) et Paramètres s'ouvrent dans un onglet. Elles se pilotent au clavier comme le gestionnaire : ↑ ↓ pour se déplacer, Maj+↑↓ ou Ctrl+clic pour sélectionner, Ctrl+A tout sélectionner, Entrée ouvrir, Ctrl+Entrée nouvel onglet, Suppr supprimer, F2 modifier, Ctrl+Z annuler, Ctrl+F rechercher.
- **Historique :** par date ou par site ; « Effacer les données de navigation » (Ctrl+Maj+Suppr) avec la période (15 minutes, 1 heure, 24 heures, 7 jours, 4 semaines, depuis le début).
- **Favoris :** l'étoile (Ctrl+D) ajoute la page et permet de choisir son nom et son dossier ; Ctrl+Maj+D ajoute tous les onglets ; Ctrl+Maj+B affiche la **barre de favoris** (glisser-déposer, clic droit, dossiers). Le gestionnaire de favoris range, trie, importe et exporte (fichier HTML).
- **Fichier(s) détecté(s) :** le bouton de téléchargement liste tout ce que la page lit, avec la taille (estimée « ~ » pour les flux), le nombre de morceaux, la résolution et la durée. **Tout effacer** vide la liste, **Réinitialiser** la réaffiche, **Trier** change l'ordre, et « Sélectionner les fichiers » permet d'en télécharger plusieurs d'un coup.
- **Mots de passe :** après une connexion, DrYAE propose de l'enregistrer ; sur une page d'inscription, il propose un mot de passe fort. Les mots de passe sont chiffrés par Windows sur votre PC. La page Mots de passe les range par site et propose :
  - **Vérification** : mots de passe compromis (fuites connues), réutilisés ou faibles ;
  - **Modes de paiement** (cartes, sans le code CVC) et **Adresses**, proposés dans les formulaires ;
  - **Paramètres** : Windows Hello avant d'afficher un mot de passe, import / export .csv (colonnes url, username, password), sites refusés.
- **Au démarrage**, DrYAE ouvre le navigateur. Pour ouvrir plutôt le gestionnaire : Paramètres du gestionnaire → Général → « Au démarrage de DrYAE, ouvrir ».
- **Menu des extensions** (bouton à 3 blocs) : toutes les extensions, intégrées et Chrome. Cliquez sur une extension pour l'ouvrir, sur la **punaise** pour l'épingler dans la barre d'outils (ou l'en retirer), sur ⋮ pour ses options. **Glissez** une ligne du menu, ou un bouton de la barre d'outils, pour changer l'ordre.
- **Extensions intégrées** (activer, épingler, retirer, options) :
  - **Bloqueur de publicités** : le bouclier ouvre une fenêtre avec la protection du site, le **mode de filtrage** (Aucun, Basique, Optimal), le nombre d'éléments bloqués et « Masquer un élément » ;
  - **Téléchargements par DrYAE** : désactivée, le navigateur enregistre lui-même les fichiers (bouton de téléchargements dans la barre d'outils) ;
  - **Traducteur** : sélectionnez un texte puis cliquez sur le bouton qui apparaît ; la fenêtre du traducteur reprend le texte sélectionné dans la page et traduit en direct ce que vous tapez, traduit la page (Ctrl+Maj+E) et peut traduire un site automatiquement. Une **deuxième langue** sert quand le texte est déjà dans la première. Clic droit sur un lien → « Traduire le texte du lien » ;
  - **Traducteur de scans** : la langue des images est reconnue toute seule (« Automatique ») et le texte est traduit en français, ou en anglais s'il est déjà en français. Bouton de la barre d'outils pour toutes les images, **Ctrl+Maj+S** pour traduire une zone (dessinez un rectangle puis « Traduire la zone »), ou clic droit sur une image. Au survol d'une image traduite, des icônes permettent de revoir l'original, de **comparer** en glissant, de relire ou de copier le texte ;
  - **Lumières tamisées** (Ctrl+Maj+L) : opacité (Alt+↑ / Alt+↓), couleur, protection des yeux (Alt+F10), lueur, outils vidéo (vitesse, boucle, zoom, filtres, capture, plein onglet), mode nuit par site ou partout (avec horaire) ;
  - **Image dans l'image** : bouton sur les vidéos, ou Ctrl+Maj+U.
- **Listes (historique, favoris, mots de passe)** : cliquez sur une ligne pour la sélectionner, ou maintenez le clic et glissez pour en sélectionner plusieurs (Ctrl pour ajouter).
- **Favoris** : dans la bulle de l'étoile, « Choisir un autre dossier… » ouvre une fenêtre avec le nom, l'adresse, les dossiers et « Nouveau dossier ».
- **Connexion en deux étapes** (adresse puis mot de passe) : un clic dans le champ de l'adresse affiche vos comptes enregistrés pour ce site.
- **Extensions Chrome :** ouvrez le Chrome Web Store depuis la page Extensions, puis cliquez sur « Ajouter à Chrome ». Si la boutique ne s'affiche pas, copiez le lien de la page de l'extension (ou son identifiant) dans **Installer avec un lien**.
- Si une vérification « Êtes-vous un humain ? » ne passe pas, utilisez **⋮ → Ouvrir cette page dans Chrome** avec l'extension DrYAE (voir section 7).

- **Clic dans la page :** les fenêtres des extensions et les menus se ferment.
- **Barre de favoris :** faites glisser un favori ou un dossier pour le déplacer (ou clic droit → Déplacer vers la gauche / la droite).
- **Lumières tamisées :** « Lumières éteintes » reste actif sur toutes les pages et tous les onglets jusqu'à ce que vous rallumiez ; la **protection des yeux** s'applique sans gêner l'affichage des pages.

## 5 bis. Onglets, lecture et outils (nouveautés 1.6.9)
- **Clic droit sur un onglet :** nouvel onglet à droite, dupliquer, couper le son, **afficher côte à côte**, **ajouter à un groupe**, regrouper les onglets par site, fermer les autres…
- **Groupes d'onglets :** un nom et une couleur ; un clic sur le nom du groupe le replie.
- **Vue côte à côte :** deux onglets dans la même fenêtre ; faites glisser la barre du milieu pour régler la largeur (double-clic : moitié-moitié).

![Vue côte à côte](images/cote-a-cote.jpg)

- **Rechercher dans les onglets :** Ctrl+Maj+A, ou la loupe au bout de la barre d'onglets (tapez quelques lettres, Entrée). **Clic droit sur « + »** : onglet privé ou onglet dans un conteneur.
- **Aperçu au survol d'un onglet :** image de la page, adresse et mémoire utilisée.
- **Panneau latéral** (barre d'icônes tout à droite de la fenêtre) : favoris, historique, espaces de travail, collections, pages hors ligne, **notes** liées à chaque page, Mes BD.
- **Mode lecture** (F9) : seulement le texte de l'article, sans publicités, avec la taille, les couleurs et la police au choix. **Lire à voix haute** (F8) utilise les voix de Windows.

![Mode lecture](images/mode-lecture.jpg)

- **Lecteur PDF :** surligner, écrire, dessiner, ajouter une image ou une **signature**, puis **Enregistrer** le PDF modifié. DrYAE **rouvre chaque PDF à la dernière page lue**.

![Lecteur PDF](images/lecteur-pdf.jpg)

- **Outils supplémentaires** (menu ⋮) : capture de la page entière, garder une page pour la lire hors ligne, code QR de la page (pour l'ouvrir sur un téléphone), gestionnaire des tâches (Maj+Échap).
- **Copier le texte d'une image :** clic droit sur l'image.
- **Mots-clés de recherche :** tapez « yt chat » dans la barre d'adresse pour chercher « chat » sur YouTube (à régler dans Paramètres → Moteur de recherche).
- **Page Nouvel onglet :** bouton **Personnaliser** (image de fond, taille et choix des raccourcis ; glisser pour les déplacer).
- **Performances** (Paramètres → Onglets et performances) : économiseur de mémoire (onglets en veille), économiseur d'énergie sur batterie, économiseur de données, onglets verticaux.
- **Profils** (menu ⋮ → Profils) : chaque profil a ses favoris, mots de passe, cookies, historique et téléchargements, dans sa propre fenêtre.
- **Traducteur de scans :** les bulles sont repérées une à une (le texte traduit prend la couleur de la bulle), traduites ensemble dans l'ordre de lecture, et une image déjà traduite s'affiche tout de suite. **Clic droit sur une bulle** pour corriger le texte ou la traduction, ou ajouter un mot au **lexique** (noms des personnages…). Pour le coréen, le russe, l'arabe, le thaï ou le hindi, téléchargez une fois le **modèle de lecture** dans la fenêtre du traducteur de scans.
- **Traducteur de scans :** il ne s'allume **que quand vous cliquez** sur son bouton. Le texte d'origine est effacé dans la bulle et la traduction écrite à sa place, avec une police de bande dessinée, jamais plus grande que l'original et sans couper les mots. En anglais, les lettres mal lues et les mots coupés en fin de ligne sont corrigés avant la traduction ; les notes « SFX » ne sont pas traduites.
- **Traducteur de scans, petits caractères :** quand un site protège ses images, DrYAE redessine la zone plus grande avant de la lire. Les bulles noires (texte blanc) sont reconnues. Les notes « SFX », les lettres japonaises dessinées et les cris (AHHH, HEHE…) ne sont pas traduits. Par défaut, l'IA (si vous l'avez activée) ne reçoit que les pages difficiles. **Clic droit sur une bulle → « Garder cette image pour l'améliorer »** : l'image est enregistrée dans Documents\DrYAE\Images à améliorer, rien n'est envoyé.
- **Traducteur de scans, BD en français :** les bulles de couleur unie sont reconnues, la lecture du français est corrigée (lettres confondues, mots collés) et les bruitages dessinés restent intacts.
- **Vue côte à côte :** le bouton ⋮ sur la barre de séparation (ou un clic droit sur la barre) permet d'inverser les côtés, de choisir la largeur, de faire défiler les deux côtés ensemble, de séparer les onglets ou de fermer un côté.

## 5 bis+. Travail et études (nouveautés 1.7.0)
- **Espaces de travail** (panneau latéral, icône des quatre carrés) : donnez un nom aux onglets ouverts (« Révisions maths », « Cours de 3e »…) et cliquez sur **Enregistrer**. Plus tard, **Ouvrir** les rouvre tels quels, **Remplacer les onglets** ferme ceux qui sont ouverts et met ceux de l'espace à la place, **Mettre à jour** enregistre les onglets du moment dans l'espace.
- **Collections** (panneau latéral) : clic droit sur une page, un **texte sélectionné** ou une **image** → **Ajouter à une collection**. Vous pouvez aussi y écrire des notes, changer l'ordre, puis **Exporter en Word** ou **Exporter en PDF** (titres, passages, images et adresses des pages).
- **Citer cette page** (clic droit dans la page, ou menu ⋮ → Outils supplémentaires) : la référence est prête aux formats **APA**, **MLA** et **ISO 690**. Vérifiez l'auteur, le titre et la date trouvés sur la page ; le bouton **Copier** garde l'italique pour Word.
- **Surligner** : sélectionnez un passage, clic droit → **Surligner** (jaune, vert, bleu ou rose) ou **Surligner et ajouter une note**. Les surlignages reviennent à chaque visite de la page. Un clic sur un passage surligné permet de changer la couleur, d'écrire la note ou de retirer le surlignage. Ils sont listés dans le panneau latéral, onglet **Notes**.
- **Masquer un élément gênant** (bannière, vidéo qui suit la page) : clic droit → **Masquer cet élément…**, pour toujours sur ce site.
- **Conteneurs** : clic droit sur un onglet → **Rouvrir dans un conteneur**. L'onglet a ses propres cookies : vous pouvez être connecté à deux comptes du même site en même temps (compte perso et compte de travail). Un trait de couleur sous l'onglet indique le conteneur. Noms et effacement : Paramètres → **Travail et études**.
- **Palette de commandes : Ctrl+K**. Tapez le nom d'une action (« mode lecture », « côte à côte », « vider le cache »…) puis Entrée. Le raccourci se change dans Paramètres → Raccourcis clavier.
- **Calculs et conversions dans la barre d'adresse** : « 15 % de 2400 », « 5 km en miles », « 100 °F en °C », « 30 euros en FCFA ». Le résultat s'affiche sous la barre ; un clic le copie.
- **Vitesse des vidéos** (de ×0,5 à ×3) : clic droit sur la vidéo → **Vitesse de lecture**, ou menu ⋮ → Outils supplémentaires. La vitesse est retenue pour le site. Dans le **lecteur du gestionnaire**, la vitesse se choisit en haut à droite (touches < et >).
- **Mode présentation** (menu ⋮ → Outils supplémentaires) : la page en plein écran, sans barres, avec un gros curseur. Maintenez **Alt** et bougez la souris pour montrer un passage (le trait jaune s'efface tout seul). Les notifications sont coupées. **Échap** pour quitter.
- **Fenêtres de DrYAE dans la page** (corriger la bulle, lexique, note) : toujours entières à l'écran ; pour les déplacer, glissez une partie vide. Fenêtre d'une extension : maintenez **Alt** et glissez-la.
- **Onglets de publicité** : si un clic sur la page ouvre un autre site dans un nouvel onglet (sans que vous ayez cliqué sur un vrai lien), DrYAE le bloque et propose **Ouvrir** au cas où. Réglage : Paramètres → Confidentialité et sécurité.
- **Mode concentration** (menu ⋮ → Outils supplémentaires → Mode concentration…) : choisissez la durée du travail et de la pause, et la liste des sites qui distraient, puis **Démarrer**. Pendant le travail, ces sites sont bloqués dans tous les onglets ; le minuteur s'affiche dans la barre d'outils (un clic pour passer à la pause ou arrêter). Les rappels de pause sont suspendus pendant ce mode.
- **Rappels de pause** : toutes les 20 minutes, « regardez au loin 20 secondes » ; toutes les heures, « levez-vous ». À régler ou désactiver dans Paramètres → **Travail et études**.
- **Onglets inactifs** : DrYAE propose de ranger les onglets que vous n'avez pas ouverts depuis 7 jours ; ils restent dans **Espaces de travail → Onglets inactifs** pour les rouvrir.
- **Historique** : la recherche trouve aussi une page par un mot de son texte (« j'ai lu un article là-dessus… »). Le texte reste sur votre PC, jamais pour les onglets privés.
- **Correcteur d'orthographe** dans les zones de texte des pages, avec des propositions au clic droit.
- **Navigateur par défaut** : Paramètres → **Navigateur par défaut** → **Définir par défaut** (ou la ligne en haut du menu ⋮, ou la petite fenêtre à l'ouverture, désactivable) (Windows demande toujours de confirmer). Les liens ouverts depuis Word, Discord ou vos e-mails s'ouvrent alors dans DrYAE. Pas possible avec la version portable.
- **Traducteur de scans :** les noms des personnages et les cris ne sont plus traduits ; dans **Lexique**, la case **Ne jamais traduire** garde une expression telle quelle. Pour l'anglais et le français, le **modèle de lecture « langues latines »** (proposé une fois) lit mieux les bulles. Le traducteur ne voit plus le voile des **lumières tamisées** : elles restent allumées à l'écran pendant la traduction.
- **Traducteur de scans, corriger depuis la page :** une fois le traducteur activé, double-cliquez sur un mot d'une bulle (ou sélectionnez plusieurs mots) : **Ajouter au lexique**, **Ne jamais traduire** ou **Corriger la bulle**. Le bouton **Texte lu** de la barre du traducteur affiche le texte d'origine dans toutes les bulles.
- Le panneau du bouton **Extensions** n'affiche plus que les extensions activées ; les autres se réactivent dans **Gérer les extensions**.
- La **barre de favoris** (Ctrl+Maj+B) reste cachée tant qu'aucun favori n'y est placé ; elle apparaît dès que vous y ajoutez un favori. **Autres marque-pages** : au bout de la barre des favoris (1.7.3). Un **bouton « panneau latéral »** dans la barre d'outils, juste avant le menu ⋮, masque ou affiche le panneau latéral d'un clic (1.7.5).
- **Revenir à une page précise de l'onglet** (1.7.5) : faites un **appui long** (gardez le clic quelques instants) — ou un **clic droit** — sur la flèche **Précédent** ou **Suivant** ; la liste des pages déjà visitées dans l'onglet s'affiche, cliquez celle que vous voulez.
- **Nouvelle fenêtre** : Ctrl+N (ou menu ⋮ → Nouvelle fenêtre). Pour envoyer un onglet dans une nouvelle fenêtre : clic droit sur l'onglet → **Déplacer vers une nouvelle fenêtre**. La croix d'une fenêtre ne ferme que cette fenêtre ; quand les téléchargements sont affichés et que des onglets sont ouverts, la croix ramène au navigateur.

## 5 bis++. BD, mangas et traduction sur le PC (1.7.0)

- **Ouvrir une BD** : Paramètres → Traducteur de scans → « Lire une BD ou un manga » → « Ouvrir un fichier… » (.cbz, .cbr, .cb7) ou « Ouvrir un dossier… ». Dans l'Explorateur de Windows : clic droit sur le fichier → « Ouvrir avec » → DrYAE.
- **Lire** : en haut, choisissez « Défilement continu », « Page par page » ou « Deux pages », et le sens de lecture (« Droite → gauche » pour les mangas). Flèches ← → du clavier, ou clic sur la moitié gauche / droite de la page. DrYAE retient la page où vous vous êtes arrêté.
- **Traduire** : bouton « Traducteur de scans » de la barre d'outils. Les pages suivantes sont traduites à l'avance.
- **Enregistrer la traduction** : fenêtre du Traducteur de scans → « Enregistrer la traduction (.cbz) » ou « (PDF) ». Seulement pour vos fichiers, ou ceux que vous avez le droit de copier.
- **Traduction sur le PC** : Paramètres → Traduction → « Traduction sur le PC ». Rien n'est envoyé sur internet. Un modèle est téléchargé une seule fois par paire de langues (bouton « Télécharger » pour le préparer à l'avance).

## 5 bis+++. Mes BD, livres, Contrôle multimédia et barre latérale (1.7.3)

- **Barre latérale à droite** (comme Firefox) : une colonne d'icônes **masquée par défaut**, qui apparaît en glissant quand on appuie sur le bouton « panneau latéral » (barre d'outils, juste avant le menu ⋮) : Favoris, Historique, Espaces de travail, Collections, Hors ligne, Notes, **Mots de passe**, et **Mes BD** en dernier. Un clic sur une icône ouvre son panneau, un 2e clic le ferme. Tout en bas, un **engrenage** ouvre **« Personnaliser le panneau latéral »** : cocher les outils à afficher et **déplacer le panneau à gauche ou à droite**. Favoris : recherche, « Barre personnelle » et « Autres marque-pages ». Historique : recherche, pages groupées par jour, bouton ⋮ pour trier (date, site, date et site, date de visite, les plus visités) ou effacer l'historique. **Autres marque-pages** est aussi au bout de la barre des favoris.
- **Nouveaux formats** : .cbt, .tar, .tar.gz, .bz2, .xz, .cab, .lzh, .arj, .epub, .tif (aussi à plusieurs pages), archives dans une archive (un chapitre par archive) et dossiers de chapitres. Un **PDF** se lit comme une BD : clic droit dans le PDF → « Lire comme une BD ». Un .epub en texte s'ouvre dans le **lecteur de livres** (A− / A+, police, clair / sépia / sombre, largeur, table des matières, position gardée). Les .cba (format ACE) ne sont pas pris en charge : convertissez-les en .cbz.
- **Lecteur de BD** : une barre légère en haut (chapitre, « Affichage » et « Sens » dans de petites fenêtres, ▶ défilement automatique et sa vitesse, marque-page, loupe, **⇩ exporter**, plein écran). Le fond suit le thème de DrYAE. En **page par page** ou **deux pages**, le bouton ▶ lance un **diaporama** : les pages tournent toutes seules après un délai (réglé par la vitesse ; + et − pour changer), différent du défilement continu des webtoons. Le bouton **⇩** exporte la BD ouverte **en PDF** (une page par image) ou dans un **dossier d'images**. **Paramètres de BD** (touche P, ou en haut de Mes BD) : mise en page, taille des pages, image, raccourcis (chaque touche se change) et comportement. En page par page ou deux pages, une **barre de progression** grossit au passage de la souris ; gardez la souris sur une case pour voir la page. Miniatures : touche T.
- **Mes BD** (dernière icône de la barre de droite) : vos BD et livres avec leur couverture, par série ; « Ajouter un dossier » ; « Continuer la lecture » ; clic droit : lu / non lu, afficher dans le dossier, retirer. Sur la page d'une série en ligne : **Suivre cette série** (DrYAE vérifie toutes les 6 heures et signale les nouveaux chapitres) et **Télécharger ce chapitre (.cbz)** (seulement ce que vous avez le droit de copier).
- **Contrôle multimédia** (remplace « Image dans l'image ») : dès qu'un onglet a une vidéo ou un son, un bouton apparaît dans la barre d'outils. Une carte par onglet : lecture / pause, ±10 s, barre de progression, précédent / suivant, image dans l'image, et **l'image de la vidéo à cet instant** (enregistrée dans Images › DrYAE et copiée).
- **Sous-titres instantanés** et **Traduction instantanée** (dans le Contrôle multimédia, pour toutes les vidéos) : les paroles s'affichent sous la vidéo, traduites dans la langue choisie. Sans sous-titres dans la vidéo, la voix est reconnue sur votre PC (modèle de 45 Mo téléchargé une seule fois ; le son n'est jamais envoyé). Taille et fond : « Paramètres des sous-titres ».
  - Sur **YouTube** (vidéos et Shorts), DrYAE demande à YouTube ses sous-titres déjà traduits : la traduction suit la voix. Sans sous-titres, la voix est reconnue sur le PC : « Rapide » (45 Mo) ou « Précise » (95 Mo) dans Paramètres → Image dans l'image ; le texte arrive avec quelques secondes de retard.
- **Traducteur de scans** : sur un chapitre, les pages sont traduites une par une à partir de celle que vous lisez (« Page 3 sur 27 »). Les publicités, crédits et galeries sont laissés de côté ; passez la souris sur une image → « Traduire cette image ». Les bulles coupées entre deux morceaux d'un webtoon sont lues en entier ; le texte écrit sur le dessin est effacé et le dessin refait (Paramètres → Traducteur de scans → « Effacer le texte écrit sur le dessin »). « Zone » (Ctrl+Maj+S) prend la bulle entière. Nouveau : enregistrer dans un **dossier d'images**.
- **Mots de passe** (icône clé de la barre de droite) : une carte par mot de passe (site, nom d'utilisateur, mot de passe masqué avec copier et afficher, « Modifier »), filtre « Tout » / « Alertes » et menu ⋯ (ajouter, importer un CSV, exporter, vérifier, options). Afficher ou copier demande Windows Hello s'il est activé.
- **Lumières tamisées** : 1 clic sur l'ampoule éteint ou rallume, 2 clics ouvrent les réglages. Le voile suit la taille de la fenêtre.
- **Signalements** : un problème détecté par DrYAE arrive avec une description déjà écrite et trois petites questions à compléter.

## 5 bis++++. Lecteur PDF et Ma bibliothèque (1.7.4)

- **Les PDF de votre ordinateur** s'ouvrent dans le lecteur PDF de DrYAE. En haut à droite, le bouton **« Outils ▾ »** rassemble tous les outils ; **Ctrl+K** cherche un outil par son nom (« fusion », « voix »…).
- **Affichage** : pages **Sombre**, **Sépia** ou **Thème** (seuls le fond et le texte changent, les images gardent leurs couleurs), **Inverser les couleurs**, mise en page **Continu / Une page / Deux pages / Livre** (retenue pour chaque PDF), **Couper les marges blanches**, **Mode lecture** (texte remis en paragraphes, A− / A+), **Lire à voix haute** (voix de Windows, phrase surlignée, vitesse).
- **Traduire, lire, comparer** : **Traduire la page** (le Traducteur de scans, page par page) ; sélectionnez une phrase pour la traduire ; **Rendre le texte cherchable** pour un PDF scanné (toutes les pages, quelques pages ou tous les PDF d'un dossier ; image nettoyée et redressée ; vérification des mots douteux) ; **Copier une zone** (texte ou image) ; **Comparer avec une autre version** (mots ajoutés en vert, supprimés en rouge, liste des changements) ; **Mesurer** une distance ou une surface (avec une échelle pour les plans).
- **Modifier et enregistrer** (toujours un nouveau PDF, à côté de l'original) : **Modifier un texte** (l'ancien texte est caché, pas effacé) ; **Effacer définitivement** (les zones noires suppriment vraiment ce qu'il y a dessous, puis DrYAE vérifie) ; **Organiser les pages** (page blanche, pages d'un autre PDF, extraire, diviser) ; **Fusionner** (un signet par fichier) ; **En-tête, pied de page, filigrane, numéros** ; **Enregistrer en images** ; **Créer un PDF avec des images** ; **Exporter le texte** (Word avec les titres, ou texte simple) ; **Réduire la taille** ; **Protéger par un mot de passe**.
- **Document** : **Propriétés** (titre, auteur, langue…), **Droits du PDF** (ce qui est interdit ; levés seulement avec le mot de passe du propriétaire), **Nettoyer** avant d'envoyer, **Exporter / importer les commentaires**, **Vérifier l'accessibilité**.
- **Lecteur** : **Historique** (revenir à une action, rouvrir une version enregistrée), **Lire comme une BD**, **Raccourcis clavier** (ceux déjà pris par DrYAE sont refusés). Un PDF protégé : DrYAE demande son mot de passe une fois, et le fichier enregistré reste protégé.
- **Copie de secours** : vos annotations sont gardées toutes les minutes. Si vous fermez un PDF annoté sans l'enregistrer, DrYAE le signale, et propose de les récupérer à la prochaine ouverture.
- **Menu du navigateur** (⋮) : trois grands boutons (Nouvel onglet, Nouvelle fenêtre, Navigation privée), puis « Votre DrYAE » et « Outils et actions » ; Paramètres, Aide et Quitter en bas.
- **Vidéos** : le détecteur trouve aussi les vidéos envoyées sans le bon type et les listes HLS / DASH sans extension ; les vidéos publiques de **Vimeo** se téléchargent sans compte. Sur les vidéos étroites (Shorts, TikTok), le bouton « Télécharger cette vidéo » se réduit à une icône.
- **Ma bibliothèque** (anciennement « Mes BD ») : sections repliables (elles restent comme vous les laissez), **Documents récents** rouverts à la bonne page, **Chercher un mot dans mes PDF**, **Images → PDF**. Paramètres → **« Ouvrir les PDF de Ma bibliothèque avec »** : lecteur PDF ou lecteur de BD ; dans le lecteur de BD, 📄 revient au lecteur PDF à la même page.

## 5 bis+++++. Vie privée, verrou et téléchargements (1.7.5)
- **Vie privée renforcée** : « HTTPS uniquement » et « Ne pas me suivre » sont activés par défaut. **Bloquer les cookies des autres sites** empêche les pisteurs de vous suivre d'un site à l'autre ; si une connexion ne marche plus, le **cadenas** permet de les autoriser pour ce site seulement. Le cadenas montre aussi les **informations du certificat**, avec une pastille d'avertissement (rouge : problème, orange : expire bientôt).
- **Verrou des éléments privés** (Paramètres du navigateur → Confidentialité) : après quelques minutes sans activité, ou quand Windows est verrouillé, DrYAE demande **Windows Hello** avant d'afficher les onglets privés, les mots de passe et l'historique. Sans Windows Hello, un **code de secours** (4 à 12 chiffres) le remplace.
- **Téléchargements** : **connexion limitée** (DrYAE protège votre forfait quand vous partagez la connexion du téléphone), **limite de vitesse et de connexions par site**, **déplacer les fichiers terminés** vers un autre dossier, **relancer de zéro** un lien sans reprise, et des **sons** au choix. Les **installateurs** reçoivent la bonne extension (.exe, .msi) même quand le site ne la donne pas.
- **Détection** : **Liens et ressources de la page** (tous les liens classés par type, recherche sur les pages liées), types de fichiers **réglables par site**, **tri par qualité** et filtres, **taille** affichée, **lot de liens copiés**, et **enregistrer une vidéo pendant qu'elle se joue** (réglage avancé ; les vidéos protégées par DRM ne sont pas concernées).
- **Navigateur** : **pages à lire hors ligne** dans Ma bibliothèque, **grands boutons du menu au choix**, et de nouveaux **thèmes** (Sépia, Menthe et « Mon thème » où vous choisissez vos couleurs).

## 5 ter. Accessibilité
Paramètres → **Accessibilité** : taille du texte de DrYAE (jusqu'à 200 %), **contraste élevé** (ou comme Windows), **lecture facilitée** (police simple et lettres plus espacées, utile pour la dyslexie), **réduire les animations**, **mode simple** (seulement les boutons essentiels). Tout se fait aussi au clavier : Tab, flèches, Échap, F6 (barre d'adresse → boutons → page), Alt+F (menu). DrYAE fonctionne avec les lecteurs d'écran (NVDA, Narrateur). Vos propres raccourcis : Paramètres → **Raccourcis clavier**.

## 5 quater. Vie privée et sécurité
- **Aucune publicité, aucun compte, aucune collecte.** Paramètres → Confidentialité et sécurité → **Ce que DrYAE envoie sur internet** liste tout ce qui sort, avec un interrupteur pour chaque chose.
- **Sites dangereux :** DrYAE vous avertit avant d'ouvrir un site connu pour les arnaques ou les virus. La liste est gardée sur votre PC : les adresses visitées ne sont envoyées à personne.

![Site dangereux](images/site-dangereux.jpg)

- **Cadenas de la barre d'adresse :** caméra, micro, position, notifications (bloquées par défaut), presse-papiers, fenêtres pop-up, refus des cookies, effacer les données du site.
- **Bandeaux de cookies :** DrYAE clique sur « Refuser » à votre place quand c'est possible.
- **Fichiers téléchargés vérifiés :** à la fin de chaque téléchargement, DrYAE lit le vrai type du fichier. Un programme déguisé en vidéo, une double extension (« film.mp4.exe ») ou un nom inversé est renommé en « .bloque » et une fenêtre propose de le supprimer ; « Ouvrir » demande d'abord une confirmation. Les programmes et les archives sont analysés par l'antivirus de Windows, et chaque fichier reçoit la marque « vient d'Internet » de Windows. Réglages : Paramètres → Confidentialité et sécurité.
- **Contrôle de sécurité** en un clic : version, mots de passe faibles ou réutilisés, extensions aux accès étendus, protections actives.

![Contrôle de sécurité](images/controle-securite.jpg)

- **Exporter / importer toutes mes données** (Paramètres → Système) : un seul fichier, protégé par un mot de passe si vous y mettez vos mots de passe. **Importer depuis un autre navigateur** : favoris et historique de Chrome, Edge, Brave, Opera, Vivaldi ou Firefox.

## 6. Planificateur et limites
- **Planificateur :** choisissez une heure de début et une heure de fin, ainsi que les jours. Vous pouvez aussi éteindre le PC à la fin.
- **Limite de vitesse :** le compteur en bas à gauche, ou Paramètres → Vitesse & réseau. Il existe aussi un quota quotidien en Mo.
- **Arrêt automatique :** DrYAE peut éteindre le PC quand tous les téléchargements sont terminés. Vous avez 60 secondes pour annuler.

## 7. Extension Chrome (facultatif)
Elle envoie à DrYAE les téléchargements de Google Chrome, les vidéos et les liens magnet.
1. Paramètres → **Extension Chrome → Ouvrir le dossier de l'extension**.
2. Dans Chrome, ouvrez `chrome://extensions` et activez le **Mode développeur**.
3. Cliquez sur **Charger l'extension non empaquetée** et choisissez le dossier **Extension Chrome DrYAE**.
4. Épinglez l'icône DrYAE. DrYAE doit être ouvert pour recevoir les téléchargements.

## 8. Paramètres utiles
- **Général :** langue, dossier de téléchargement, démarrage avec Windows (DrYAE reste alors caché dans les icônes de la barre des tâches ; un clic sur son icône ouvre le navigateur), garder DrYAE dans la zone de notification.
- **Téléchargements :** connexions par fichier (jusqu'à 32), téléchargements simultanés, que faire si le fichier existe déjà, qualité MP4/MP3 par défaut.
- **Apparence :** thème clair, sombre ou noir (AMOLED), et couleur d'accent (par défaut, celle de Windows).
- **À propos :** version, **Rechercher les mises à jour**, **Donner mon avis**, licences.

## 9. Mises à jour, avis et problèmes
- Quand une nouvelle version sort, un bandeau **Mettre à jour** apparaît. Cliquez dessus : le téléchargement s'affiche dans le gestionnaire. Puis cliquez sur **Redémarrer et installer** : DrYAE s'installe sans fenêtre et se rouvre avec vos réglages et votre langue.
- Le bouton **Donner mon avis** ouvre la page [Issues](https://github.com/DrYAE-FPA/dryae/issues) pour proposer une idée.
- **Signalements** (menu ☰ → Signalements, ou **Alt+Maj+I**) : la page Paramètres → Signalements garde, sur votre PC et même sans internet, les problèmes rencontrés par DrYAE (erreurs, téléchargements qui échouent), les traductions de scans signalées (« Corriger la bulle » → **Signaler cette traduction**) et vos propres signalements (**+ Nouveau signalement**). Quand un problème attend d'être envoyé, l'icône du menu devient **rouge**.
  - Pour chaque signalement : la date, la section (Téléchargements, Navigateur, Torrents, Traducteur de scans, Lecteur vidéo, Mises à jour, Autre) et le type (bug, mauvaise traduction, idée). Des **phrases prêtes** vous aident à écrire ; vous pouvez les modifier ou écrire votre propre message.
  - Vous choisissez de joindre ou non **l'adresse de la page** et **une capture d'écran** (regardez-la avant), et vous pouvez retirer des lignes du rapport technique. Il ne contient jamais de mot de passe ni d'historique.
  - **Valider et envoyer** ouvre la page GitHub déjà remplie : relisez puis cliquez sur « Create » (compte GitHub gratuit). La capture est copiée : collez-la avec Ctrl+V. Sans internet, le signalement attend et DrYAE vous propose de l'envoyer quand la connexion revient. Rien ne part tout seul.
  - Ensuite, DrYAE regarde une fois par jour sur GitHub (ou avec **Vérifier les réponses**) : état, **réponses** (un point violet sur le menu), et « **Corrigé dans la version…** ». Si le même problème est déjà signalé, DrYAE propose d'**ajouter votre cas**.
- **Aider à améliorer DrYAE** (demandé à la première ouverture, Paramètres → Signalements → « Garder les problèmes rencontrés ») : si vous l'activez, les problèmes sont rangés dans Signalements.

## 10. Raccourcis clavier
Appuyez sur **F1** pour ouvrir ce guide dans DrYAE ; la liste complète des raccourcis est en haut du guide. Vous pouvez choisir vos propres raccourcis : Paramètres → Raccourcis clavier.

**Gestionnaire (raccourcis de Windows) :** Ctrl+A (tout sélectionner) · Ctrl+clic / Maj+clic · flèches et Maj+flèches · Début / Fin · Entrée (ouvrir) · Espace (pause / reprendre) · F2 (renommer) · Suppr (retirer de la liste) · Maj+Suppr (supprimer définitivement) · Ctrl+Z (annuler le retrait) · Ctrl+C (copier le fichier) · Ctrl+Maj+C (copier le chemin) · Ctrl+V (coller un lien) · Alt+Entrée (propriétés) · Alt+Maj+P (volet des détails) · Ctrl+Maj+2…8 (affichages) · F3 / Ctrl+F (rechercher) · F5 (actualiser) · Ctrl+E (dossier) · Ctrl+N (ajouter un lien) · Ctrl+T (torrent) · Ctrl+O (fichier .torrent) · Ctrl+B (navigateur) · Échap.

**Navigateur (raccourcis standards) :** Ctrl+T · Ctrl+Maj+P (onglet privé) · Ctrl+W · Ctrl+Maj+T (rouvrir l'onglet fermé) · Ctrl+Tab · Ctrl+1…9 · Ctrl+L / F6 · Ctrl+K (palette de commandes ; dans un PDF : chercher un outil du lecteur) · Ctrl+F / F3 · F5 / Ctrl+R · Alt+←/→ · Ctrl+D · Ctrl+H · Ctrl+J (gestionnaire) · Ctrl+Maj+Y (fichiers détectés) · Ctrl+P · Ctrl+S · Ctrl+U · Ctrl+M (son) · Ctrl+ +/−/0 · F11 · F12 · Ctrl+Maj+Suppr · Ctrl+Maj+Q.

## Utilisation responsable
Téléchargez uniquement ce que vous avez le droit de copier : vos fichiers, des contenus libres ou autorisés. Respectez les conditions d'utilisation des sites que vous visitez.
