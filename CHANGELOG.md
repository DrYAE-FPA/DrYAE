# Nouveautés / Changelog

## 1.7.5

### 🇫🇷 Français
- Le **logo et le nom DrYAE** sur la page d'accueil sont toujours affichés (ils font partie de l'identité de l'application) ; le réglage qui permettait de les masquer a été retiré de « Personnaliser ».

Cette version renforce la vie privée, ajoute un verrou pour vos données sensibles, et donne plus de maîtrise sur vos téléchargements. Tout reste sur votre ordinateur.

**Protection et vie privée**
- **« HTTPS uniquement »** et **« Demander aux sites de ne pas me suivre »** sont maintenant activés par défaut.
- **Bloquer les cookies des autres sites** (pisteurs) : les sites ne peuvent plus vous suivre de l'un à l'autre. Si une connexion ou un lecteur ne marche plus sur un site, le cadenas permet de les autoriser pour ce site seulement.
- **Informations du certificat dans le cadenas** : à qui le site appartient, qui a délivré le certificat et jusqu'à quand. Une **pastille** sur le cadenas prévient si le certificat a un problème (rouge) ou expire bientôt (orange), et une page claire s'affiche quand un certificat n'est pas valide.
- **Protéger mon adresse IP** (WebRTC), par site : **JavaScript** et **images** activés ou coupés, et **« Autoriser cet élément sur ce site »** quand le bloqueur de publicités casse une page.
- **Verrou des éléments privés** : après quelques minutes sans activité (ou quand Windows est verrouillé), DrYAE demande **Windows Hello** (empreinte, visage ou code PIN de Windows) avant d'afficher les **onglets privés**, les **mots de passe** et l'**historique**. Sur un PC sans Windows Hello, un **code de secours** le remplace. Utile sur un PC partagé.

**Téléchargements**
- **Connexion limitée** : quand Windows indique un partage de connexion du téléphone ou un forfait mobile, DrYAE demande avant les gros fichiers et met les torrents en pause, puis tout reprend sur une connexion normale.
- **Limite par site** : vitesse maximale et nombre de connexions pour un site précis (certains sites refusent plus de deux connexions).
- **Déplacer les fichiers terminés** vers un autre dossier ou un autre disque, automatiquement.
- **Recommencer depuis le début** (une fois) un lien qui ne permet pas la reprise après une coupure.
- **Sons au choix** pour le début, la fin et l'erreur d'un téléchargement (bip de DrYAE, son de Windows ou votre fichier).
- **Les installateurs reçoivent la bonne extension** (.exe, .msi…) même quand le site ne la donne pas, pour qu'ils soient exécutables.
- **Pause sur batterie** : les téléchargements s'arrêtent quand le PC portable est débranché, puis reprennent au rebranchement (les torrents continuent).
- **Arrêter le partage d'un torrent après un temps choisi**, en plus de l'arrêt au ratio.

**Lecture (BD, mangas, PDF)**
- **Rouvrir un PDF à la dernière page lue**, comme pour les BD et les livres.
- **Diaporama page par page** dans le lecteur de BD (délai réglable), différent du défilement continu.
- **Exporter une BD ouverte** (.cbz, .cbr…) **en PDF** ou **en dossier d'images**.

**Détection et liens**
- **Liens et ressources de la page** : tous les liens et fichiers d'une page, classés par type, avec une recherche sur une à trois pages liées. L'onglet « Chargé par la page » montre aussi ce que DrYAE a bloqué. Après avoir choisi un type, « Tout cocher » coche tous les fichiers de ce type.
- **Types de fichiers à détecter réglables par site** (par exemple .cbz, .epub), **tri par qualité** et filtres (masquer les petits fichiers, masquer les sous-titres) dans la liste des fichiers détectés, et la **taille** des fichiers s'affiche.
- **Plusieurs liens copiés d'un coup** : DrYAE propose de les télécharger ensemble, et peut **nommer les fichiers d'après le texte du lien**.
- **Enregistrer une vidéo pendant qu'elle se joue** (réglage avancé des téléchargements) : utile pour les lecteurs qui ne donnent pas de lien direct. Les vidéos protégées (DRM) ne sont pas concernées.

**Navigateur**
- **Pages à lire hors ligne** dans « Ma bibliothèque » : gardez un article ou un cours pour le lire sans connexion.
- **Grands boutons du menu au choix** : mettez en haut du menu ceux que vous utilisez le plus.
- **Nouveaux thèmes clairs** (Sépia, Menthe) et **« Mon thème »** : choisissez une couleur de fond et une couleur d'accent, DrYAE calcule le reste.
- **Panneau latéral masquable d'un clic** : masqué par défaut, un bouton toujours visible dans la barre d'outils (juste avant le menu ⋮) le fait glisser pour l'afficher ou le masquer. En bas de sa colonne d'icônes, un engrenage ouvre « Personnaliser le panneau latéral » (outils à afficher, panneau à gauche ou à droite).
- **Appui long (ou clic droit) sur Précédent / Suivant** : liste des pages déjà visitées dans l'onglet, pour y revenir d'un clic.
- **Fenêtres de DrYAE** : après avoir fermé la fenêtre principale pendant qu'une autre restait ouverte, DrYAE pouvait garder une fenêtre invisible et ne plus se fermer sans le Gestionnaire des tâches ; une fenêtre rouverte pouvait aussi afficher le navigateur sur une partie seulement de sa largeur, avec les téléchargements à côté. C'est corrigé. La **croix des téléchargements** ramène maintenant au navigateur quand des onglets sont ouverts, et chaque fenêtre se ferme seule, sans toucher aux autres.
- **Téléchargement séquentiel** : seuls les 32 premiers Mo arrivaient dans l'ordre, la lecture s'arrêtait ensuite. Les morceaux arrivent maintenant dans l'ordre jusqu'au bout, un fichier après l'autre, et une vidéo dont l'index est à la fin se lit aussi pendant le téléchargement.
- **Surligner** : fonctionne aussi dans les cadres et les composants des sites, et sur les pages qui chargent leur texte tard ; le texte surligné reste lisible sur les sites sombres.
- **Nouvelle fenêtre** : elle s'ouvre agrandie quand la fenêtre de départ l'est, sans déborder de l'écran, et le menu du clic droit s'ouvre dans la bonne fenêtre.
- **Navigateur par défaut** : une section à part dans les paramètres, une petite fenêtre à l'ouverture (croix pour la fermer, case « Ne plus afficher », réglable dans les paramètres) et une ligne tout en haut du menu ⋮ tant que DrYAE n'est pas choisi. Windows demande toujours de confirmer.
- **Fenêtre « Choisir un format » en petite fenêtre flottante** (façon gestionnaire dédié) qui ne verrouille plus l'onglet : on peut continuer à lire ou naviguer pendant l'analyse, et la déplacer par sa barre de titre.
- **Carte « Nouveautés »** toujours présente (non désactivable) et qui réapparaît à chaque mise à jour.

### 🇬🇧 English
- The **DrYAE logo and name** on the home page are always shown (they are part of the app's identity); the option to hide them has been removed from "Customise".

This release strengthens privacy, adds a lock for your sensitive data, and gives you more control over downloads. Everything stays on your computer.

**Protection and privacy**
- **"HTTPS only"** and **"Ask sites not to track me"** are now on by default.
- **Block other sites' cookies** (trackers): sites can no longer follow you from one to another. If a sign-in or a player stops working on a site, the padlock lets you allow them for that site only.
- **Certificate details in the padlock**: who the site belongs to, who issued the certificate and until when. A **badge** on the padlock warns if the certificate has a problem (red) or expires soon (orange), and a clear page appears when a certificate is not valid.
- **Protect my IP address** (WebRTC), and per site: **JavaScript** and **images** on or off, and **"Allow this item on this site"** when the ad blocker breaks a page.
- **Lock private items**: after a few minutes of inactivity (or when Windows is locked), DrYAE asks for **Windows Hello** (fingerprint, face or Windows PIN) before showing **private tabs**, **passwords** and **history**. On a PC without Windows Hello, a **backup code** replaces it. Useful on a shared PC.

**Downloads**
- **Metered connection**: when Windows reports a phone hotspot or a mobile plan, DrYAE asks before big files and pauses torrents, then everything resumes on a normal connection.
- **Per-site limit**: maximum speed and number of connections for a given site (some sites refuse more than two connections).
- **Move finished files** to another folder or drive, automatically.
- **Restart from the beginning** (once) a link that cannot be resumed after a cut.
- **Choice of sounds** for the start, end and error of a download (DrYAE beep, a Windows sound or your own file).
- **Installers get the right extension** (.exe, .msi…) even when the site doesn't provide it, so they are runnable.
- **Pause on battery**: downloads stop when the laptop is unplugged, then resume when plugged back in (torrents keep going).
- **Stop seeding a torrent after a chosen time**, in addition to stopping at a ratio.

**Reading (comics, manga, PDF)**
- **Reopen a PDF at the last page read**, like for comics and books.
- **Page-by-page slideshow** in the comic reader (adjustable delay), different from the continuous scroll.
- **Export an open comic** (.cbz, .cbr…) **to PDF** or **to a folder of images**.

**Detection and links**
- **Page links and resources**: all the links and files on a page, sorted by type, with a search across one to three linked pages. The "Loaded by the page" tab also shows what DrYAE blocked. After picking a type, "Select all" checks every file of that type.
- **File types to detect, set per site** (for example .cbz, .epub), **sort by quality** and filters (hide small files, hide subtitles) in the detected-files list, and the file **size** is shown.
- **Several links copied at once**: DrYAE offers to download them together, and can **name files after the link text**.
- **Record a video while it plays** (advanced download setting): useful for players that give no direct link. Protected (DRM) videos are not affected.

**Browser**
- **Pages to read offline** in "My library": keep an article or a lesson to read without a connection.
- **Customisable big menu buttons**: put the ones you use most at the top of the menu.
- **New light themes** (Sepia, Mint) and **"My theme"**: pick a background colour and an accent colour, DrYAE works out the rest.
- **Side panel you can hide in one click**: hidden by default, an always-visible button in the toolbar (just before the ⋮ menu) slides it in or out. At the bottom of its icon column, a gear opens "Customise the side panel" (tools to show, panel on the left or right).
- **Long-press (or right-click) on Back / Forward**: list of pages already visited in the tab, to jump there in one click.
- **DrYAE windows**: after closing the main window while another stayed open, DrYAE could keep an invisible window and no longer quit without Task Manager; a reopened window could also show the browser on only part of its width, with the downloads beside it. This is fixed. The **cross of the downloads part** now takes you back to the browser when tabs are open, and each window closes on its own without touching the others.
- **Sequential download**: only the first 32 MB came in order, then playback stopped. Pieces now arrive in order to the end, one file after another, and a video whose index is at the end also plays while downloading.
- **Highlight**: also works inside frames and site components, and on pages that load their text late; highlighted text stays readable on dark sites.
- **New window**: it opens maximized when the starting window is, without overflowing the screen, and the right-click menu opens in the right window.
- **Default browser**: its own section in the settings, a small window on opening (cross to close, "Don't show again" box, adjustable in the settings) and a line at the very top of the ⋮ menu until DrYAE is chosen. Windows always asks you to confirm.
- **"Choose a format" window as a small floating window** (like a dedicated manager) that no longer locks the tab: you can keep reading or browsing while it analyzes, and move it by its title bar.
- **"What's new" card** always present (cannot be turned off) and shown again after each update.

## 1.7.4

### 🇫🇷 Français

Un lecteur PDF complet. Le nouveau menu « Outils » ajoute des pages sombres ou sépia, la lecture à voix haute, la traduction, le texte cherchable pour les PDF scannés, la comparaison de deux versions, l'effacement pour de bon, l'organisation des pages et bien d'autres outils. « Mes BD » devient « Ma bibliothèque », avec vos documents récents et une recherche dans tous vos PDF. Tout se fait sur votre PC.

**Lire confortablement**
- **Les PDF de votre ordinateur** s'ouvrent dans le lecteur PDF de DrYAE. Le bouton **« Outils ▾ »** (en haut à droite) rassemble tous les outils, et **Ctrl+K** cherche un outil par son nom.
- **Couleurs des pages** : Sombre, Sépia ou Thème. Seuls le fond et le texte changent : les images et les photos gardent leurs couleurs, comme dans Word. **Inverser les couleurs** (négatif) en plus si vous voulez.
- **Mise en page** Continu, Une page, Deux pages ou Livre, retenue pour chaque PDF ; **Couper les marges blanches** ; tailles des miniatures réglables ; recherche dans le sommaire.
- **Mode lecture** : le texte remis en paragraphes, à la taille voulue.
- **Lire à voix haute** avec les voix de Windows : la phrase lue est surlignée et la page suit ; voix et vitesse au choix.
- **Raccourcis clavier** réglables ; ceux déjà utilisés par DrYAE (par exemple Ctrl+Maj+L, les lumières tamisées) sont refusés.

**Comprendre, traduire, comparer**
- **Traduire la page** : le Traducteur de scans traduit les pages une par une ; une phrase sélectionnée se traduit comme sur une page web.
- **Rendre le texte cherchable** pour un PDF scanné : toutes les pages, quelques pages ou tous les PDF d'un dossier. Lecture « document » plus fidèle (lignes à leur place, sans les règles des bandes dessinées), image nettoyée et redressée avant la lecture, et écran de vérification des mots douteux (DrYAE retient vos corrections).
- **Copier une zone** : son texte (même sur une page scannée) ou son image.
- **Comparer avec une autre version** : les mots ajoutés en vert, les mots supprimés en rouge, et la liste des changements.
- **Mesurer** une distance ou une surface, avec une échelle pour les plans.

**Modifier et enregistrer** (toujours dans un nouveau PDF, à côté de l'original)
- **Modifier un texte** : l'ancien passage est caché sous la couleur du fond et le nouveau texte est écrit dessus.
- **Effacer définitivement** : les zones noires suppriment vraiment ce qu'il y a dessous ; DrYAE relit ensuite la page pour vérifier qu'il ne reste rien.
- **Organiser les pages** : page blanche, pages d'un autre PDF, extraire des pages, diviser un PDF. **Fusionner** des PDF avec un signet par fichier.
- **En-tête, pied de page, filigrane et numéros de page** (« Page 1 sur 10 »).
- **PDF → images** et **images → PDF** ; **Exporter le texte** en Word (avec les titres) ou en texte simple.
- **Réduire la taille** (seulement si des photos peuvent être allégées) et **Protéger par un mot de passe** (AES-256).
- **Propriétés** (titre, auteur, langue…), **Droits du PDF** (levés seulement avec le mot de passe du propriétaire), **Nettoyer** avant d'envoyer, **Exporter / importer les commentaires**, **Vérifier l'accessibilité**.
- **Historique** : revenir à une action, ou rouvrir une version enregistrée par un outil.
- **PDF protégé** : DrYAE demande le mot de passe une fois, et le fichier enregistré reste protégé par le même mot de passe, avec les mêmes droits.
- **Enregistrement sûr** : le fichier est d'abord écrit à part, puis mis à sa place.
- **Copie de secours** des annotations chaque minute ; si vous fermez un PDF annoté sans l'enregistrer, DrYAE le signale et propose de les récupérer à la prochaine ouverture.
- Les commentaires, l'organisation et la fusion des pages, et la vérification des signatures du lecteur pdf.js sont activés.

**Ma bibliothèque** (anciennement « Mes BD »)
- **Documents récents**, rouverts à la page où vous vous étiez arrêté.
- **Chercher un mot dans mes PDF** (les accents ne comptent pas) : le PDF, la page et le passage ; un clic l'ouvre à la bonne page.
- **Images → PDF** en un clic.
- Paramètres → **« Ouvrir les PDF de Ma bibliothèque avec »** : le lecteur PDF ou le lecteur de BD. « Lire comme une BD » dans le lecteur PDF et 📄 « Lire comme un document » dans le lecteur de BD passent de l'un à l'autre à la même page ; DrYAE retient le choix pour chaque fichier.
- Le mot effacé dans la recherche de « Ma bibliothèque » ne revient plus.

**Téléchargements plus sûrs**
- **Chaque fichier terminé est vérifié** sur votre PC : DrYAE lit son vrai type dans son contenu. Un programme qui se fait passer pour une vidéo ou une musique, une double extension (« film.mp4.exe ») ou un nom inversé par un caractère invisible sont repérés.
- Un **faux fichier** est renommé en « .bloque » (il ne peut plus se lancer d'un double-clic), une fenêtre propose de le supprimer, et « Ouvrir » demande d'abord une confirmation. Pastilles **Bloqué**, **Suspect** ou **Vérifié** dans la liste.
- Les **programmes et les archives** sont analysés à la fin par l'antivirus de Windows, et chaque fichier reçoit la marque « vient d'Internet » de Windows (mêmes avertissements qu'avec les autres navigateurs).
- Réglable dans les Paramètres (gestionnaire, et navigateur → Confidentialité et sécurité).

**Navigateur et vidéos**
- **Nouveau menu** : trois grands boutons (Nouvel onglet, Nouvelle fenêtre, Navigation privée), les groupes « Votre DrYAE » et « Outils et actions », et Paramètres, Aide et Quitter en bas.
- **Détecteur de vidéos plus large** : vidéos envoyées sans le bon type, listes de lecture HLS ou DASH sans extension ou cachées dans les paramètres de l'adresse.
- **Vimeo** : les vidéos publiques se téléchargent à nouveau sans compte.
- Sur les vidéos étroites (Shorts, TikTok…), le bouton « Télécharger cette vidéo » se réduit à une icône et ne cache plus les commandes du site.
- **Traducteur** : quand le service est saturé (« trop de demandes »), DrYAE passe tout seul par un autre chemin, puis par la traduction sur le PC.
- **Ma bibliothèque** plus légère : sections repliables (elles restent comme vous les laissez) et « Voir tout » pour les longues listes.

### 🇬🇧 English

A full PDF reader. The new "Tools" menu adds dark or sepia pages, read aloud, translation, searchable text for scanned PDFs, comparing two versions, erasing for good, organizing pages and many other tools. "My comics" becomes "My library", with your recent documents and a search through all your PDFs. Everything happens on your PC.

**Comfortable reading**
- **PDFs on your computer** open in DrYAE's PDF reader. The **"Tools ▾"** button (top right) gathers every tool, and **Ctrl+K** finds a tool by its name.
- **Page colors**: Dark, Sepia or Theme. Only the background and the text change: images and photos keep their colors, as in Word. **Invert colors** (negative) as well if you like.
- **Continuous, Single page, Two pages or Book** layout, remembered for each PDF; **Trim white margins**; adjustable thumbnail size; search in the outline.
- **Reading mode**: the text put back into paragraphs, at the size you want.
- **Read aloud** with Windows voices: the sentence being read is highlighted and the page follows; voice and speed of your choice.
- Adjustable **keyboard shortcuts**; those already used by DrYAE (for example Ctrl+Shift+L, dimmed lights) are refused.

**Understand, translate, compare**
- **Translate the page**: the Scan translator translates pages one by one; a selected sentence is translated as on a web page.
- **Make text searchable** for a scanned PDF: all pages, some pages or every PDF in a folder. More faithful "document" reading (lines in their place, without the comic rules), image cleaned and straightened before reading, and a screen to check doubtful words (DrYAE remembers your corrections).
- **Copy an area**: its text (even on a scanned page) or its image.
- **Compare with another version**: added words in green, removed words in red, and the list of changes.
- **Measure** a distance or an area, with a scale for plans.

**Edit and save** (always into a new PDF, next to the original)
- **Edit a text**: the old passage is hidden under the background color and the new text is written on top.
- **Erase permanently**: the black areas really remove what is underneath; DrYAE then reads the page again to check that nothing is left.
- **Organize pages**: blank page, pages from another PDF, extract pages, split a PDF. **Merge** PDFs with one bookmark per file.
- **Header, footer, watermark and page numbers** ("Page 1 of 10").
- **PDF → images** and **images → PDF**; **Export text** to Word (with headings) or plain text.
- **Reduce size** (only if photos can be made lighter) and **Protect with a password** (AES-256).
- **Properties** (title, author, language…), **PDF permissions** (lifted only with the owner password), **Clean** before sending, **Export / import comments**, **Check accessibility**.
- **History**: go back to an action, or reopen a version saved by a tool.
- **Protected PDF**: DrYAE asks for the password once, and the saved file stays protected with the same password and the same permissions.
- **Safe saving**: the file is first written aside, then put in its place.
- **Backup copy** of annotations every minute; if you close an annotated PDF without saving it, DrYAE warns you and offers to recover them the next time it opens.
- The pdf.js reader's comments, page organizing and merging, and signature checking are turned on.

**Safer downloads**
- **Every finished file is checked** on your PC: DrYAE reads its real type from its content. A program pretending to be a video or a song, a double extension ("film.mp4.exe") or a name reversed by an invisible character are spotted.
- A **fake file** is renamed to ".bloque" (it can no longer start with a double-click), a window offers to delete it, and "Open" asks for confirmation first. **Blocked**, **Suspicious** or **Checked** badges in the list.
- **Programs and archives** are scanned at the end by the Windows antivirus, and every file gets Windows' "comes from the Internet" mark (same warnings as with other browsers).
- Adjustable in the Settings (manager, and browser → Privacy and security).

**Browser and videos**
- **New menu**: three big buttons (New tab, New window, Private browsing), the "Your DrYAE" and "Tools and actions" groups, and Settings, Help and Quit at the bottom.
- **Wider video detection**: videos sent without the right type, HLS or DASH playlists without an extension or hidden in the address parameters.
- **Vimeo**: public videos download again without an account.
- On narrow videos (Shorts, TikTok…), the "Download this video" button shrinks to an icon and no longer hides the site's controls.
- **Translator**: when the service is saturated ("too many requests"), DrYAE automatically takes another route, then translation on the PC.
- Lighter **My library**: collapsible sections (they stay as you leave them) and "Show all" for long lists.

**My library** (formerly "My comics")
- **Recent documents**, reopened at the page where you stopped.
- **Search a word in my PDFs** (accents don't matter): the PDF, the page and the passage; a click opens it at the right page.
- **Images → PDF** in one click.
- Settings → **"Open PDFs from My library with"**: the PDF reader or the comic reader. "Read as a comic" in the PDF reader and 📄 "Read as a document" in the comic reader switch between them at the same page; DrYAE remembers the choice for each file.
- A word deleted from the "My library" search no longer comes back.

Only download, translate and save what you have the right to copy.

## 1.7.3

### 🇫🇷 Français

Un vrai lecteur de BD, de mangas et de livres : beaucoup plus de formats, une bibliothèque « Mes BD » avec les couvertures, et un confort de lecture complet. Le nouveau « Contrôle multimédia » commande les vidéos et les sons de tous vos onglets, avec sous-titres instantanés. Le Traducteur de scans traduit les chapitres page par page, lit en entier les bulles coupées des webtoons et efface le texte écrit sur le dessin.

**Mes BD (bibliothèque)**
- **Bibliothèque « Mes BD »**, dernière icône de la nouvelle barre latérale de droite : les BD, mangas et livres ouverts avec DrYAE et ceux des dossiers que vous ajoutez, rangés par série, avec leur couverture.
- **Continuer la lecture** : DrYAE retient la page où vous vous êtes arrêté ; lu, en cours, non lu ; recherche et filtres ; clic droit : marquer comme lu ou non lu, afficher dans le dossier, retirer.
- **Suivre une série** : sur la page d'une série d'un site, « Suivre cette série ». DrYAE vérifie la page toutes les 6 heures et signale les nouveaux chapitres (pastille sur l'icône « Mes BD » et notification).
- **Télécharger ce chapitre (.cbz)** depuis le panneau, pour la page affichée.
- Tout reste sur votre PC.

**Nouveaux formats**
- **.cbt**, **.tar**, **.tar.gz / .tgz**, **.bz2**, **.xz**, **.cab** ; **.lzh** et **.arj** avec 7-Zip complet (7z.exe et 7z.dll, licence GNU LGPL), désormais fourni avec DrYAE.
- **.epub** : les EPUB faits d'images s'ouvrent comme une BD ; les livres en texte s'ouvrent dans le nouveau **lecteur de livres** (taille du texte, police, couleurs clair / sépia / sombre, largeur, table des matières, position gardée ; les scripts des livres ne tournent jamais).
- **PDF lu comme une BD** : clic droit dans un PDF → « Lire comme une BD » (page par page, double page, sens manga…). Les PDF s'ouvrent toujours dans le lecteur PDF par défaut.
- **.tif / .tiff**, aussi les TIFF à plusieurs pages (décodeur UTIF.js, licence MIT).
- **Archives dans une archive** (une intégrale faite de chapitres en .cbz) et **dossiers de chapitres** : un chapitre par archive ou par dossier, avec une liste pour aller d'un chapitre à l'autre.
- **ComicInfo.xml** lu : nom de la série, numéro, et sens de lecture manga choisi tout seul.
- **.cba / .ace** : format fermé, non pris en charge ; DrYAE explique comment le convertir en .cbz.
- « Ouvrir avec DrYAE » propose aussi ces formats. Les .zip, .rar et .7z sont seulement proposés dans « Ouvrir avec », jamais choisis par défaut.

**Confort de lecture**
- **Nouvelle présentation du lecteur** : une barre légère (chapitre, « Affichage » et « Sens » dans de petites fenêtres qui glissent, petit bouton ▶ du défilement auto et sa vitesse, marque-page, loupe, plein écran), boutons « Précédent » et « Suivant » (chapitre ou tome), fin de chapitre et bouton rond pour remonter. Le fond suit le thème de DrYAE.
- **Paramètres de BD** (touche P, ou en haut de « Mes BD ») : une fenêtre au fond de verre dépoli au-dessus de la page, avec 5 onglets — Mise en page (affichage, sens, barre du lecteur cachée ou affichée, barre de progression), Taille des pages, Image (luminosité, contraste, couleurs, lumière chaude, inverser), Raccourcis (chaque touche se change) et Comportement (chapitre suivant tout seul, tourner les pages d'un clic ou à la molette, double-clic). Les réglages sont gardés.
- **Barre de progression** en mode page par page ou deux pages : fine pendant la lecture, elle grossit au passage de la souris (une case par page, de 1 au nombre de pages) ; en gardant la souris sur une case, un aperçu de la page s'affiche. Les miniatures restent sur la touche T.
- **Chapitre suivant** : à la fin d'un fichier, le fichier suivant du dossier s'ouvre tout seul après quelques secondes (Échap pour rester).
- **Double page intelligente** : la couverture seule, les pages déjà doubles seules.
- **Espace intelligent** : descend d'un écran, puis passe à la page suivante.
- **Loupe** (touche Z), **défilement automatique** pour les webtoons (touche Q, + et − pour la vitesse), **plein écran sans barre** (touche F), **marque-pages** (touche B).

**Contrôle multimédia (nouvelle extension, remplace « Image dans l'image »)**
- Dès qu'un onglet a une vidéo ou un son, un bouton apparaît dans la barre. Une carte par onglet, comme dans Chrome : image, site, titre, artiste, gros bouton lecture / pause, reculer / avancer de 10 s, barre de progression, morceau précédent / suivant (quand le site les propose), et détacher la vidéo dans une petite fenêtre. Clic sur le titre : on va à l'onglet.
- **Image de la vidéo** : un bouton enregistre l'image de la vidéo à l'instant affiché (dans Images › DrYAE, et copiée).
- **Sur tous les sites** : aussi les lecteurs intégrés dans un cadre d'un autre site, les flux en direct et les lecteurs sans boutons du navigateur.
- **Sous-titres instantanés** et **Traduction instantanée** (avec le choix de la langue), pour toutes les vidéos : les paroles s'affichent dans une bande sous la vidéo. Elles viennent des sous-titres de la vidéo ; sans sous-titres, **la voix est reconnue sur votre PC** (modèle Whisper « tiny », licence MIT, environ 45 Mo téléchargés une seule fois ; le son n'est jamais envoyé). Taille et fond des sous-titres dans les paramètres.
- **Sur YouTube (vidéos et Shorts)**, DrYAE demande à YouTube ses propres sous-titres, traduits dans la langue choisie : la traduction arrive tout de suite et suit la voix, sans toucher au bouton sous-titres de YouTube. En changeant de vidéo, l'ancien texte disparaît tout de suite.
- Quand les sous-titres s'écrivent mot par mot, la traduction reste affichée pendant que la phrase continue.
- **Reconnaissance de la voix** au choix dans les paramètres : « Rapide » (45 Mo) ou « Précise » (Whisper « base », 95 Mo, se trompe moins). Sans sous-titres, le texte arrive avec quelques secondes de retard : c'est le temps d'écouter la phrase.

**Traducteur de scans**
- **Page par page** : sur un chapitre, DrYAE traduit d'abord la page que vous lisez, puis celles d'en dessous une par une, puis celles du dessus ; « Page 3 sur 27 » montre où il en est. Une page trop longue à lire est réessayée à la fin.
- **Les bonnes images** : seules les pages du chapitre (la « colonne de lecture ») sont traduites d'abord ; une image à part (marge, bas de page) l'est ensuite, sauf si ce sont les crédits d'une équipe. Une page de galerie n'est pas traduite toute seule. Les pages pas encore chargées sont prises à leur vraie adresse, et les pages affichées comme fond ou dessinées dans un « canvas » sont trouvées aussi.
- **Webtoons** : une bulle coupée entre deux morceaux est lue et traduite en entier, et la traduction est préparée plus loin à l'avance.
- **Texte écrit sur le dessin** (cris, bruitages, panneaux) : les lettres sont effacées et le dessin refait dessous, sur votre PC, aussi dans les fichiers enregistrés (réglage « Effacer le texte écrit sur le dessin »).
- **Bouton « Traduire cette image »** au passage de la souris sur une image pas encore traduite.
- **Zone** (Ctrl+Maj+S) : la bulle est traduite en entier, même si le rectangle la coupe.
- **Messages clairs** (site qui bloque ses images, format non pris en charge, texte illisible…) et, quand il n'y a aucune image, deux boutons : « Traduire une zone » et « Signaler ».
- **Dossier d'images** en plus du .cbz et du PDF : « page 001.jpg », « page 002.jpg »…

**Mots de passe dans la barre latérale**
- Une icône clé : recherche, filtre « Tout » / « Alertes » (faibles, utilisés sur plusieurs sites ou trouvés dans une fuite), une carte par mot de passe (site, nom d'utilisateur, mot de passe masqué avec copier et afficher, bouton « Modifier ») et un menu ⋯ (ajouter, importer un fichier CSV, exporter, vérifier, options). Afficher ou copier un mot de passe demande Windows Hello s'il est activé.

**Barre latérale à droite (comme Firefox)**
- Une barre d'icônes toujours visible tout à droite : Favoris, Historique, Espaces de travail, Collections, Hors ligne, Notes, Mots de passe, et Mes BD en dernier. Le bouton « Panneau latéral » de la barre d'outils disparaît (le traducteur reste dans la barre d'outils).
- Favoris : recherche, « Barre personnelle » et « Autres marque-pages » en dossiers. Historique : recherche, groupé par jour, tri par date, site, date et site, date de visite ou pages les plus visitées.
- « Autres marque-pages » tout à droite de la barre des favoris.

**Lumières tamisées**
- Le bouton de la barre éteint ou rallume en 1 clic ; 2 clics ouvrent les réglages (opacité, couleur, mode nuit, vidéo…). Le gros bouton du panneau disparaît.
- Le voile suit maintenant la taille de la fenêtre (fenêtre réduite, agrandie, plein écran) : plus besoin d'éteindre et de rallumer.

**Signalements**
- Un problème détecté par DrYAE arrive avec une description déjà écrite (ce que DrYAE a vu, quand, sur quel site) et trois petites questions à compléter.

Ne téléchargez que ce que vous avez le droit de copier.

### 🇬🇧 English

A real reader for comics, manga and books: many more formats, a "My comics" library with covers, and full reading comfort. The new "Media control" commands the videos and sounds of all your tabs, with live captions. The Scan translator translates chapters page by page, reads webtoon bubbles cut in two as a whole and erases text written on the artwork.

**My comics (library)**
- **"My comics" library**, last icon of the new side bar on the right: comics, manga and books opened with DrYAE and those in the folders you add, sorted by series, with their cover.
- **Continue reading**: DrYAE remembers the page where you stopped; read, in progress, unread; search and filters; right-click: mark as read or unread, show in folder, remove.
- **Follow a series**: on a series page of a site, "Follow this series". DrYAE checks the page every 6 hours and tells you about new chapters (badge on the "My comics" icon and notification).
- **Download this chapter (.cbz)** from the panel, for the page shown.
- Everything stays on your PC.

**New formats**
- **.cbt**, **.tar**, **.tar.gz / .tgz**, **.bz2**, **.xz**, **.cab**; **.lzh** and **.arj** with full 7-Zip (7z.exe and 7z.dll, GNU LGPL license), now included with DrYAE.
- **.epub**: EPUBs made of pictures open as a comic; text books open in the new **book reader** (text size, font, light / sepia / dark colours, width, table of contents, position kept; book scripts never run).
- **PDF read as a comic**: right-click in a PDF → "Read as a comic" (page by page, double page, manga direction…). PDFs still open in the PDF reader by default.
- **.tif / .tiff**, multi-page TIFFs too (UTIF.js decoder, MIT license).
- **Archives inside an archive** (a complete edition made of .cbz chapters) and **chapter folders**: one chapter per archive or folder, with a list to go from one chapter to another.
- **ComicInfo.xml** read: series name, number, and manga reading direction chosen automatically.
- **.cba / .ace**: closed format, not supported; DrYAE explains how to convert it to .cbz.
- "Open with DrYAE" also offers these formats. .zip, .rar and .7z are only offered in "Open with", never chosen by default.

**Reading comfort**
- **New reader layout**: a light bar (chapter, "Display" and "Direction" in small sliding windows, small ▶ auto-scroll button and its speed, bookmark, magnifier, full screen), "Previous" and "Next" buttons (chapter or volume), end of chapter and a round back-to-top button. The background follows DrYAE's theme.
- **Comic settings** (P key, or at the top of "My comics"): a frosted-glass window over the page with 5 tabs — Page layout (display, direction, reader bar hidden or shown, progress bar), Page size, Image (brightness, contrast, colours, warm light, invert), Shortcuts (every key can be changed) and Behaviour (next chapter automatically, turn pages with a click or the mouse wheel, double-click). Settings are kept.
- **Progress bar** in single or double page mode: thin while reading, it grows when the mouse passes over it (one box per page, from 1 to the number of pages); keep the mouse on a box to see a preview of the page. Thumbnails stay on the T key.
- **Next chapter**: at the end of a file, the next file of the folder opens by itself after a few seconds (Esc to stay).
- **Smart double page**: the cover alone, pages that are already double alone.
- **Smart Space**: scrolls down one screen, then goes to the next page.
- **Magnifier** (Z key), **auto-scroll** for webtoons (Q key, + and − for speed), **clean full screen** (F key), **bookmarks** (B key).

**Media control (new extension, replaces "Picture in picture")**
- As soon as a tab has a video or a sound, a button appears in the toolbar. One card per tab, as in Chrome: picture, site, title, artist, big play / pause button, back / forward 10 s, progress bar, previous / next track (when the site offers them), and detach the video into a small window. Click the title to go to the tab.
- **Video picture**: a button saves the video's picture at the moment shown (in Pictures › DrYAE, and copied).
- **On every site**: also players embedded in a frame from another site, live streams and players without the browser's buttons.
- **Live captions** and **Live translate** (with the choice of language), for all videos: the words show in a band under the video. They come from the video's subtitles; without subtitles, **the voice is recognised on your PC** (Whisper "tiny" model, MIT license, about 45 MB downloaded only once; the sound is never sent). Caption size and background in the settings.
- **On YouTube (videos and Shorts)**, DrYAE asks YouTube for its own subtitles, translated into the chosen language: the translation comes at once and follows the voice, without touching YouTube's subtitles button. When you change video, the old text goes away at once.
- When subtitles are written word by word, the translation stays on screen while the sentence goes on.
- **Speech recognition** to choose in the settings: "Fast" (45 MB) or "Accurate" (Whisper "base", 95 MB, fewer mistakes). Without subtitles, the text comes a few seconds late: that is the time needed to hear the sentence.

**Scan translator**
- **Page by page**: on a chapter, DrYAE first translates the page you are reading, then the ones below one by one, then the ones above; "Page 3 of 27" shows where it is. A page that takes too long is tried again at the end.
- **The right pictures**: only the chapter's pages (the "reading column") are translated first; a separate picture (margin, bottom of the page) comes next, unless it shows a team's credits. A gallery page is not translated by itself. Pages not loaded yet are taken from their real address, and pages shown as a background or drawn in a "canvas" are found too.
- **Webtoons**: a bubble cut between two pieces is read and translated as a whole, and the translation is prepared further ahead.
- **Text written on the artwork** (shouts, sound effects, signs): the letters are erased and the drawing rebuilt underneath, on your PC, also in saved files ("Erase text written on the artwork" setting).
- **"Translate this image" button** when the mouse passes over a picture not translated yet.
- **Area** (Ctrl+Shift+S): the bubble is translated as a whole, even if the rectangle cuts it.
- **Clear messages** (site blocking its pictures, unsupported format, unreadable text…) and, when there is no picture at all, two buttons: "Translate an area" and "Report".
- **Image folder** besides .cbz and PDF: "page 001.jpg", "page 002.jpg"…

**Passwords in the side bar**
- A key icon: search, "All" / "Alerts" filter (weak, used on several sites or found in a leak), one card per password (site, username, hidden password with copy and show, "Edit" button) and a ⋯ menu (add, import a CSV file, export, check, options). Showing or copying a password asks for Windows Hello if it is turned on.

**Side bar on the right (as in Firefox)**
- A bar of icons always visible at the far right: Bookmarks, History, Workspaces, Collections, Offline, Notes, Passwords, and My comics last. The "Side panel" toolbar button is gone (the translator stays in the toolbar).
- Bookmarks: search, "Bookmarks toolbar" and "Other bookmarks" as folders. History: search, grouped by day, sorted by date, site, date and site, visit date or most visited pages.
- "Other bookmarks" at the far right of the bookmarks bar.

**Dimmed lights**
- The toolbar button dims or restores in 1 click; 2 clicks open the settings (opacity, colour, night mode, video…). The big button in the panel is gone.
- The veil now follows the window size (smaller window, bigger window, full screen): no need to turn it off and on again.

**Reports**
- A problem detected by DrYAE comes with a description already written (what DrYAE saw, when, on which site) and three short questions to fill in.

Only download what you have the right to copy.

## 1.7.2

### 🇫🇷 Français

Un traducteur de scans entièrement sur votre PC, plus rapide et plus juste : DrYAE ne se fige plus pendant la lecture des bulles, lit mieux les pages difficiles, traduit dans un français plus naturel et écrit le texte proprement dans les bulles, à l'écran comme dans les fichiers enregistrés. Le navigateur reçoit aussi une nouvelle page d'accueil, des thèmes, et le bouton « Télécharger cette vidéo » devient plus discret.

**Traducteur de scans — traduction**
- **100 % sur votre PC** : les scans sont toujours traduits sur l'ordinateur (rien n'est envoyé), même si un autre traducteur est choisi pour les pages web. Un petit cadenas 🔒 le rappelle dans la barre du traducteur.
- **Tutoiement** : nouveau réglage « Tutoyer dans les scans » (activé par défaut, Paramètres → Traducteur de scans). Vers le français, les personnages se disent « tu » quand l'anglais parle à une seule personne (« Tu es fou ! Attends-moi ! », « Où vas-tu ? ») ; « vous » est gardé pour un groupe.
- **Honorifiques japonais traduits** dans les scans anglais : « -SAN », « -KUN », « -CHAN » retirés, « ONII-CHAN » → grand frère, « SENSEI » → professeur, « -SAMA » → seigneur.
- **Notes du traducteur traduites** : les « NB : », « N.B. », « T/N : », « TL NOTE » hors des bulles sont toujours traduites ; les crédits des équipes, les adresses de sites et de Discord restent en original.
- **Prénoms et mots de jeu gardés** : les noms des personnages déjà vus souvent dans la série ne sont plus traduits (Will, Hope, May…), ni les mots de jeu comme MANA, HP, XP ou PNJ.
- **Lexique pris en compte tout de suite** : un mot ajouté ou changé s'applique aussi aux pages déjà traduites.
- **Plus de mots anglais oubliés** dans la traduction (« Au taux THIS », « YOUR sens ») : les petits mots courants (THIS, THAT, WHAT, YOUR…) sont toujours traduits, même s'ils avaient été ajoutés par erreur au lexique ou à « Ne jamais traduire ».
- **« MANA »** n'est plus lu « MANIA » (« manie ») ni « MANG » dans le lettrage des BD.
- **Mots coupés en fin de ligne ou écrits à la verticale** recollés même quand le tiret est mal lu (« SPIRI2 TUAL » → SPIRITUAL, « TENTA- CLE » → TENTACLE, « DETONA-TION » → DETONATION, « MANIPU= ELATION » ou « MANIPU ELATION » → MANIPULATION, « EXCI » + « TATION » lus à part → EXCITATION) ; « SOME'MANA » → SOME MANA.
- **Mots anglais restés dans la traduction** (« THIS La forme est plus dure », « WHAT est arrivé », « TE DIDN'T SUPERVISION ») : les petits mots courants ne sont plus jamais pris pour des noms de personnages ; DrYAE repère un mot anglais resté et retraduit la bulle autrement (phrase par phrase), puis garde la meilleure version. Les pages déjà traduites avec ce défaut sont retraduites automatiquement.
- « ILL END IT HERE » est lu « I'LL END IT HERE ».

**Traducteur de scans — lecture des bulles**
- **DrYAE ne se fige plus** : la lecture des bulles se fait à part, le navigateur reste fluide. « Arrêter » arrête vraiment le travail en cours.
- **Moins de mémoire** : les webtoons très longs sont lus par morceaux, la mémoire est libérée au fil des pages.
- **Texte blanc sur fond noir** mieux lu, **texte penché** redressé, **deux bulles collées** (« HEY, DANTON. ») séparées.
- **Ordre de lecture** : DrYAE repère les cases et lit case par case ; une double page est coupée en deux.
- **Plus de mots jetés** : « STARE », « STEP », « NOD » sont traduits (ce ne sont pas des bruitages) ; points de suspension et points d'exclamation mieux gardés.
- **Japonais** : les petits caractères de lecture à côté des kanji ne se collent plus au mot ; les cris courts en katakana restent tels quels.
- **Deux colonnes dans une même bulle** lues chacune à son tour (avant : mélangées ligne par ligne, « ASCENSION IS CERYOUR SPEED »).
- **Titres tournés d'un quart de tour** (texte écrit de haut en bas ou de bas en haut sur une double page) lus.
- **Très grandes lettres** (noms d'attaque, titres) trouvées et lues.
- Un grand cri sur le dessin et un petit cadre de texte voisin ne sont plus mélangés.

**Traducteur de scans — écriture dans la bulle**
- **Gomme de la bonne couleur** : la couleur est prise autour du texte, sans les lettres ; plus de rectangle sombre ou gris, ni de blanc pur sur une bulle crème ou grise, même dans les petites bulles bien remplies.
- **Le français tient dans la bulle** : d'abord toute la bulle, puis une taille plus petite, et un mot est coupé à une syllabe (« main-tenant ») seulement si le texte deviendrait trop petit. L'arabe s'écrit de droite à gauche.
- **Plusieurs bulles dans une case** : le texte d'une bulle ne passe plus sur celui de sa voisine.
- **PDF et .cbz identiques à l'écran** : même place, même taille, mêmes coupures que ce que vous voyez.
- **Webtoons très longs dans le PDF / .cbz** : les images trop hautes sont coupées en plusieurs pages, entre deux bulles (avant, elles manquaient dans le fichier).
- **Plus de voile blanc ou gris sur le dessin** : le texte hors des bulles est effacé ligne par ligne, et la traduction s'écrit avec un contour au lieu d'un grand rectangle (à l'écran comme dans le PDF / .cbz).

**Aider à améliorer DrYAE (avec votre accord)**
- **Revenir à une version précédente** : en cas de problème après une mise à jour, Paramètres → À propos de DrYAE → « Revenir à une version précédente… », choisissez la version : elle est téléchargée puis installée au redémarrage, avec vos réglages et vos données. La version quittée n'est plus proposée (sauf si elle est republiée).
- **Nouveau : Signalements** (menu ☰ → Signalements, ou **Alt+Maj+I**). Les problèmes rencontrés par DrYAE (erreurs, téléchargements qui échouent) et les traductions de scans signalées sont gardés sur votre PC, **même sans internet**, avec la date. L'icône du menu devient **rouge** quand un problème attend d'être envoyé.
  - Des **phrases prêtes** pour écrire vite (« Le téléchargement ne démarre pas », « Un mot est resté en anglais »…), la **section** (Téléchargements, Navigateur, Torrents, Traducteur de scans…) et le type (bug, mauvaise traduction, idée).
  - Vous choisissez de joindre ou non **l'adresse de la page** et **une capture d'écran**, et vous voyez tout le rapport technique avant l'envoi (sans mots de passe ni historique).
  - **Valider et envoyer** ouvre la page GitHub déjà remplie (si le rapport est long, il est raccourci et le rapport complet est copié : Ctrl+V) ; hors connexion, le signalement attend et DrYAE propose de l'envoyer au retour d'internet. **Rien ne part tout seul.**
  - **Suivi** : DrYAE retrouve vos signalements sur GitHub et affiche leur état, les **réponses** et « **Corrigé dans la version…** ». Si le même problème est déjà signalé, il propose d'**ajouter votre cas**.
  - Le bouton « Signaler un problème » du gestionnaire utilise la même page (plus besoin de joindre un fichier).
- **« Signaler cette traduction »** dans la fenêtre « Corriger la bulle » : gardé dans Signalements avec le texte lu et la traduction (jamais l'image ni l'adresse de la page).
- **Lexique plus discret** : « Ajouter au lexique » est maintenant un petit lien. Si le mot ajouté n'est qu'un mot mal lu (« MANIA » → « MANA »), DrYAE conseille de corriger plutôt le « Texte lu ».

**Nouvelle page d'accueil et thèmes**
- **Page d'accueil refaite**, comme un navigateur habituel : logo, grande barre de recherche (avec le moteur choisi), une ligne de raccourcis ronds avec l'icône des sites et « + Ajouter ». Clic droit sur un raccourci : ouvrir dans un nouvel onglet, modifier, retirer ; glissez-les pour les ranger. Vos favoris deviennent vos premiers raccourcis.
- **« Personnaliser »** (en bas à droite) ouvre un panneau : clair, sombre ou comme l'appareil, couleurs, fond d'écran (uni, dégradés ou votre image), raccourcis et nombre de lignes, sites les plus visités (désactivés par défaut), widgets, carte des nouveautés, logo.
- **Widgets** (au choix) : un minuteur (concentration / pause) et une liste de tâches.
- **Carte des nouveautés** après une mise à jour, qu'on peut fermer.
- **Navigation privée** : la page d'accueil le rappelle, sans raccourcis ajoutés ni sites visités.
- **Thèmes** : le menu « Extensions » devient « Extensions et thèmes ». La vue Thèmes propose 8 thèmes de DrYAE (Aube, Braise, Prune, Océan, Forêt, Lagon, Graphite…) et les thèmes installés depuis le Chrome Web Store (« Explorer les thèmes ») : ils colorent tout DrYAE et le fond de la page d'accueil. « Revenir au thème par défaut » en un clic.

**Navigateur**
- **Au démarrage, la page d'accueil** : DrYAE n'ouvre plus vos anciens onglets après « Quitter ». Pour les retrouver, choisissez « Reprendre là où je m'étais arrêté » dans Paramètres → Au démarrage. Si vous l'aviez choisi vous-même, rien ne change. La taille et la place de la fenêtre sont toujours gardées.
- **Enregistrer en .cbz ou PDF « la traduction »** : les pages pas encore traduites à l'écran (pas encore atteintes en lisant) sont traduites au moment d'enregistrer. Avant, seules les pages déjà lues étaient traduites (« 34 pages, dont 10 traduites »).
- **Bouton « Télécharger cette vidéo » transparent** sur tous les sites ; il s'affiche en entier au survol.
- **Pièces jointes de messagerie** (Gmail…) : le téléchargement ne démarrait pas sur les sites qui gardent beaucoup de cookies ; c'est corrigé. Et si DrYAE ne peut pas reprendre un téléchargement qui demande la session du site, le navigateur le termine lui-même, dans votre dossier de téléchargements.
- **Réseaux sociaux (X / Twitter…)** : le bouton ne passe plus sous la barre du haut du site, et télécharge la vidéo de la publication (avant : l'adresse du fil d'actualité partait au téléchargement).

Ne téléchargez que ce que vous avez le droit de copier.

### 🇬🇧 English

An image text translator that runs entirely on your PC, faster and more accurate: DrYAE no longer freezes while reading speech bubbles, reads difficult pages better, translates into more natural French, and writes the text neatly in the bubbles, on screen and in saved files alike. The browser also gets a new home page and themes, and the "Download this video" button becomes more discreet.

**Image text translator — translation**
- **100% on your PC**: scans are always translated on the computer (nothing is sent), even if another translator is chosen for web pages. A small padlock 🔒 in the translator bar says so.
- **Informal "tu"**: new setting "Informal “tu” in scans" (on by default, Settings → Image text translator). Into French, characters say "tu" when the English speaks to one person; "vous" is kept for a group.
- **Japanese honorifics translated** in English scans: "-SAN", "-KUN", "-CHAN" removed, "ONII-CHAN" → big brother, "SENSEI" → teacher, "-SAMA" → lord.
- **Translator notes translated**: "NB:", "N.B.", "T/N:", "TL NOTE" outside the bubbles are always translated; team credits and website or Discord addresses stay as they are.
- **First names and game words kept**: names of characters already seen often in the series are no longer translated (Will, Hope, May…), nor game words such as MANA, HP, XP or NPC.
- **Glossary applied right away**: a word added or changed also applies to pages already translated.
- **No more English words left behind** in the translation: common little words (THIS, THAT, WHAT, YOUR…) are always translated, even if they had been added by mistake to the glossary or to "Never translate".
- **"MANA"** is no longer read as "MANIA" or "MANG" in comic lettering.
- **Words split at the end of a line or written vertically** are joined back even when the hyphen is misread ("SPIRI2 TUAL" → SPIRITUAL, "TENTA- CLE" → TENTACLE, "DETONA-TION" → DETONATION, "MANIPU= ELATION" or "MANIPU ELATION" → MANIPULATION, "EXCI" + "TATION" read apart → EXCITATION); "SOME'MANA" → SOME MANA.
- **English words left in the translation** ("THIS La forme est plus dure", "WHAT est arrivé", "TE DIDN'T SUPERVISION"): common little words are never taken for character names anymore; DrYAE spots an English word left over and translates the bubble again another way (sentence by sentence), then keeps the best version. Pages already translated with this problem are translated again automatically.
- "ILL END IT HERE" is read as "I'LL END IT HERE".

**Image text translator — reading the bubbles**
- **No more freezing**: bubbles are read separately, the browser stays smooth. "Stop" really stops the work in progress.
- **Less memory**: very long webtoons are read in pieces, memory is freed page after page.
- **White text on black** read better, **slanted text** straightened, **two touching bubbles** ("HEY, DANTON.") kept apart.
- **Reading order**: DrYAE finds the panels and reads panel by panel; a double page is split in two.
- **Fewer words thrown away**: "STARE", "STEP", "NOD" are translated (they are not sound effects); ellipses and exclamation marks kept better.
- **Japanese**: small reading characters next to kanji no longer stick to the word; short katakana cries stay as they are.
- **Two columns in one bubble** are read one after the other (before: mixed line by line).
- **Titles turned a quarter turn** (text written top to bottom or bottom to top on a double page) are read.
- **Very large letters** (attack names, titles) are found and read.
- A big shout over the drawing and a small nearby text box are no longer mixed together.

**Image text translator — writing in the bubble**
- **Eraser of the right colour**: the colour is taken around the text, without the letters; no more dark or grey rectangle, nor pure white on a cream or grey bubble, even in small, well-filled bubbles.
- **French fits in the bubble**: first the whole bubble, then a smaller size, and a word is split at a syllable ("main-tenant") only if the text would become too small. Arabic is written right to left.
- **Several bubbles in one panel**: the text of one bubble no longer runs over its neighbour's.
- **PDF and .cbz identical to the screen**: same place, same size, same line breaks as what you see.
- **Very long webtoons in the PDF / .cbz**: images that are too tall are split into several pages, between two bubbles (before, they were missing from the file).
- **No more white or grey veil over the drawing**: text outside the bubbles is erased line by line, and the translation is written with an outline instead of a big rectangle (on screen and in the PDF / .cbz).

**Help improve DrYAE (with your consent)**
- **Go back to a previous version**: if something goes wrong after an update, Settings → About DrYAE → "Go back to a previous version…", choose the version: it is downloaded, then installed when DrYAE restarts, with your settings and data. The version you leave is no longer offered (unless it is published again).
- **New: Reports** (☰ menu → Reports, or **Alt+Shift+I**). Problems DrYAE runs into (errors, failed downloads) and reported scan translations are kept on your PC, **even without internet**, with the date. The menu icon turns **red** when a problem is waiting to be sent.
  - **Ready-made sentences** to write quickly ("The download doesn't start", "A word stayed in English"…), the **section** (Downloads, Browser, Torrents, Image text translator…) and the type (bug, wrong translation, idea).
  - You choose whether to attach **the page address** and **a screenshot**, and you see the whole technical report before sending (no passwords or history).
  - **Confirm and send** opens the pre-filled GitHub page (a long report is shortened and the full report is copied: Ctrl+V); offline, the report waits and DrYAE offers to send it when the internet is back. **Nothing is sent on its own.**
  - **Follow-up**: DrYAE finds your reports on GitHub and shows their status, the **replies** and "**Fixed in version…**". If the same problem is already reported, it offers to **add your case**.
  - The manager's "Report a problem" button uses the same page (no need to attach a file anymore).
- **"Report this translation"** in the "Fix the bubble" window: kept in Reports with the text read and the translation (never the image or the page address).
- **Quieter glossary**: "Add to glossary" is now a small link. If the word added is just a misread word ("MANIA" → "MANA"), DrYAE suggests correcting the "Text read" instead.

**New home page and themes**
- **Home page redone**, like a usual browser: logo, big search bar (with the chosen engine), one row of round shortcuts with site icons and "+ Add". Right-click a shortcut: open in a new tab, edit, remove; drag them to reorder. Your bookmarks become your first shortcuts.
- **"Customize"** (bottom right) opens a panel: light, dark or same as the device, colours, wallpaper (plain, gradients or your own image), shortcuts and number of rows, most visited sites (off by default), widgets, what's new card, logo.
- **Widgets** (optional): a timer (focus / break) and a task list.
- **What's new card** after an update, which can be closed.
- **Private browsing**: the home page says so, with no added shortcuts or visited sites.
- **Themes**: the "Extensions" menu becomes "Extensions and themes". The Themes view offers 8 DrYAE themes and themes installed from the Chrome Web Store ("Explore themes"): they colour all of DrYAE and the home page background. "Back to the default theme" in one click.

**Browser**
- **The home page at startup**: DrYAE no longer reopens your old tabs after "Quit". To get them back, choose "Continue where I left off" in Settings → On startup. If you had chosen it yourself, nothing changes. The window's size and position are still remembered.
- **Saving "the translation" as .cbz or PDF**: pages not yet translated on screen (not reached yet while reading) are translated when saving. Before, only pages already read were translated ("34 pages, 10 of them translated").
- **Transparent "Download this video" button** on every site; it shows fully when you hover over it.
- **Email attachments** (Gmail…): the download didn't start on sites that keep many cookies; this is fixed. And if DrYAE can't take over a download that needs the site's session, the browser finishes it itself, in your downloads folder.
- **Social networks (X / Twitter…)**: the button no longer goes under the site's top bar, and it downloads the video of the post (before: the address of the news feed was sent to the download).

Only download what you have the right to copy.

## 1.7.1

### 🇫🇷 Français

Des téléchargements plus rapides (torrents et mode turbo), un traducteur de scans qui s'adapte à la page (BD, mangas, romans), des dossiers à votre choix et des onglets qui se déplacent à la souris comme dans les autres navigateurs.

**Téléchargements plus rapides**
- **Mode turbo** : bouton ⚡ Turbo sous la vitesse du gestionnaire. Pendant vos téléchargements, OneDrive est mis en pause et Windows Update arrêté (Windows demande votre accord) ; tout revient tout seul à la fin. Réglages : Paramètres → Vitesse & réseau → Mode turbo.
- **Dossier de chaque catégorie** (Paramètres → Général) et **dossier du moment** : la case « Utiliser ce dossier pour les prochains téléchargements » sous « Enregistrer dans » envoie tout dans ce dossier jusqu'à ce que vous la décochiez.
- **Porte ouverte sur la box** : DrYAE ouvre tout seul le port des torrents sur votre box (UPnP ou NAT-PMP) et le referme en quittant. Les autres personnes peuvent alors venir vers vous, et non plus seulement l'inverse. Le port est choisi une fois et gardé.
- **Voyant « Connexion entrante »** (Paramètres → Torrents) : ouverte, fermée par la box, fermée par le pare-feu de Windows (bouton « Autoriser dans le pare-feu Windows », avec l'accord de Windows), ou adresse partagée par le fournisseur d'internet (CGNAT), avec l'explication.
- **Plus de pairs** : jusqu'à 150 par torrent (au lieu de 55), et DrYAE continue d'en chercher tant que la vitesse reste basse.
- **File d'attente des torrents** : 3 torrents actifs en même temps (réglable) ; le plus avancé passe en premier, et un torrent bloqué depuis 3 minutes laisse sa place. Les autres téléchargements ne sont plus ralentis par les torrents.
- **Nouvelle fenêtre d'ajout d'un torrent**, la même dans le gestionnaire et dans le navigateur : réglages à gauche, fichiers à droite. « Enregistrer dans » propose le dossier Torrents par défaut, le dossier de chaque catégorie ou « Parcourir », avec la place libre sur le disque ; « Se souvenir du dernier dossier choisi ». Options : démarrer ou non, en haut de la file d'attente, lecture pendant le téléchargement, premiers et derniers morceaux d'abord, partage une fois terminé, planification. Fichiers en arbre avec dossiers dépliables, cases par dossier et filtre. Informations : date de création, commentaire, empreinte, et « Enregistrer le fichier .torrent sous… ». « Ne plus afficher » ajoute les torrents suivants tout de suite (réglable dans Paramètres → Torrents).
- **DrYAE application torrent par défaut** : les liens magnet et les fichiers .torrent ouverts depuis un autre navigateur ou l'Explorateur s'ouvrent dans DrYAE, avec sa fenêtre d'ajout (Paramètres du navigateur → « Application torrent par défaut », ou Paramètres → Torrents ; Windows demande de confirmer).
- **Images et BD de l'ordinateur** : les photos (.jpg, .png, .webp…) et les BD (.cbz, .cbr, .cb7) s'ouvrent dans la visionneuse de DrYAE, avec les autres images du même dossier, une image à la fois, et les lumières tamisées ; DrYAE est aussi proposé dans « Ouvrir avec ».

**Traducteur de scans**
- **Fenêtre du traducteur simplifiée** : un bouton .cbz et un bouton PDF, avec le choix « la traduction » ou « l'original » ; barre plus discrète ; deux bulles collées côte à côte ne sont plus mélangées ; page de crédits reconnue même en petits morceaux ; « WHAT'S THIIIS » et « (~10 MILLION YEN) » mieux lus ; plus jamais de codes « <0xC3><0x87> » dans une bulle, même pour les pages déjà traduites.
- **La traduction IA (Gemini) est retirée** : elle ne donnait pas de bons résultats. Une clé enregistrée est effacée de votre PC.
- **S'adapte à la page** : bulles de BD et de mangas comme avant ; texte de livre ou de roman coupé en paragraphes, traduit en entier et réécrit comme un paragraphe ; légendes et titres à part ; tableaux de noms laissés tels quels.
- **Lecture plus juste** : minuscules dans les bulles en majuscules, lettres H et U mieux reconnues, chiffres mieux lus, ponctuation gardée, page de crédits reconnue.
- **Lexique** : mots entiers seulement (« HERE » → « ICI » ne transforme plus THERE en « TICI »), majuscules ignorées ; nouvelle page **Paramètres → Lexique des scans** (recherche, modification, suppression de plusieurs mots, mots courants signalés) ; avertissement avant d'ajouter un mot courant.
- **Traduction sur le PC** : les lettres que le modèle ne connaît pas s'affichaient en codes (« <0xC3><0x87>A » au lieu de « ÇA ») : corrigé. La paire déjà installée affiche « Installée ✓ ».
- **Enregistrer l'original** (.cbz ou PDF) : les pages dans leur langue d'origine, sans traduction. Les PDF ont maintenant une page par image, à la bonne taille (plus de page blanche entre deux pages).
- **Enregistrer un chapitre lu en ligne** : toutes les pages du chapitre sont enregistrées, en lecture verticale comme en lecture page par page, même quand les images viennent d'un autre serveur que le site ; le logo et les bannières du site sont laissés de côté.
- Barre du traducteur transparente (pleine quand la souris passe dessus) ; une bulle ne s'étale plus sur le texte d'une autre.

**Navigateur**
- **Menu ⋮ raccourci** pour les petits écrans : Profils en tête ; onglet privé et conteneurs au clic droit sur « + » ; recherche dans les onglets avec la loupe de la barre d'onglets ; mode téléphone dans Outils supplémentaires ; ouvrir une BD dans Paramètres → Traducteur de scans ; le reste avec Ctrl+K.
- **Déplacer un onglet à la souris** : l'onglet se soulève et suit la souris ; sorti de la barre, une vignette de la page le suit ; lâché sur une autre fenêtre DrYAE, il y passe (la barre montre où) ; lâché ailleurs, même sur un 2e écran, il ouvre une nouvelle fenêtre ; seul onglet d'une fenêtre : toute la fenêtre suit. Échap annule.
- **Lumières tamisées** : la page suivante est sombre dès le début du chargement (plus d'éblouissement), et les lumières, la protection des yeux et le mode nuit marchent aussi sur les fichiers de l'ordinateur (PDF, texte, BD), même sans internet.
- **Connexion avec Google refusée** dans le navigateur intégré (Google bloque volontairement ces connexions) : DrYAE le repère et propose d'ouvrir le site dans Chrome ou de se connecter par e-mail, au lieu de recharger la page sans fin.
- **Traduire la page** : les très longs paragraphes (romans en ligne) sont traduits.
- **PDF ouvert depuis l'ordinateur** : il s'ouvre dans la fenêtre du navigateur utilisée en dernier ; fermer le dernier onglet ferme la fenêtre, comme dans un navigateur normal : tous les onglets sont vraiment fermés (plus de son en arrière-plan), DrYAE reste près de l'heure pour finir les téléchargements, et se rouvre ensuite sur l'écran de démarrage choisi dans les paramètres. DrYAE se met maintenant facilement en moitié d'écran, même sur un petit portable : la fenêtre descend jusqu'à 480 pixels de large, le menu de gauche et les boutons passent en icônes, et la barre d'adresse rétrécit en gardant le menu visible.

**Gestionnaire**
- Fenêtre « Déjà téléchargé » : bouton Annuler toujours visible, boutons qui passent à la ligne, « Voir le téléchargement » quand le fichier n'existe pas encore.
- « Choisir un format » plus rapide : analyse faite à l'avance et en parallèle, fichiers détectés affichés tout de suite.
- « Aucun élément ici » au milieu de la page dans tous les affichages.

### 🇬🇧 English

Faster downloads (torrents and turbo mode), an image text translator that adapts to the page (comics, manga, novels), folders of your choice, and tabs you can drag with the mouse like in other browsers.

**Faster downloads**
- **Turbo mode**: ⚡ Turbo button under the manager's speed. During your downloads, OneDrive is paused and Windows Update stopped (Windows asks for your approval); everything comes back by itself at the end. Settings: Settings → Speed & network → Turbo mode.
- **Folder for each category** (Settings → General) and **folder for now**: the "Use this folder for the next downloads" box under "Save to" sends everything to that folder until you untick it.
- **Port opened on your router**: DrYAE opens the torrent port on your router by itself (UPnP or NAT-PMP) and closes it when quitting, so other people can connect to you too. The port is chosen once and kept.
- **"Incoming connection" indicator** (Settings → Torrents): open, closed by the router, closed by Windows Firewall ("Allow in Windows Firewall" button, with Windows' approval), or address shared by your internet provider (CGNAT), with an explanation.
- **More peers**: up to 150 per torrent (instead of 55), and DrYAE keeps looking for more while the speed stays low.
- **Torrent queue**: 3 torrents active at the same time (adjustable); the most advanced goes first, and a torrent stuck for 3 minutes gives up its place. Other downloads are no longer slowed down by torrents.
- **New add-torrent window**, the same in the manager and in the browser: settings on the left, files on the right. "Save to" offers the Torrents folder by default, each category's folder or "Browse", with the free disk space; "Remember the last folder chosen". Options: start or not, top of the queue, play while downloading, first and last pieces first, share when finished, scheduling. Files as a tree with folders you can expand, a box per folder and a filter. Information: creation date, comment, info hash, and "Save the .torrent file as…". "Don't show again" adds the next torrents right away (adjustable in Settings → Torrents).
- **DrYAE as the default torrent app**: magnet links and .torrent files opened from another browser or File Explorer open in DrYAE, with its add window (browser Settings → "Default torrent app", or Settings → Torrents; Windows asks you to confirm).
- **Images and comics on the computer**: photos (.jpg, .png, .webp…) and comics (.cbz, .cbr, .cb7) open in DrYAE's viewer, with the other images of the same folder, one image at a time, and dimmed lights; DrYAE is also offered in "Open with".

**Image text translator**
- **Simpler translator window**: one .cbz button and one PDF button, with the choice "the translation" or "the original"; a lighter bar; two bubbles touching side by side are no longer mixed; credits page recognized even in small pieces; "WHAT'S THIIIS" and "(~10 MILLION YEN)" read better; never again "<0xC3><0x87>" codes in a bubble, even for pages translated before.
- **AI translation (Gemini) is removed**: it did not give good results. A saved key is erased from your PC.
- **Adapts to the page**: comic and manga bubbles as before; book or novel text split into paragraphs, translated whole and rewritten as paragraphs; captions and titles handled separately; tables of names left as they are.
- **More accurate reading**: lowercase letters in uppercase bubbles, H and U recognized better, digits read better, punctuation kept, credits page recognized.
- **Glossary**: whole words only ("HERE" → "ICI" no longer turns THERE into "TICI"), case ignored; new **Settings → Scan glossary** page (search, edit, delete several words, common words flagged); warning before adding a common word.
- **On-device translation**: letters unknown to the model showed as codes ("<0xC3><0x87>A" instead of "ÇA"): fixed. A pair already installed shows "Installed ✓".
- **Save the original** (.cbz or PDF): the pages in their original language, without translation. PDFs now have one page per image, at the right size (no more blank page between two pages).
- **Save a chapter read online**: every page of the chapter is saved, in vertical or page-by-page reading, even when the images come from another server than the site; the site's logo and banners are left out.
- See-through translator bar (solid when the mouse is over it); a bubble no longer spreads over another one's text.

**Browser**
- **Shorter ⋮ menu** for small screens: Profiles first; private tab and containers with a right-click on "+"; tab search with the magnifier in the tab bar; phone mode in More tools; open a comic in Settings → Image text translator; the rest with Ctrl+K.
- **Drag a tab with the mouse**: the tab lifts and follows the mouse; outside the tab bar, a thumbnail of the page follows it; dropped on another DrYAE window, it moves there (the bar shows where); dropped elsewhere, even on a second screen, it opens a new window; the only tab of a window: the whole window follows. Esc cancels.
- **Dim lights**: the next page is dark from the very start of loading (no more glare), and dim lights, eye protection and night mode also work on files from your computer (PDF, text, comics), even offline.
- **Google sign-in refused** in the built-in browser (Google deliberately blocks these sign-ins): DrYAE detects it and offers to open the site in Chrome or sign in by email, instead of reloading the page endlessly.
- **Translate page**: very long paragraphs (online novels) are translated.
- **PDF opened from your computer**: it opens in the browser window you used last; closing the last tab closes the window, like in a normal browser: every tab is really closed (no more sound in the background), DrYAE stays next to the clock to finish downloads, then reopens on the start screen chosen in the settings. DrYAE now fits easily in half of the screen, even on a small laptop: the window goes down to 480 pixels wide, the left menu and the buttons switch to icons, and the address bar shrinks while keeping the menu visible.

**Manager**
- "Already downloaded" window: Cancel button always visible, buttons wrap, "View the download" when the file doesn't exist yet.
- Faster "Choose a format": analysis done ahead and in parallel, detected files shown right away.
- "Nothing here" centered on the page in every view.

## 1.7.0

### 🇫🇷 Français
Une version pour les longues sessions de travail (étudiants, professeurs, travailleurs), un traducteur de scans plus juste et DrYAE comme navigateur par défaut.

- **Fichier déjà téléchargé** : la fenêtre d'avertissement propose maintenant « Changer le nom », qui rouvre la fenêtre de téléchargement avec le nom prêt à être modifié (avant, il fallait tout recommencer).
- **Fenêtre « Choisir un format » plus rapide** : l'analyse de la vidéo commence dès qu'une vidéo est repérée dans la page, et elle est gardée 10 minutes ; les choix s'affichent tout de suite.
- **Lecteur de BD et de mangas** : ouvrez vos fichiers .cbz, .cbr et .cb7 (ou un dossier d'images) dans DrYAE, en défilement continu, page par page ou deux pages, avec le sens de lecture manga au choix. DrYAE se souvient de la page où vous vous êtes arrêté. Menu ⋮ → « Ouvrir une BD ou un manga », ou « Ouvrir avec → DrYAE » dans l'Explorateur.
- **Enregistrer la traduction** : les pages traduites d'un chapitre peuvent être enregistrées en .cbz ou en PDF (usage personnel seulement, pour des fichiers que vous avez le droit de copier).
- **Traduction à l'avance** : pendant la lecture, les pages suivantes sont traduites avant d'arriver à l'écran.
- **Traduction sur le PC** : nouveau choix dans Paramètres → Traduction. Rien n'est envoyé sur internet : des modèles libres (Mozilla, licence MPL-2.0) sont téléchargés une seule fois par paire de langues. Le japonais passe par l'anglais. Le Traducteur et le Traducteur de scans l'utilisent tous les deux.
- **Traduction IA (Gemini) qui ne bloque plus** : délai maximal, image envoyée plus petite, réflexion du modèle réduite ; une page qui ne répond pas n'arrête plus les suivantes (« Lecture des images… » sans fin corrigé). La raison d'un retour à la traduction habituelle est affichée.
- **Clé Gemini** : assistant « Obtenir une clé gratuite » pas à pas, vérification de la clé dès qu'elle est collée, compteur des pages traduites par l'IA dans la journée et message sur la confidentialité.
- **Cris avec des lettres répétées** (« ATTENNNNTION », « VAAAAS Y », « REAAALLY ») ramenés au vrai mot avant la traduction.
- **« Ne jamais traduire »** directement dans la fenêtre « Corriger la bulle ».
- **Vieilles BD au lettrage dessiné à la main** mieux lues (V lu Y, G lu O, U lu D, lettre collée en fin de mot).
- **Extensions** : le panneau n'a plus d'interrupteur (l'activation se fait dans « Gérer les extensions ») ; chaque extension a son épingle et son menu ⋮. Les menus s'affichent au-dessus des fenêtres qui les ont ouverts.
- **Extensions Chrome** : la connexion à un compte (« identity ») marche aussi depuis le service de fond de l'extension ; la fenêtre de connexion ne reste plus blanche (message clair si la page ne se charge pas).
- **Mode téléphone** : « Passer en mode téléphone / ordinateur » dans le menu principal, et une icône de téléphone dans la barre d'adresse tant que les sites vous voient comme un téléphone (un clic pour revenir).
- **Fenêtres** : déplacer un onglet vers une autre fenêtre (clic droit sur l'onglet, ou glisser l'onglet sur l'autre fenêtre ; lâché en dehors, il devient une nouvelle fenêtre). Option « Rouvrir aussi les autres fenêtres » (Paramètres → Au démarrage, éteinte par défaut).
- **Correction importante du traducteur de scans sous Windows** : les dictionnaires anglais et français étaient lus de travers sous Windows (fins de ligne propres à Windows) et restaient vides pour DrYAE. Conséquences : les U lus comme des L (« BLT » au lieu de BUT), les G lus comme des 6 (« 6OOD ») et les mots collés n'étaient jamais corrigés, et des mots ordinaires (SOMEONE, AGAIN, SAME HERE) étaient pris pour des noms et laissés en anglais. C'est corrigé. En plus : « IHOPE » → I HOPE, « ILL HELP » → I'LL HELP, « OU ARE » → YOU ARE.
- **Nouvelle fenêtre vraiment indépendante** : « Téléchargements » ouvre le gestionnaire dans la fenêtre où l'on clique, et le bouton Navigateur de ce gestionnaire revient dans cette même fenêtre. Les données restent les mêmes partout (téléchargements, paramètres, favoris…).
- **Paramètres** : en bas de la page, la section choisie dans la liste (« À propos de DrYAE », « Réinitialiser »…) est bien marquée.
- **Nouvelle fenêtre : téléchargements dans la bonne fenêtre** : le bouton Téléchargements d'une fenêtre ouverte avec Ctrl+N affiche la liste des téléchargements dans cette fenêtre (avant, il ouvrait le gestionnaire dans la première fenêtre).
- **Paramètres** : en bas de la page, la liste de gauche marque bien « Réinitialiser », « Extensions » ou « À propos de DrYAE » (avant, elle restait bloquée sur « Système »).
- **Traducteur de scans, BD et mangas en français mieux lus** (corrections tirées de vraies pages) : mots collés séparés (« JESUIS » → JE SUIS, « J'AIPEUR » → J'AI PEUR, « N'ESTCEPAS » → N'EST-CE PAS), apostrophe oubliée remise (« CEST » → C'EST), « UINE » → UNE, accents mal lus corrigés (« ÉTRE » → ÊTRE, « SÜR » → SÛR). Pour la traduction, les accents oubliés par le lettrage en majuscules sont remis (« CA » → ça, « ETRE » → être, « BIEN SUR » → bien sûr) : le texte traduit est plus juste.
- **Onglets de publicité bloqués** : quand un clic sur la page (ailleurs que sur un vrai lien, ou sur un calque invisible qui couvre la page) ouvre un autre site dans un nouvel onglet, DrYAE le bloque ; un message propose de l'ouvrir quand même. Les vrais liens et les pages du même site s'ouvrent normalement. Réglage : Paramètres → Confidentialité et sécurité.
- **PDF ouverts par un double-clic** (DrYAE visionneuse par défaut) : quand DrYAE n'était pas encore ouvert, le fichier se perdait pendant le démarrage et un onglet vide s'affichait. Le PDF s'ouvre maintenant directement. Même correction pour les liens envoyés par d'autres programmes au démarrage.
- **Fenêtres toujours entières et déplaçables** : les petites fenêtres de DrYAE dans la page (corriger la bulle, lexique, note…) restent entières à l'écran même en bas de la page, et se déplacent en glissant une partie vide. Les fenêtres des extensions restent entières et se déplacent en maintenant **Alt**.
- **Mode concentration** (menu ⋮ → Outils supplémentaires) : minuteur de travail (25 min) puis pause (5 min), en boucle ; pendant le travail, les sites qui distraient (liste au choix) sont bloqués dans tous les onglets. Le minuteur s'affiche dans la barre d'outils.
- **Nouvelle fenêtre** (Ctrl+N, ou menu ⋮ → Nouvelle fenêtre) : une autre fenêtre du navigateur avec ses propres onglets. Clic droit sur un onglet → **Déplacer vers une nouvelle fenêtre**.
- **Barre de favoris** : elle reste cachée tant qu'aucun favori n'y est placé et réapparaît dès qu'un favori y est ajouté. Le bouton « Autres favoris » n'est plus dans la barre : on y accède par le menu ⋮ → Favoris.
- **Traducteur de scans : texte d'origine sélectionnable.** Une fois le traducteur activé, le texte des bulles se sélectionne (double-clic sur un mot, ou glisser). Une petite fenêtre propose **Ajouter au lexique** (« Toujours traduire par… »), **Ne jamais traduire** ou **Corriger la bulle** ; la bulle est retraduite tout de suite. Le bouton **Texte lu** de la barre du traducteur montre le texte d'origine dans toutes les bulles.

**Travail et études**
- **Espaces de travail** : enregistrez les onglets ouverts sous un nom (« Révisions maths », « Cours de 3e ») et rouvrez-les plus tard, tels quels (panneau latéral).
- **Collections** : rassemblez des pages, des passages, des images et des notes (clic droit → « Ajouter à une collection »), puis exportez-les en **document Word** ou en **PDF**.
- **Citer cette page** : la référence est prête aux formats **APA**, **MLA** et **ISO 690**, à vérifier puis copier (l'italique est gardé pour Word).
- **Surligner et annoter** les pages web : quatre couleurs, une note par passage ; tout revient à la visite suivante.
- **Conteneurs** : un onglet avec ses propres cookies, pour être connecté à deux comptes du même site en même temps.
- **Palette de commandes (Ctrl+K)** : tapez une action (« mode lecture », « côte à côte », « vider le cache ») et Entrée.
- **Calculs et conversions dans la barre d'adresse** : « 15 % de 2400 », « 5 km en miles », « 100 °F en °C », « 30 euros en FCFA ».
- **Vitesse des vidéos** de ×0,5 à ×3, retenue pour chaque site (clic droit sur la vidéo), et dans le **lecteur du gestionnaire**.
- **Mode présentation** : la page en plein écran sans barres, gros curseur, surligneur temporaire (Alt + souris), notifications coupées.
- **Rappels de pause** : repos des yeux toutes les 20 minutes, se lever toutes les heures (réglables ou désactivables).
- **Onglets inactifs** : DrYAE propose de ranger les onglets oubliés depuis 7 jours, sans les perdre.
- **Historique** : retrouve une page par un mot de son texte (le texte reste sur votre PC, jamais pour les onglets privés).
- **Correcteur d'orthographe** dans les zones de texte des pages, propositions au clic droit.
- **Masquer un élément gênant** d'une page (clic droit), pour toujours sur ce site — même sans le bloqueur de publicités.
- Nouvelle section **Paramètres → Travail et études**.

**Navigateur par défaut**
- DrYAE peut devenir votre **navigateur par défaut** (Paramètres → Système) : les liens ouverts depuis Word, Discord ou vos e-mails s'ouvrent dans un nouvel onglet de DrYAE. Windows demande toujours de confirmer ; DrYAE ouvre la bonne page. Les PDF aussi, si vous le voulez. Pas possible avec la version portable.

**Traducteur de scans**
- Les **noms des personnages** et les **cris** ne sont plus traduits ; nouvelle case **« Ne jamais traduire »** dans le lexique pour garder une expression telle quelle.
- Lettres mal lues mieux corrigées : U lu L (« KAZLYA » → KAZUYA), G lu 6 (« 60 » → GO, « 6OOD » → GOOD) sans toucher aux vrais nombres, « MLICH » → MUCH ; texte en italique redressé avant la lecture.
- **Modèle de lecture « langues latines »** (anglais, français, espagnol, portugais), proposé une fois : bulles mieux lues.
- Avec les **lumières tamisées** allumées, le traducteur lit l'image sans le voile : les lumières restent allumées à l'écran.

**Divers**
- Le panneau du bouton **Extensions** n'affiche plus que les extensions activées.
- **Nombre de téléchargements de DrYAE** visible dans Paramètres → À propos et sur la page du projet (compté par GitHub, rien ne vous identifie).

Ne téléchargez que ce que vous avez le droit de copier.

### 🇬🇧 English
A release for long work sessions (students, teachers, workers), a more accurate image text translator, and DrYAE as your default browser.

- **File already downloaded**: the warning now offers "Change the name", which reopens the download window with the name ready to edit (before, you had to start over).
- **Faster "Choose a format" window**: the video analysis starts as soon as a video is found on the page and is kept for 10 minutes; the choices show right away.
- **Comic and manga reader**: open your .cbz, .cbr and .cb7 files (or an image folder) in DrYAE, scrolling, page by page or two pages, with manga reading order. DrYAE remembers where you stopped. Menu ⋮ → "Open a comic or a manga", or "Open with → DrYAE" in File Explorer.
- **Save the translation**: the translated pages of a chapter can be saved as .cbz or PDF (personal use only, for files you have the right to copy).
- **Translation ahead**: while you read, the next pages are translated before they reach the screen.
- **On-device translation**: new choice in Settings → Translation. Nothing is sent online: free models (Mozilla, MPL-2.0 license) are downloaded once per language pair. Japanese goes through English. Both the Translator and the Image text translator use it.
- **AI translation (Gemini) no longer gets stuck**: time limit, smaller image sent, reduced model thinking; a page that does not answer no longer stops the next ones (endless "Reading images…" fixed). The reason for falling back to the usual translation is shown.
- **Gemini key**: step-by-step "Get a free key" guide, key checked as soon as it is pasted, daily counter of AI-translated pages and a privacy notice.
- **Shouts with repeated letters** ("ATTENNNNTION", "REAAALLY") turned back into the real word before translation.
- **"Never translate"** right in the "Fix the bubble" window.
- **Old hand-lettered comics** read better (V read as Y, G as O, U as D, letter stuck at the end of a word).
- **Extensions**: no more on/off switch in the panel (enable them in "Manage extensions"); each extension has its pin and its ⋮ menu. Menus now appear above the windows that opened them.
- **Chrome extensions**: account sign-in ("identity") also works from the extension's background service; the sign-in window no longer stays blank (clear message if the page does not load).
- **Phone mode**: "Switch to phone / computer mode" in the main menu, and a phone icon in the address bar while websites see you as a phone (one click to go back).
- **Windows**: move a tab to another window (right-click the tab, or drag it onto the other window; dropped outside, it becomes a new window). Option "Also reopen the other windows" (Settings → On startup, off by default).
- **Important fix to the image text translator on Windows**: the English and French dictionaries were read incorrectly on Windows (Windows line endings) and stayed empty for DrYAE. As a result, U read as L ("BLT" instead of BUT), G read as 6 ("6OOD") and stuck-together words were never fixed, and ordinary words (SOMEONE, AGAIN, SAME HERE) were taken for names and left in English. This is fixed. Also: "IHOPE" → I HOPE, "ILL HELP" → I'LL HELP, "OU ARE" → YOU ARE.
- **New window truly independent**: "Downloads" opens the manager in the window you click in, and that manager's Browser button comes back to the same window. Data stays the same everywhere (downloads, settings, bookmarks…).
- **Settings**: at the bottom of the page, the section picked in the list ("About DrYAE", "Reset"…) is correctly highlighted.
- **New window: downloads in the right window**: the Downloads button of a window opened with Ctrl+N shows the downloads list in that window (before, it opened the manager in the first window).
- **Settings**: at the bottom of the page, the left list now highlights "Reset", "Extensions" or "About DrYAE" (before, it stayed stuck on "System").
- **Image text translator, French comics and manga read better** (fixes taken from real pages): stuck-together words split ("JESUIS" → JE SUIS, "N'ESTCEPAS" → N'EST-CE PAS), missing apostrophes restored ("CEST" → C'EST), "UINE" → UNE, misread accents fixed ("ÉTRE" → ÊTRE). For translation, accents left out by capital-letter lettering are restored ("CA" → ça, "BIEN SUR" → bien sûr), so the translation is more accurate.
- **Ad tabs blocked**: when a click on the page (anywhere other than a real link, or on an invisible layer covering the page) opens another site in a new tab, DrYAE blocks it; a message offers to open it anyway. Real links and pages of the same site open normally. Setting: Settings → Privacy and security.
- **PDFs opened by double-click** (DrYAE as default viewer): when DrYAE was not open yet, the file was lost during startup and an empty tab appeared. The PDF now opens directly. Same fix for links sent by other programs at startup.
- **Windows always whole and movable**: DrYAE's small windows in the page (fix the bubble, glossary, note…) stay whole on screen even at the bottom of the page, and move by dragging an empty part. Extension windows stay whole and move while holding **Alt**.
- **Focus mode** (⋮ menu → More tools): a work timer (25 min) then a break (5 min), over and over; during work, distracting sites (your own list) are blocked in every tab. The timer shows in the toolbar.
- **New window** (Ctrl+N, or ⋮ menu → New window): another browser window with its own tabs. Right-click a tab → **Move to a new window**.
- **Bookmarks bar**: it stays hidden as long as no bookmark is placed on it and comes back as soon as one is added. The "Other bookmarks" button is no longer on the bar: open it from the ⋮ menu → Bookmarks.
- **Image text translator: selectable original text.** Once the translator is on, the bubble text can be selected (double-click a word, or drag). A small window offers **Add to glossary** ("Always translate as…"), **Never translate** or **Fix the bubble**; the bubble is translated again right away. The **Text read** button in the translator bar shows the original text in every bubble.

**Work and study**
- **Workspaces**: save the open tabs under a name ("Maths revision", "Year 9 class") and reopen them later, just as they were (side panel).
- **Collections**: gather pages, passages, images and notes (right-click → "Add to a collection"), then export them to a **Word document** or a **PDF**.
- **Cite this page**: the reference is ready in **APA**, **MLA** and **ISO 690**, to check and copy (italics kept for Word).
- **Highlight and annotate** web pages: four colours, one note per passage; everything comes back on the next visit.
- **Containers**: a tab with its own cookies, to be signed in to two accounts on the same site at once.
- **Command palette (Ctrl+K)**: type an action ("reading mode", "side by side", "clear cache") and press Enter.
- **Calculations and conversions in the address bar**: "15% of 2400", "5 km in miles", "100 °F in °C", "30 euros in FCFA".
- **Video speed** from ×0.5 to ×3, remembered per site (right-click the video), and in the **manager's player**.
- **Presentation mode**: the page full screen without bars, large cursor, temporary highlighter (Alt + mouse), notifications muted.
- **Break reminders**: eye rest every 20 minutes, stand up every hour (adjustable or off).
- **Inactive tabs**: DrYAE offers to tidy up tabs forgotten for 7 days, without losing them.
- **History**: finds a page by a word in its text (the text stays on your PC, never for private tabs).
- **Spell checker** in page text boxes, suggestions on right-click.
- **Hide an annoying element** on a page (right-click), for good on that site — even without the ad blocker.
- New **Settings → Work and study** section.

**Default browser**
- DrYAE can become your **default browser** (Settings → System): links opened from Word, Discord or your e-mails open in a new DrYAE tab. Windows always asks you to confirm; DrYAE opens the right page. PDFs too, if you want. Not possible with the portable version.

**Image text translator**
- **Character names** and **shouts** are no longer translated; new **"Never translate"** box in the glossary to keep a phrase as it is.
- Misread letters better fixed: U read as L ("KAZLYA" → KAZUYA), G read as 6 ("60" → GO, "6OOD" → GOOD) without touching real numbers, "MLICH" → MUCH; italic text straightened before reading.
- **"Latin-script languages" reading model** (English, French, Spanish, Portuguese), offered once: bubbles read better.
- With **dimmed lights** on, the translator reads the image without the veil: the lights stay on screen.

**Other**
- The **Extensions** button panel now only shows turned-on extensions.
- **Number of DrYAE downloads** shown in Settings → About and on the project page (counted by GitHub, nothing identifies you).

Only download what you have the right to copy.

## 1.6.9

### 🇫🇷 Français
Grosse mise à jour : téléchargements plus sûrs, navigateur plus complet, sécurité et accessibilité.

**Traducteur de scans revu**
- Il ne s'allume plus tout seul : seulement quand vous cliquez sur son bouton.
- Plus de grosses bulles blanches qui cachent la page : chaque bulle et chaque cadre sont repérés séparément, les notes « SFX » ne sont plus traduites.
- Le texte d'origine est effacé dans la bulle et la traduction écrite à sa place, en police bande dessinée, jamais plus grande que l'original, sans couper les mots, en majuscules comme l'original.
- Scans en anglais : les lettres mal lues (« PIVE » → FIVE, « NEEO » → NEED…) et les mots coupés en fin de ligne (« EXCEL- / LENT ») sont corrigés avant la traduction ; les noms des personnages ne sont plus traduits.
- **Traduction IA (facultative)** avec votre propre clé gratuite Google Gemini, sans paiement : l'IA voit la page et comprend la conversation. Quand la limite gratuite du jour est atteinte, la traduction habituelle prend le relais.
- Tous les boutons de la barre d'outils se déplacent, y compris ceux des téléchargements.
- **Petits caractères mieux lus** : quand un site protège ses images, la zone est redessinée plus grande avant la lecture ; les lignes peu sûres sont relues avec plus de contraste ; plus de corrections (Q lu à la place de R, mots collés « IFYOU », formes courtes « TS » → IT'S, « TVE » → I'VE).
- **Bulles noires** (texte blanc sur fond sombre) reconnues : la traduction y est écrite en blanc.
- **Bruitages** : notes « SFX » reconnues même mal lues, lettres japonaises dessinées jamais traduites sur une page anglaise ou française ; **cris et onomatopées** (AHHH, HEHE, FUFU…) gardés tels quels.
- **Noms coupés en fin de ligne** (« SUMI- / RE ») recollés avant la traduction ; **noms de la série** appris en lisant (un nom mal lu plus loin est corrigé).
- **Traduction IA** : par défaut, seulement pour les pages difficiles (la limite gratuite du jour dure plus longtemps).
- Clic droit sur une bulle → **« Garder cette image pour l'améliorer »** : l'image est enregistrée dans Documents\DrYAE\Images à améliorer (rien n'est envoyé).
- **Vue côte à côte** : menu pour inverser les côtés, choisir la largeur, faire défiler les deux côtés ensemble, séparer ou fermer un côté.
- **BD et mangas en français** : bulles de couleur unie (vertes, jaunes, roses…) reconnues et effacées avec leur vraie couleur (même pour les images avec un profil de couleur) ; lecture du français corrigée avec un dictionnaire (« SLIS » → SUIS, « VOLS » → VOUS, « ALQRS » → ALORS, « CiEL » → CIEL, « Δ » → À, « MORDSMOI » → MORDS-MOI) ; bruitages dessinés en lettres latines (« STOMP », « GWH ») laissés intacts.
- **Lecture plus juste** (vérifiée sur un épisode libre en anglais et en français, comparé au texte exact) : noms propres en minuscules et mots courts (« Rea », « AXE ») plus jamais « corrigés » à tort ; accents rétablis en minuscules (« mème » → même, « etre » → être), « I'air » → l'air, « Ills » → Ils ; ponctuation japonaise (！) et caractères japonais parasites retirés d'un texte latin ; bruitages répétés (« CLAP CLAP CLAP ») laissés intacts.

**Téléchargements**
- **Doublons enfin signalés** : si un fichier est déjà dans la liste ou déjà téléchargé, DrYAE le dit et propose de l'ouvrir, de le télécharger quand même ou de le remplacer. Ça marche aussi pour une liste de liens et pour les torrents (DrYAE propose d'ajouter les nouveaux trackers au torrent existant).
- **Supprimer** : une case permet de supprimer aussi le fichier de l'ordinateur (il va dans la Corbeille).
- **Erreurs expliquées en clair** (plus de place, dossier introuvable, lien expiré…) avec un bouton pour régler le problème. Quand internet revient, DrYAE reprend tout seul.
- **Analyse par l'antivirus de Windows** d'un programme ou d'une archive téléchargés (clic droit).
- **Liens magnet** : compte à rebours pendant la recherche de pairs, bouton Annuler, et aide si le pare-feu de Windows bloque DrYAE.
- **Signaler un problème** : crée un petit rapport sans données personnelles et ouvre la page des signalements.

**Navigateur**
- **Groupes d'onglets**, **deux onglets côte à côte**, **recherche dans les onglets** (Ctrl+Maj+A), aperçu au survol, **onglets verticaux** (au choix dans les paramètres).
- **Mode lecture** (F9), **lecture à voix haute** (F8), **lecteur PDF** pour surligner, écrire, dessiner et signer, **capture de la page entière**, **code QR** de la page, **pages gardées hors ligne**, **notes**, **panneau latéral**.
- **Économiseurs de mémoire, d'énergie et de données**, **gestionnaire des tâches** (Maj+Échap).
- **Profils** séparés (travail, famille…), **mots-clés de recherche** (ex. « yt chat »), **raccourcis clavier personnalisables**, nouvel onglet personnalisable.
- **Import depuis un autre navigateur** et **export / import de toutes vos données** dans un seul fichier.
- **Icônes des sites** dans les onglets et l'historique.
- **Lumières tamisées** : elles restent éteintes en changeant de page et dans les nouveaux onglets. La protection des yeux n'affiche plus de page blanche.

**Sécurité et vie privée**
- **Avertissement avant un site dangereux** (hameçonnage, virus) : la vérification se fait sur votre PC.
- **Refus automatique des bandeaux de cookies**.
- **Cadenas** : autorisations du site (caméra, micro, position…), effacement de ses données.
- **Contrôle de sécurité** en un clic, et la liste de tout ce que DrYAE envoie sur internet.

**Accessibilité**
- Taille du texte, contraste élevé, lecture facilitée (aide les personnes dyslexiques), animations réduites, interface simplifiée, utilisation complète au clavier et avec les lecteurs d'écran.
- **Guide d'utilisation** intégré (F1).

**Traducteur de scans**
- **Modèles de lecture supplémentaires** (coréen, russe, arabe, thaï, hindi), téléchargés seulement si vous le voulez.
- **Lexique** pour garder toujours la même traduction des noms, **correction d'une bulle** (clic droit), meilleur ordre de lecture, **copier le texte d'une image**.

**Raccourcis modifiés** : Ctrl+Maj+A = rechercher dans les onglets · Ctrl+Maj+X = extensions · F1 = guide · F8 = lire à voix haute · F9 = mode lecture.

Ne téléchargez que ce que vous avez le droit de copier.

### 🇬🇧 English
A big update: safer downloads, a more complete browser, security and accessibility.

**Reworked version — image text translator overhauled**
- It no longer turns on by itself: only when you click its button.
- No more big white bubbles hiding the page: each bubble and each frame is found separately, "SFX" notes are no longer translated.
- The original text is erased inside the bubble and the translation written in its place, in a comic font, never bigger than the original, without breaking words, in capitals like the original.
- English scans: misread letters ("PIVE" → FIVE, "NEEO" → NEED…) and words split at the end of a line ("EXCEL- / LENT") are fixed before translating; character names are no longer translated.
- **AI translation (optional)** with your own free Google Gemini key, no payment: the AI sees the page and understands the conversation. When the free daily limit is reached, the usual translation takes over.
- All toolbar buttons can be moved, including the download ones.
- **Small text read better**: when a site protects its images, the area is redrawn larger before reading; uncertain lines are read again with more contrast; more fixes (Q read instead of R, glued words "IFYOU", short forms "TS" → IT'S, "TVE" → I'VE).
- **Black bubbles** (white text on a dark background) recognized: the translation is written in white.
- **Sound effects**: "SFX" notes recognized even when misread, drawn Japanese letters never translated on an English or French page; **shouts and onomatopoeia** (AHHH, HEHE, FUFU…) kept as they are.
- **Names split at the end of a line** ("SUMI- / RE") joined before translating; **series names** learned while reading (a name misread later is fixed).
- **AI translation**: by default only for difficult pages (the free daily limit lasts longer).
- Right-click a bubble → **"Keep this image to improve it"**: the image is saved in Documents\DrYAE\Images à améliorer (nothing is sent).
- **Side-by-side view**: menu to swap sides, choose the width, scroll both sides together, separate or close one side.
- **Comics and manga in French**: solid-colour bubbles (green, yellow, pink…) recognized and erased with their true colour (even for images with a colour profile); French reading fixed with a dictionary ("SLIS" → SUIS, "VOLS" → VOUS, "ALQRS" → ALORS, "CiEL" → CIEL, "Δ" → À, "MORDSMOI" → MORDS-MOI); sound effects drawn in Latin letters ("STOMP", "GWH") left intact.
- **More accurate reading** (checked on a free episode in English and French, compared with the exact text): proper nouns in lowercase and short words ("Rea", "AXE") are no longer wrongly "fixed"; accents restored in lowercase French ("mème" → même, "etre" → être), "I'air" → l'air, "Ills" → Ils; Japanese punctuation (！) and stray Japanese characters removed from Latin text; repeated sound effects ("CLAP CLAP CLAP") left intact.

**Downloads**
- **Duplicates are now reported**: if a file is already in the list or already downloaded, DrYAE says so and offers to open it, download it anyway or replace it. This also works for a list of links and for torrents (DrYAE offers to add the new trackers to the existing torrent).
- **Delete**: a checkbox also deletes the file from the computer (it goes to the Recycle Bin).
- **Errors explained in plain words** (no space left, missing folder, expired link…) with a button to fix the problem. When the internet comes back, DrYAE resumes by itself.
- **Scan a downloaded program or archive with Windows antivirus** (right-click).
- **Magnet links**: countdown while looking for peers, Cancel button, and help when Windows Firewall blocks DrYAE.
- **Report a problem**: creates a small report with no personal data and opens the issue page.

**Browser**
- **Tab groups**, **two tabs side by side**, **tab search** (Ctrl+Shift+A), hover preview, **vertical tabs** (optional, in settings).
- **Reading mode** (F9), **read aloud** (F8), **PDF viewer** to highlight, write, draw and sign, **full-page screenshot**, page **QR code**, **pages kept offline**, **notes**, **side panel**.
- **Memory, energy and data savers**, **task manager** (Shift+Esc).
- Separate **profiles** (work, family…), **search keywords** (e.g. "yt cat"), **custom keyboard shortcuts**, customizable new tab page.
- **Import from another browser** and **export / import all your data** in a single file.
- **Site icons** in tabs and history.
- **Dimmed lights** stay on when you change page and in new tabs. Eye protection no longer shows a blank page.

**Security and privacy**
- **Warning before a dangerous site** (phishing, viruses): the check happens on your PC.
- **Automatic cookie-banner refusal**.
- **Padlock**: site permissions (camera, microphone, location…), clear its data.
- One-click **safety check**, and the list of everything DrYAE sends over the internet.

**Accessibility**
- Text size, high contrast, easy reading (helps people with dyslexia), reduced animations, simplified interface, full keyboard and screen reader use.
- Built-in **user guide** (F1).

**Image text translator**
- **Extra reading models** (Korean, Russian, Arabic, Thai, Hindi), downloaded only if you want them.
- **Glossary** to always translate names the same way, **fix a bubble** (right-click), better reading order, **copy the text of an image**.

**Changed shortcuts**: Ctrl+Shift+A = tab search · Ctrl+Shift+X = extensions · F1 = guide · F8 = read aloud · F9 = reading mode.

Only download what you are allowed to copy.


## 1.6.8

### 🇫🇷 Français
- **DrYAE s'ouvre sur le navigateur** : un clic sur l'icône de DrYAE (au démarrage, ou quand DrYAE tourne déjà) ouvre directement le navigateur, comme un navigateur normal. Pour retrouver l'ancien comportement : Paramètres du gestionnaire → Général → « Au démarrage de DrYAE, ouvrir : le gestionnaire de téléchargements ». Un lien magnet ou un fichier .torrent ouvre toujours le gestionnaire.
- **Traducteur de scans sur les sites protégés (vraie cause trouvée)** : certains sites protègent leurs pages avec une règle de sécurité (« Trusted Types ») qui bloquait l'affichage de tout ce que DrYAE ajoute dans la page (bulles traduites, barre du traducteur, bouton de traduction, lumières…). DrYAE construit maintenant ces éléments d'une façon acceptée par ces pages.
- Traducteur de scans : les petits signes japonais ou chinois isolés (bruitages dessinés) ne sont plus traduits sur une page en français, anglais, portugais…
- **Lumières tamisées** : elles restent éteintes quand on clique dans la page ou sur la vidéo (les clics passent à travers la zone sombre). On rallume avec Échap, Ctrl+Maj+L ou le bouton. Mettre en pause une vidéo ne rallume plus.
- **Traducteur de scans : langue reconnue toute seule, même pour le vietnamien, le polonais, le turc, le tchèque…** : DrYAE reconnaît d'abord la langue, puis relit les bulles avec les données de cette langue quand le modèle principal ne connaît pas ses accents (téléchargées la première fois). Pour le coréen, le thaï, le russe ou l'arabe, choisissez la langue dans « Langue des images ». Les accents vietnamiens (CÓ THỂ, TÔI, KHÔNG…) sont maintenant lus.
- La fenêtre du traducteur de scans affiche la **langue détectée** et la langue de traduction (ex. vietnamien → français).

### 🇬🇧 English
- **DrYAE opens on the browser**: clicking the DrYAE icon (at startup, or while DrYAE is already running) opens the browser directly, like a normal browser. To get the old behaviour back: manager settings → General → "When DrYAE starts, open: the download manager". A magnet link or .torrent file still opens the manager.
- **Image text translator on protected sites (real cause found)**: some sites protect their pages with a security rule ("Trusted Types") that blocked everything DrYAE adds to the page (translated bubbles, translator bar, translate button, dimmed lights…). DrYAE now builds these elements in a way such pages accept.
- Image text translator: small isolated Japanese/Chinese signs (drawn sound effects) are no longer translated on Latin-script pages.
- **Dimmed lights**: they stay on when you click in the page or on the video (clicks go through the dark area). Turn the lights back on with Esc, Ctrl+Shift+L or the button. Pausing a video no longer turns the lights back on.
- **Image text translator: language detected by itself, also for Vietnamese, Polish, Turkish, Czech…**: DrYAE first detects the language, then re-reads the bubbles with that language's data when the main model doesn't know its accents (downloaded the first time). For Korean, Thai, Russian or Arabic, choose the language in "Image language".
- The image text translator window shows the **detected language** and the target language (e.g. Vietnamese → French).


## 1.6.7

### 🇫🇷 Français
- **Traducteur de scans** : certains sites affichent l'image puis effacent aussitôt sa copie temporaire ; DrYAE recopie maintenant l'image depuis la page. Une image pas encore lisible (hors de l'écran) est retentée quand elle devient visible (3 fois au plus).
- **Extensions Chrome : connexion à un compte** (fonction « identity ») ajoutée. Les extensions qui demandent de se connecter ouvrent la page de connexion dans une petite fenêtre, qui se ferme toute seule à la fin.

### 🇬🇧 English
- **Image text translator**: some sites show the image then immediately delete its temporary copy; DrYAE now copies the image from the page itself. An image not yet readable (off screen) is retried when it becomes visible (up to 3 times).
- **Chrome extensions: account sign-in** ("identity" API) added. Extensions asking you to sign in open the sign-in page in a small window that closes by itself when done.

## 1.6.6

### 🇫🇷 Français
- **Extensions Chrome** : leur script d'arrière-plan démarre maintenant correctement (avant, beaucoup s'arrêtaient au lancement) ; la fenêtre du navigateur fonctionne en « bac à sable », comme demandé par les extensions récentes.
- **Ordre des extensions** : glissez un bouton dans la barre d'outils, ou une ligne dans le menu des extensions, pour changer l'ordre. Les extensions épinglées (y compris le bouclier du bloqueur) sont toujours à gauche du bouton des extensions ; seuls les boutons de téléchargements restent à droite.
- **Traducteur de scans** : nouveau moteur de lecture du texte (modèles PP-OCRv5, sur votre PC, sans compte). Il repère les lignes de texte, ignore beaucoup mieux le dessin, et lit français, anglais, espagnol, portugais, allemand, italien, japonais et chinois sans avoir à choisir la langue (« Automatique »). Le coréen, le thaï, l'arabe, le cyrillique… restent disponibles avec l'ancien moteur.
- Traducteur de scans : les images WebP / AVIF sont lues en entier ; les longues pages (webtoons) sont lues par morceaux ; les mots coupés en fin de ligne sont recollés.
- Traduction en **français par défaut** (modifiable), et si le texte est déjà en français il est traduit en **anglais** (« Deuxième langue : automatique »). Valable pour le traducteur de scans, la fenêtre du traducteur et la bulle de sélection.
- **Fenêtre du traducteur** : le texte sélectionné dans la page est repris tout seul et traduit.
- Le bouton de traduction apparaît aussi sur un texte déjà en français (il est alors traduit en anglais).
- Gestionnaire : onglets « Extension Chrome » et « Mots de passe » retirés des paramètres.

### 🇬🇧 English
- **Chrome extensions**: their background script now starts correctly (many stopped at launch before); the browser window now runs sandboxed, as recent extensions require.
- **Extension order**: drag a toolbar button, or a row in the extensions menu, to reorder. Pinned extensions (including the blocker shield) always sit left of the extensions button.
- **Image text translator**: new on-device text reading engine (PP-OCRv5 models), far more accurate, ignores artwork better, reads French, English, Spanish, Portuguese, German, Italian, Japanese and Chinese without choosing the language ("Automatic").
- WebP / AVIF images read in full, long webtoon pages read in parts, words split at line ends rejoined.
- Translation into **French by default** (changeable); text already in French is translated into **English**.
- **Translator window** picks up the text selected on the page.
- Manager settings: "Chrome extension" and "Passwords" tabs removed.

## 1.6.5

### 🇫🇷 Français

**Extensions**
- Nouveau **menu des extensions** (bouton à côté du bouclier) : les extensions intégrées à DrYAE et les extensions Chrome sont listées ensemble. Une **punaise** épingle ou retire chaque extension de la barre d'outils ; le menu ⋮ d'une extension Chrome donne ses options, la désactive ou la retire.
- Les fenêtres des extensions Chrome s'ouvrent **sous leur bouton et entièrement à l'écran**, même quand DrYAE est agrandi ou sur un deuxième écran. Si une fenêtre ne donne pas sa taille, DrYAE la mesure et l'affiche quand même.
- L'onglet affiché est bien celui que voit l'extension quand on clique sur son bouton.
- Les icônes des extensions s'affichent dans la page Extensions et dans le menu.

**Traducteur** (repensé)
- **Fenêtre du traducteur** dans la barre d'outils : traduction **en direct** du texte saisi, langue de destination, deuxième langue, copier / écouter, « Traduire la page », interrupteur **Activé sur ce site**, et **Traduire automatiquement ce site**.
- Le bouton sur le texte sélectionné réagit dès qu'on appuie dessus, et la bulle peut montrer le texte d'origine.
- Option **Ne pas afficher le bouton si la traduction n'est pas nécessaire** (texte déjà dans votre langue, reconnu sur le PC), **délai** avant l'apparition du bouton, **deuxième langue** utilisée automatiquement.
- Clic droit sur un lien → **Traduire le texte du lien**.
- Service Google plus fiable (requête simple pour les textes courts, message clair si le service refuse temporairement).

**Traducteur de scans** (repensé)
- **Fenêtre unique** : traduire les images de la page, **capture d'une zone** (Ctrl+Maj+S : dessinez un rectangle, puis « Traduire la zone » ou Annuler), langue des images, « Traduire vers », **traduction automatique des images d'un site**.
- **Icônes d'action** au survol d'une image traduite (désactivables) : original / traduction, **comparer** (glisser pour voir l'avant / après), relire l'image, copier le texte traduit, retirer.
- Bulles plus propres (taille du texte ajustée à la bulle, police au choix), **texte vertical** (japonais, coréen, chinois) et nouvelles langues : vietnamien, thaï, indonésien, allemand, italien, turc, polonais, ukrainien, hindi ; option « Lire aussi l'anglais ».
- Les images ajoutées pendant le défilement (webtoons) sont traduites aussi.

**Lumières tamisées** (repensées)
- Fenêtre avec interrupteur, **opacité et couleur en direct**, **protection des yeux** (filtre orangé réglable, Alt+F10), **lueur** autour de la vidéo, mode nuit sur ce site.
- **Outils vidéo** : vitesse, boucle, zoom, filtres, capture d'image (enregistrée dans Images\DrYAE), plein onglet, détacher, réinitialiser.
- Volume avec la molette sur la vidéo, empêcher la lecture automatique, fondu, clic sur la zone sombre (au choix).
- Raccourcis : Alt+↑ / Alt+↓ (opacité), Alt+F8 (opacité par défaut), Alt+F9 (garder l'opacité actuelle).
- **Mode nuit sur tous les sites**, avec horaire et sites exclus.

**Bloqueur de publicités**
- Fenêtre du bouclier : protection du site, **mode de filtrage par site** (Aucun, Basique, Optimal), éléments bloqués, masquer un élément, actualiser.
- La **liste de serveurs de Peter Lowe** est active par défaut (avec les filtres uBlock, EasyList et EasyPrivacy).

**Navigateur**
- Clic droit sur un lien : « Ouvrir dans un nouvel onglet », « Ouvrir dans un onglet privé » et « Copier le lien » en premier ; « Télécharger le lien avec DrYAE » est rangé avec « Télécharger l'image avec DrYAE ».
- Favoris : **Choisir un autre dossier…** ouvre une fenêtre avec le nom, l'adresse, l'arborescence des dossiers et **Nouveau dossier**.
- Historique, favoris, mots de passe : **sélection à la souris** (clic, ou glisser pour sélectionner plusieurs lignes).
- Connexion en deux étapes (adresse puis mot de passe, comme Google) : la liste des **comptes enregistrés** s'affiche dans le champ de l'adresse, et le mot de passe du compte choisi est proposé à l'étape suivante.

**Mises à jour**
- Le téléchargement de la mise à jour s'affiche dans le gestionnaire, dans une carte à part (progression, taille, vitesse).
- « Redémarrer et installer » installe **sans fenêtre d'installation** : DrYAE se rouvre normalement, avec vos réglages et **sans redemander la langue**.

### 🇬🇧 English
- New **extensions menu**: built-in and Chrome extensions in one place, with a pin to show or hide each one in the toolbar. Chrome extension pop-ups open under their button and fully on screen (maximized window, second screen).
- Reworked **Translator**: live translation window, more reliable selection button (hidden when the text is already in your language), delay option, automatic second language, per-site on/off, automatically translated sites, "Translate link text".
- Reworked **Image text translator**: single window, **area capture** (Ctrl+Shift+S), automatic translation per site, cleaner bubbles, vertical text, more languages, hover icons to compare original and translation.
- Reworked **Dimmed lights**: live opacity and color, eye protection, glow, video tools (speed, loop, zoom, filters, screenshot, fill tab), wheel volume, block autoplay, scheduled night mode.
- Ad blocker window with a **per-site filtering mode** (None / Basic / Optimal); Peter Lowe's list on by default.
- Context menu reordered; "Choose another folder…" bookmark dialog; mouse selection in lists; saved account chooser for two-step sign-in.
- Updates install **without an installer window** and keep your settings and language; the update download is shown in the manager.

## 1.6.4

### 🇫🇷 Français

**Pages de gestion du navigateur (dans un onglet, au lieu des petites fenêtres)**
- Historique, Favoris, Mots de passe, Extensions et Paramètres s'ouvrent maintenant dans un **onglet**, avec une barre de recherche (Ctrl+F) et une navigation à gauche.
- Les listes se gèrent **au clavier**, comme le gestionnaire de téléchargements : ↑ ↓, Maj+↑↓, Ctrl+clic, Ctrl+A, Entrée (ouvrir), Ctrl+Entrée (nouvel onglet), Suppr, F2, Ctrl+Z (annuler), Échap.

**Menu ⋮ réorganisé**
- Sous-menus **Mots de passe et saisie automatique**, **Historique** (avec les onglets fermés récemment), **Favoris**, **Extensions** ; **Effacer les données de navigation** ; **Traduire la page** ; **Aide**.

**Historique**
- Affichage **par date** ou **par site**, sélection multiple, suppression avec **Annuler**, « Plus de ce site », onglets fermés récemment.
- **Effacer les données de navigation** : période au choix (15 dernières minutes, dernière heure, 24 heures, 7 jours, 4 semaines, depuis le début) ; historique, cookies, cache, liste des téléchargements terminés, et plus.

**Favoris**
- **Barre de favoris** sous la barre d'adresse (Ctrl+Maj+B), avec dossiers, glisser-déposer et clic droit.
- Ctrl+D ouvre une petite fenêtre pour renommer le favori et choisir son dossier ; Ctrl+Maj+D ajoute tous les onglets.
- **Gestionnaire de favoris** (Ctrl+Maj+O) : dossiers, glisser-déposer, couper / coller, monter / descendre (Alt+↑↓), tri par nom, **import et export** au format HTML.

**Mots de passe et saisie automatique**
- Liste **par site** (« 2 comptes »…), fiche de chaque compte : identifiant, mot de passe, note, modifier, supprimer.
- **Vérification** : mots de passe **compromis** (fuites connues), **réutilisés** et **faibles**. Seuls 5 caractères d'une empreinte sont envoyés : le mot de passe ne quitte jamais le PC.
- **Windows Hello** (empreinte, visage ou code PIN) avant d'afficher, copier ou exporter un mot de passe (au choix).
- **Mot de passe fort proposé** sur les pages d'inscription.
- **Modes de paiement** : cartes enregistrées (chiffrées par Windows, sans le code CVC), remplies dans les formulaires après confirmation Windows Hello.
- **Adresses** : plusieurs adresses au lieu d'un seul profil.
- Paramètres : import / export .csv, raccourci sur le Bureau, suppression de toutes les données, **sites refusés**.

**Extensions intégrées** (activables, masquables de la barre d'outils, retirables)
- **Bloqueur de publicités** amélioré : listes au choix (traqueurs, bannières de cookies, éléments gênants, liste française, sites malveillants), **masquer un élément de la page** à la main (clic droit → « Masquer cet élément… »). Il peut être retiré pour utiliser sa propre extension de blocage.
- **Téléchargements par DrYAE** : désactivée, le navigateur télécharge lui-même les fichiers, comme un navigateur ordinaire (panneau de téléchargements, dossier au choix).
- **Traducteur** : bouton « Traduire » sur le texte sélectionné, traduction de la page entière avec « Afficher l'original », écoute du texte. Google Traduction, DeepL (clé personnelle) ou LibreTranslate.
- **Traducteur de scans** : lit le texte des images (mangas, manhwas, webtoons) sur le PC et place la traduction sur chaque bulle. Clic droit sur une image → « Traduire le texte de l'image ».
- **Lumières tamisées** : assombrit la page autour de la vidéo (Ctrl+Maj+L), automatique au démarrage d'une vidéo si souhaité, et **mode nuit** par site.
- **Image dans l'image** : bouton sur les vidéos (YouTube compris) pour les détacher dans une petite fenêtre (Ctrl+Maj+U).

**Paramètres du navigateur** (page complète, avec recherche) : démarrage, apparence, moteur de recherche, confidentialité, téléchargements, langues, extensions intégrées, système, réinitialisation, à propos.

**Connexion aux comptes**
- Pendant une connexion Google, l'onglet garde la même identité du début à la fin : la page ne se recharge plus en boucle et ne revient plus sur l'écran de l'adresse Gmail.
- Les fenêtres « Se connecter avec Google / Microsoft / Apple / Facebook… » s'ouvrent dans une vraie petite fenêtre reliée au site.

**Mises à jour** : l'icône de mise à jour s'affiche dès l'ouverture de DrYAE (navigateur et gestionnaire) et reste visible jusqu'à l'installation.

### 🇬🇧 English
- Browser management pages now open in a **tab**: History, Bookmarks, Passwords, Extensions and Settings, with search and full keyboard control (arrows, Shift/Ctrl selection, Ctrl+A, Enter, Del, F2, Ctrl+Z).
- Reorganized ⋮ menu with submenus (Passwords and autofill, History, Bookmarks, Extensions), Clear browsing data, Translate page and Help.
- History by date or by site; **Clear browsing data** with a time range.
- **Bookmarks bar** (Ctrl+Shift+B), bookmark edit bubble (Ctrl+D), bookmark all tabs (Ctrl+Shift+D), bookmark manager with folders, drag and drop, HTML import/export.
- Passwords grouped by site, **password check-up** (breached, reused, weak), optional **Windows Hello**, strong password suggestions, **payment cards** (without CVC) and multiple **addresses**, refused sites.
- **Built-in extensions** that can be turned off, hidden or removed: improved ad blocker (filter lists, hide an element by hand), Downloads with DrYAE (off = normal browser downloads), Translator, **Image text translator** for manga and webtoons, Dimmed lights with night mode, Picture-in-picture button on videos.
- Full browser **Settings** page with search.
- Google sign-in keeps the same identity for the whole sign-in; sign-in pop-ups open in a real small window linked to the site.
- The update icon is shown as soon as DrYAE opens and stays until the update is installed.

## 1.6.3 (correctif de la 1.6.2)

### 🇫🇷 Français
- **Paramètres** : le bouton Paramètres ne répondait pas quand la couleur d'accent de Windows était utilisée. C'est corrigé.
- **Démarrage avec Windows** : DrYAE reste bien caché dans les icônes de la barre des tâches, même si la fenêtre était agrandie la dernière fois.
- **Navigateur** : dans le menu ⋮, l'entrée **Téléchargements** (retour au gestionnaire) est mise en couleur pour être trouvée tout de suite.
- **Mises à jour** : juste avant une mise à jour, DrYAE fait une copie de sécurité de vos réglages, de la liste des téléchargements, de l'historique, des favoris et des mots de passe. Si un fichier manque après la mise à jour, il est repris automatiquement.

### 🇬🇧 English
- Fixed the Settings button not responding when the Windows accent color was in use.
- DrYAE now stays hidden in the taskbar icons when it starts with Windows, even if the window was maximized last time.
- Browser ⋮ menu: the **Downloads** entry (back to the download manager) is now highlighted.
- Before an update, DrYAE backs up your settings, download list, history, bookmarks and passwords, and restores any missing file afterwards.

## 1.6.2

### 🇫🇷 Français

**Démarrage avec Windows**
- Quand « Lancer DrYAE au démarrage de Windows » est coché, DrYAE démarre **caché dans les icônes de la barre des tâches**, sans ouvrir de fenêtre.
- Un clic sur l'icône DrYAE ouvre directement le **navigateur**.

**Gestionnaire de téléchargements, comme un dossier Windows**
- **Barre de commandes** : Nouveau, Copier, Copier le chemin, Renommer, Supprimer, Ouvrir, Pause, Reprendre, Propriétés, Trier, Affichage, Voir plus, Volet des détails.
- **Six affichages** : Grandes icônes, Icônes moyennes, Petites icônes, Liste, Détails (colonnes triables et redimensionnables), Contenu. Ctrl+molette ou Ctrl+Maj+2…8 pour changer.
- **Souris** : clic simple pour sélectionner, double-clic pour ouvrir, sélection au rectangle dans le vide, clic droit dans le vide (affichage, tri, coller un lien, tout sélectionner…), glisser un fichier terminé vers un dossier ou une autre application.
- **Raccourcis clavier de Windows** : Ctrl+A, Ctrl+C (copier le fichier), Ctrl+Maj+C (copier le chemin), Ctrl+V (coller un lien), Ctrl+Z (annuler le retrait), Suppr, Maj+Suppr, F2, F3, F5, Alt+Entrée, Alt+Maj+P, Début/Fin, flèches… **F1** affiche la liste.
- **Suppr** retire de la liste sans question, avec un bouton **Annuler** ; **Maj+Suppr** supprime aussi le fichier, après confirmation.
- **Barre d'état** en bas (nombre d'éléments, sélection et taille), police et couleur d'accent de Windows (option « Couleur de Windows »).

**Navigateur**
- **Souris** : boutons latéraux précédent / suivant, clic du milieu ou Ctrl+clic sur un lien (onglet en arrière-plan), clic du milieu sur un onglet pour le fermer, double-clic dans la barre d'onglets pour en ouvrir un, Ctrl+molette pour le zoom.
- **Vérification « Je ne suis pas un robot »** : le navigateur ne modifie plus les pages, garde la même identité partout et ne filtre plus rien pendant la vérification. La page ne devrait plus revenir sans fin à la vérification.
- **Extensions** : la boutique n'est plus filtrée par le bloqueur ; nouveau champ **Installer avec un lien** (lien de la boutique ou identifiant) si la page de la boutique ne s'affiche pas ; bouton *Réessayer* sur les pages en erreur.
- **Mots de passe** : **importer un fichier .csv** (exporté par un navigateur ou un gestionnaire de mots de passe) et **exporter en .csv**.

### 🇬🇧 English
- **Start with Windows:** DrYAE now starts hidden in the taskbar icons, with no window. Clicking the icon opens the browser.
- **Download manager that works like a Windows folder:**
  - a command bar and six views (large / medium / small icons, list, details with sortable columns, content);
  - Explorer-style mouse use: rectangle selection, double-click to open, right-click on empty space, drag files out;
  - standard Windows shortcuts (Ctrl+C copies the file, Ctrl+Z undoes a removal, Alt+Enter, F2, F5, Ctrl+Shift+2…8…);
  - a status bar and the Windows accent color.
- **Browser:**
  - mouse side buttons, middle-click / Ctrl+click on links, middle-click to close a tab, double-click on the tab bar, Ctrl+wheel zoom;
  - the "I'm not a robot" check should no longer keep coming back;
  - extensions can be installed from a link;
  - passwords can be imported and exported as .csv.

## 1.6.1

### 🇫🇷 Français

**Torrents plus légers**
- Nouveau moteur torrent **aria2** (natif et léger) : beaucoup moins de processeur et de batterie. Il ne tourne que pendant les téléchargements de torrents.
- Un lien `.torrent` ou `magnet:` cliqué dans le navigateur DrYAE ouvre le choix des fichiers **sur la page** : on ne quitte plus le site.

**Gestionnaire de téléchargements**
- **Raccourcis clavier** : Ctrl+A, Maj+clic, Ctrl+clic, ↑/↓, Entrée, Espace, Suppr, Maj+Suppr, F2, Ctrl+I, Ctrl+C, Ctrl+V… (**F1** affiche la liste complète).
- **Doublons** : si le même lien ou le même titre est déjà là, DrYAE demande : *Remplacer*, *Garder les deux (numéroter)* ou *Annuler*.
- **Corbeille** : demande de confirmation, avec la case « Ne plus prévenir ».
- Nouveau bouton **Navigateur** en haut à droite, et une vraie icône de paramètres, différente de celle du thème.

**Navigateur**
- **Nouveau menu ⋮** : historique, marque-pages, imprimer, enregistrer sous, traduire, zoom, plein écran, outils, aide…
- **Raccourcis clavier standards des navigateurs** (Ctrl+T, Ctrl+W, Ctrl+Maj+T, Ctrl+Tab, Ctrl+D, Ctrl+P, F11, F12…), même quand la page a le focus.
- **Paramètres propres au navigateur** : moteur de recherche, vie privée, bloqueur de publicités, mots de passe, extensions.
- Panneau **« Fichier(s) détecté(s) »** : taille estimée des flux vidéo, nombre de morceaux, résolution et durée. Boutons *Tout effacer*, *Réinitialiser* et *Trier*, filtre, et sélection de plusieurs fichiers.
- Les **tailles des vidéos** s'affichent désormais aussi sur les sites de streaming.

### 🇬🇧 English
- New native **aria2** torrent engine: much lighter on CPU and battery. Torrents clicked in the browser open the file picker **on the page**.
- Download manager: **keyboard shortcuts** (F1 shows the list), a **duplicate prompt** (replace / keep both / cancel), and a **confirmation before clearing** the list, with a "Don't ask again" option. The **Browser** button has moved to the top bar.
- Browser:
  - **new menu and standard browser shortcuts**, which also work while the page has focus;
  - its **own settings**, separate from the download manager's;
  - a new **Detected file(s)** panel showing estimated stream size, pieces, resolution and duration, with Clear all, Reset and Sort.
- Video sizes are now shown on streaming sites too.

## 1.6.0
- Première version publique : installateur avec choix de la langue (6 langues), mise à jour en un clic, bouton « Donner mon avis ».
- Titres des vidéos au lieu des liens, panneau **Informations** complet, barre latérale toujours visible.
- First public release: installer with language choice, one-click updates, feedback button.
