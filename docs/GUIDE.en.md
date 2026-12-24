# DrYAE user guide

*[Version française](GUIDE.md)*

## 1. Install
1. Download **DrYAE-Setup-x.y.z.exe** from [Releases](https://github.com/DrYAE-FPA/dryae/releases/latest).
2. Run it and pick your language from the list (English by default).
3. Accept the license and follow the steps. The installer adds a Desktop shortcut and a Start menu entry.

Windows may show "Windows protected your PC" because the app isn't signed by a paid publisher. Click **More info → Run anyway**.

**Portable version:** unzip it and run `DrYAE.exe`. Nothing needs to be installed, but one-click updates aren't available.

## 2. The download manager
The download manager works like a Windows folder:
- **on the left**, filters: All, Downloading, Finished, Paused, Scheduled and Failed, plus types (Torrents, Online videos…) and categories (Videos, Music, Documents…);
- **at the top**, **Add**, **Resume all**, **Pause all** and search (Ctrl+F or F3);
- **the command bar**: New, Copy, Copy path, Rename, Delete, Open, Pause, Resume, Properties, **Sort**, **View**, ⋯ (more commands) and **Details** (details pane);
- **in the middle**, the list, and **at the bottom** the status bar (item count, selection and size).

### Views
**View** offers Large icons, Medium icons, Small icons, List, Details and Content. You can also use **Ctrl+wheel** or **Ctrl+Shift+2…8**. In Details view, click a column header to sort, and drag its edge to resize it.

### Mouse
- **Click** selects. **Ctrl+click** and **Shift+click** select several items.
- **Double-click** opens a finished file (or the properties of a download in progress).
- **Drag on empty space** to draw a selection rectangle.
- **Right-click** an item for open, folder, pause, rename, copy, remove… **Right-click empty space** for view, sort, paste a link, select all and refresh.
- **Drag a finished file** to a folder, the desktop or another app to copy it.

### Deleting
- **Del** or **Shift+Del** opens a small "Remove from the list" window. The box **Also delete the file from the computer** sends the file to the **Windows Recycle Bin** (you can still get it back). It is ticked automatically with Shift+Del; otherwise DrYAE remembers your last choice.
- Without the box, only the item leaves the list: an **Undo** button appears for a few seconds; **Ctrl+Z** does the same.

### Add a download
- **Add → Link:** paste one or more addresses, one per line. You can choose the folder, the file name, the number of connections and a speed limit.
- **Drag and drop:** drop links or `.torrent` files onto the window.
- **Clipboard:** when you copy a link, DrYAE offers to download it. You can turn this off in Settings.
- **Batch:** an address containing `[1-50]` is expanded to 1, 2, 3… up to 50.

### Duplicates
If a file is already in the list or already downloaded (same link or same title), DrYAE always tells you, whether you add it from the manager or from the browser: **Open the file**, **Download anyway**, **Replace** or **Cancel**. If the file was deleted from the computer, DrYAE offers **Download again**. Tick "Always do this" to stop being asked. With several links, a single question groups all duplicates.

### When a download fails
DrYAE explains the problem in plain words (in your language) and offers a button to fix it: **Choose another folder** (disk full, forbidden folder or USB drive removed), **Free up space**, **Find the link on the page** (expired link), **Allow DrYAE in the firewall** (torrents), **Retry**. If the internet is down or the site has a temporary problem, DrYAE **resumes on its own** when the connection is back. Before a big download, DrYAE checks there is enough free space.

### Scan a downloaded program
For an .exe, .msi, .zip, .rar… file: right-click → **Scan with Windows antivirus** (or the button in Details). DrYAE shows Microsoft Defender's result.

### Clearing the list
The **trash** button at the top removes finished downloads from the list (the files stay on disk). It asks first; tick "Don't ask again" to skip the question (turn it back on in Settings → General).

### If a link expired
Right-click → **Refresh link** and paste a new link to the same file. The download resumes where it stopped.

## 3. Videos (MP4 / MP3)
1. Open the **DrYAE browser** with the button on the left or Ctrl+B, then go to the video page.
2. Click the **download icon** at the top right. The small number is the count of videos found.
3. The **Choose a format** panel shows:
   - **Video · MP4**, with the quality (1080p, 720p…) and the size of each file;
   - **MP3 audio** at 320, 192 or 128 kb/s, or M4A without re-encoding;
   - the files detected during playback.
4. Click **Download**. It keeps running in the background while you browse.

The **Choose a format** window opens as a **small floating window** that does not lock the page: you can keep reading or browsing while it analyzes, and move it by its title bar.

**More options** lets you change the name, folder or speed, add the download paused, or schedule it.

If no video is found, start playing it, then try again. If a YouTube video stops downloading, go to **Settings → Downloads → Update yt-dlp**.

DRM-protected videos (Netflix, Disney+…) cannot be downloaded.

- **Turbo mode (1.7.1)**: ⚡ Turbo button under the speed. OneDrive paused and Windows Update stopped (with your approval) during downloads; everything comes back by itself. **Folders**: Settings → General → "Folder for each category"; "Use this folder for the next downloads" box under "Save to".

## 4. Torrents
- Use **Add → Torrent**, click a `magnet:` / `.torrent` link in the DrYAE browser (the file picker opens on the page, you stay there), or drop a `.torrent` file.
- The torrent engine (aria2) is native and very light: it only runs while torrents are downloading.
- DrYAE reads the file list. Tick the files you want. For a magnet link, a counter shows the peer search ("Searching for peers… 12 s") with a **Cancel** button. If nobody is found after 30 seconds, DrYAE explains how to allow its torrent engine (aria2c) in the Windows firewall.
- **Add window (1.7.1)**: on the left, **Save to** (Torrents folder by default; open the list to pick a category's folder, or **Browse**), the options (start or not, top of the queue, first and last pieces first…) and the torrent's information; on the right, the files as a tree, with a filter. **Don't show again** adds the next torrents right away; to see the window again: Settings → Torrents.
- If you add a torrent that is already there, DrYAE says so and offers to **add its trackers** to the existing download (often faster).
- **Sequential download** lets you watch a video while it downloads: tick “Sequential” (torrent details → Files), then right-click the torrent → **Play while downloading**.
- Seeding after the download and the share ratio are set in Settings → Torrents. In a **torrent's details**, you can also **stop seeding after a chosen time** (in minutes), in addition to stopping at a ratio.
- **Faster (1.7.1)**: DrYAE opens the torrent port on your router by itself (UPnP or NAT-PMP). The **Settings → Torrents → Incoming connection** indicator tells you whether it is open; otherwise it explains what to do (turn on UPnP on the router, "Allow in Windows Firewall" button, or address shared by your provider). 3 torrents run at the same time (adjustable), the most advanced first.

## 5. The built-in browser
- **Tabs:** Ctrl+T for a new tab, Ctrl+Shift+N for a private tab, Ctrl+W to close. Drag tabs to reorder them. A tab only loads when you open it.
- **Mouse:**
  - side buttons go to the previous / next page;
  - middle-click or Ctrl+click a link to open it in a background tab;
  - middle-click a tab to close it;
  - double-click the tab bar to open a new tab;
  - Ctrl+wheel zooms.
- **⋮ menu:** new tab, private tab, **Passwords and autofill**, **History** (with recently closed tabs), **Downloads**, **Bookmarks**, **Extensions**, clear browsing data, zoom, print, translate page, find, save as, more tools, help, **Settings**.
- **Management pages:** History (Ctrl+H), Bookmarks (Ctrl+Shift+O), Passwords, Extensions (Ctrl+Shift+X) and Settings open in a tab. They work with the keyboard like the download manager: ↑ ↓ to move, Shift+↑↓ or Ctrl+click to select, Ctrl+A select all, Enter open, Ctrl+Enter new tab, Del delete, F2 edit, Ctrl+Z undo, Ctrl+F search.
- **History:** by date or by site; "Clear browsing data" (Ctrl+Shift+Del) with a time range (15 minutes, 1 hour, 24 hours, 7 days, 4 weeks, all time).
- **Bookmarks:** the star (Ctrl+D) adds the page and lets you choose its name and folder; Ctrl+Shift+D bookmarks all tabs; Ctrl+Shift+B shows the **bookmarks bar** (drag and drop, right-click, folders). The bookmark manager organizes, sorts, imports and exports (HTML file).
- **Detected file(s):** the download button lists everything the page plays, with the size (estimated "~" for streams), the number of pieces, the resolution and the duration.
- **Passwords:** after you sign in, DrYAE offers to save the password; on a sign-up page it suggests a strong password. Passwords are encrypted by Windows on your PC. The Passwords page groups them by site and offers:
  - **Check-up**: breached, reused or weak passwords;
  - **Payment methods** (cards, without the CVC) and **Addresses**, offered in forms;
  - **Settings**: Windows Hello before showing a password, .csv import/export (url, username, password columns), refused sites.
- **At startup**, DrYAE opens the browser. To open the manager instead: manager settings → General → "When DrYAE starts, open".
- **Extensions menu** (3-block button): all extensions, built-in and Chrome. Click an extension to open it, the **pin** to show or hide it in the toolbar, ⋮ for its options. **Drag** a menu row, or a toolbar button, to change the order.
- **Built-in extensions** (turn on/off, pin, remove, options):
  - **Ad blocker**: the shield opens a window with site protection, the **filtering mode** (None, Basic, Optimal), the number of blocked items and "Hide an element";
  - **Downloads with DrYAE**: when off, the browser saves files itself (downloads button in the toolbar);
  - **Translator**: select text and click the button that appears; the translator window picks up the text selected on the page and translates what you type as you type, translates the page (Ctrl+Shift+E) and can translate a site automatically. A **second language** is used when the text is already in the first one. Right-click a link → "Translate link text";
  - **Image text translator**: the image language is detected automatically ("Automatic") and the text is translated into French, or into English if it is already French. Toolbar button for all images, **Ctrl+Shift+S** to translate an area (draw a rectangle, then "Translate area"), or right-click an image. When hovering a translated image, icons let you see the original, **compare** by dragging, read again or copy the text;
  - **Dimmed lights** (Ctrl+Shift+L): opacity (Alt+↑ / Alt+↓), color, eye protection (Alt+F10), glow, video tools (speed, loop, zoom, filters, screenshot, fill tab), night mode per site or everywhere (with a schedule);
  - **Picture-in-picture**: button on videos, or Ctrl+Shift+U.
- **Lists (history, bookmarks, passwords)**: click a row to select it, or hold the click and drag to select several (Ctrl to add).
- **Bookmarks**: in the star bubble, "Choose another folder…" opens a window with the name, address, folders and "New folder".
- **Two-step sign-in** (address, then password): clicking the address field shows your saved accounts for that site.
- **Chrome extensions:** open the Chrome Web Store from the Extensions page, then click "Add to Chrome". If the store does not show, paste the extension's link (or ID) into **Install from a link**.
- If a "Are you human?" check doesn't pass, use **⋮ → Open this page in Chrome** with the DrYAE extension (see section 7).

- **Click in the page:** extension windows and menus close.
- **Bookmarks bar:** drag a bookmark or folder to move it (or right-click → Move left / right).
- **Dimmed lights:** "Lights off" stays on for every page and tab until you turn the lights back on; **eye protection** no longer gets in the way of pages.

## 5a. Tabs, reading and tools (new in 1.6.9)
- **Right-click a tab:** new tab to the right, duplicate, mute, **show side by side**, **add to a group**, group tabs by site, close others…
- **Tab groups:** a name and a colour; click the group name to collapse it.
- **Side-by-side view:** two tabs in the same window; drag the middle bar to set the width (double-click: half and half).

![Side by side](images/cote-a-cote.jpg)

- **Search tabs:** Ctrl+Shift+A (type a few letters, Enter). Or use the magnifier at the end of the tab bar. **Right-click "+"**: private tab or tab in a container.
- **Tab hover preview:** page image, address and memory used.
- **Side panel** (icon bar at the far right of the window): bookmarks, history, workspaces, collections, offline pages, **notes** attached to each page, My comics.
- **Reading mode** (F9): only the article text, without ads, with your choice of size, colours and font. **Read aloud** (F8) uses the Windows voices.

![Reading mode](images/mode-lecture.jpg)

- **PDF reader:** highlight, write, draw, add an image or a **signature**, then **Save** the edited PDF. DrYAE **reopens each PDF at the last page read**.

![PDF reader](images/lecteur-pdf.jpg)

- **More tools** (⋮ menu): full-page screenshot, keep a page to read offline, page QR code (to open it on a phone), task manager (Shift+Esc).
- **Copy text from an image:** right-click the image.
- **Search keywords:** type "yt cat" in the address bar to search "cat" on YouTube (set them in Settings → Search engine).
- **New tab page:** **Customize** button (background image, size and choice of shortcuts; drag to move them).
- **Performance** (Settings → Tabs and performance): memory saver (sleeping tabs), energy saver on battery, data saver, vertical tabs.
- **Profiles** (⋮ menu → Profiles): each profile has its own bookmarks, passwords, cookies, history and downloads, in its own window.
- **Image text translator:** bubbles are found one by one (the translated text takes the bubble's colour), translated together in reading order, and an image already translated shows at once. **Right-click a bubble** to fix the text or the translation, or add a word to the **glossary** (character names…). For Korean, Russian, Arabic, Thai or Hindi, download the **reading model** once from the image text translator window.
- **Image text translator:** it turns on **only when you click** its button. The original text is erased inside the bubble and the translation is written in its place, in a comic font, never bigger than the original and without breaking words. In English, misread letters and words split at the end of a line are fixed before translating; "SFX" notes are not translated.
- **Image text translator, small text:** when a site protects its images, DrYAE redraws the area larger before reading it. Black bubbles (white text) are recognized. "SFX" notes, drawn Japanese letters and shouts (AHHH, HEHE…) are not translated. By default, the AI (if you turned it on) only gets the difficult pages. **Right-click a bubble → "Keep this image to improve it"**: the image is saved in Documents\DrYAE\Images à améliorer, nothing is sent.
- **Image text translator, comics in French:** solid-colour bubbles are recognized, French reading is fixed (mixed-up letters, glued words) and drawn sound effects stay intact.
- **Side-by-side view:** the ⋮ button on the divider (or a right-click on the divider) lets you swap sides, choose the width, scroll both sides together, separate the tabs or close one side.

## 5a+. Work and study (new in 1.7.0)
- **Workspaces** (side panel, four-squares icon): name your open tabs ("Maths revision", "Year 9 class"…) and click **Save**. Later, **Open** reopens them as they were, **Replace tabs** closes the open tabs and puts the space's tabs instead, **Update** saves the current tabs into the space.
- **Collections** (side panel): right-click a page, **selected text** or an **image** → **Add to a collection**. You can also write notes, reorder items, then **Export to Word** or **Export to PDF** (headings, passages, images and page addresses).
- **Cite this page** (right-click in the page, or ⋮ menu → More tools): the reference is ready in **APA**, **MLA** and **ISO 690**. Check the author, title and date found on the page; **Copy** keeps the italics for Word.
- **Highlight**: select a passage, right-click → **Highlight** (yellow, green, blue or pink) or **Highlight and add a note**. Highlights come back every time you visit the page. Click a highlighted passage to change its colour, write the note or remove it. They are listed in the side panel, **Notes** tab.
- **Hide an annoying element** (banner, video that follows the page): right-click → **Hide this element…**, for good on that site.
- **Containers**: right-click a tab → **Reopen in a container**. The tab has its own cookies: you can be signed in to two accounts on the same site at once. A coloured line under the tab shows the container. Names and clearing: Settings → **Work and study**.
- **Command palette: Ctrl+K**. Type the name of an action ("reading mode", "side by side", "clear cache"…) then Enter. Change the shortcut in Settings → Keyboard shortcuts.
- **Calculations and conversions in the address bar**: "15% of 2400", "5 km in miles", "100 °F in °C", "30 euros in FCFA". The result appears under the bar; click it to copy.
- **Video speed** (×0.5 to ×3): right-click the video → **Playback speed**, or ⋮ menu → More tools. The speed is remembered for the site. In the **manager's player**, choose the speed at the top right (keys < and >).
- **Presentation mode** (⋮ menu → More tools): the page full screen, without bars, with a large cursor. Hold **Alt** and move the mouse to point out a passage (the yellow trail fades by itself). Notifications are muted. **Esc** to exit.
- **DrYAE windows in the page** (fix the bubble, glossary, note): always whole on screen; drag an empty part to move them. Extension window: hold **Alt** and drag it.
- **Ad tabs**: if a click on the page opens another site in a new tab (without you clicking a real link), DrYAE blocks it and offers **Open** just in case. Setting: Settings → Privacy and security.
- **Focus mode** (⋮ menu → More tools → Focus mode…): choose the work and break lengths and the list of distracting sites, then **Start**. During work these sites are blocked in every tab; the timer shows in the toolbar (click it to skip to the break or stop). Break reminders are paused during this mode.
- **Break reminders**: every 20 minutes, "look into the distance for 20 seconds"; every hour, "stand up". Adjust or turn off in Settings → **Work and study**.
- **Inactive tabs**: DrYAE offers to tidy up tabs you haven't opened for 7 days; they stay in **Workspaces → Inactive tabs** so you can reopen them.
- **History**: search also finds a page by a word in its text. The text stays on your PC, never for private tabs.
- **Spell checker** in page text boxes, with suggestions on right-click.
- **Default browser**: Settings → **Default browser** → **Set as default** (or the line at the top of the ⋮ menu, or the small window on opening, which can be turned off) (Windows always asks you to confirm). Links opened from Word, Discord or your e-mails then open in DrYAE. Not possible with the portable version.
- **Image text translator:** character names and shouts are no longer translated; in **Glossary**, **Never translate** keeps a phrase as it is. For English and French, the **"Latin-script languages" reading model** (offered once) reads bubbles better. The translator no longer sees the **dimmed lights** veil: the lights stay on screen during translation.
- **Image text translator, fix from the page:** once the translator is on, double-click a word in a bubble (or select several words): **Add to glossary**, **Never translate** or **Fix the bubble**. The **Text read** button in the translator bar shows the original text in every bubble.
- The **Extensions** button panel now only shows turned-on extensions; turn the others back on in **Manage extensions**.
- The **bookmarks bar** (Ctrl+Shift+B) stays hidden as long as no bookmark is placed on it; it appears as soon as you add one. **Other bookmarks**: at the end of the bookmarks bar (1.7.3). A **"side panel" button** in the toolbar, just before the ⋮ menu, hides or shows the side panel in one click (1.7.5).
- **Go back to a specific page in the tab** (1.7.5): **long-press** (hold the click for a moment) — or **right-click** — on the **Back** or **Forward** arrow; the list of pages already visited in the tab appears, click the one you want.
- **New window**: Ctrl+N (or ⋮ menu → New window). To send a tab to a new window: right-click the tab → **Move to a new window**. A window's cross closes only that window; when the downloads are shown and tabs are open, the cross takes you back to the browser.

## 5a++. Comics, manga and on-device translation (1.7.0)

- **Open a comic**: Settings → Image text translator → "Read a comic or manga" → "Open a file…" (.cbz, .cbr, .cb7) or "Open a folder…". In File Explorer: right-click the file → "Open with" → DrYAE.
- **Read**: at the top, pick "Continuous scrolling", "Page by page" or "Two pages", and the reading direction ("Right → left" for manga). Arrow keys ← →, or click the left / right half of the page. DrYAE remembers where you stopped.
- **Translate**: "Image text translator" button in the toolbar. The next pages are translated ahead.
- **Save the translation**: Image text translator window → "Save the translation (.cbz)" or "(PDF)". Only for your own files, or files you have the right to copy.
- **On-device translation**: Settings → Translation → "On-device translation". Nothing is sent online. A model is downloaded once per language pair.

## 5a+++. My comics, books, Media control and side bar (1.7.3)

- **Side bar on the right** (as in Firefox): a column of icons **hidden by default**, which slides in when you press the "side panel" button (toolbar, just before the ⋮ menu): Bookmarks, History, Workspaces, Collections, Offline, Notes, **Passwords**, and **My comics** last. One click on an icon opens its panel, a 2nd click closes it. At the very bottom, a **gear** opens **"Customise the side panel"**: tick which tools to show and **move the panel to the left or right**. Bookmarks: search, "Bookmarks toolbar" and "Other bookmarks". History: search, pages grouped by day, ⋮ button to sort (date, site, date and site, visit date, most visited) or clear the history. **Other bookmarks** is also at the end of the bookmarks bar.
- **New formats**: .cbt, .tar, .tar.gz, .bz2, .xz, .cab, .lzh, .arj, .epub, .tif (multi-page too), archives inside an archive (one chapter per archive) and chapter folders. A **PDF** can be read as a comic: right-click in the PDF → "Read as a comic". A text .epub opens in the **book reader** (A− / A+, font, light / sepia / dark, width, table of contents, position kept). .cba files (ACE format) are not supported: convert them to .cbz.
- **Comic reader**: a light bar at the top (chapter, "Display" and "Direction" in small windows, ▶ auto-scroll and its speed, bookmark, magnifier, **⇩ export**, full screen). The background follows DrYAE's theme. In **single** or **double page** mode, the ▶ button starts a **slideshow**: pages turn by themselves after a delay (set by the speed; + and − to change it), different from the continuous webtoon scroll. The **⇩** button exports the open comic **to PDF** (one page per image) or to a **folder of images**. **Comic settings** (P key, or at the top of My comics): page layout, page size, image, shortcuts (every key can be changed) and behaviour. In single or double page mode, a **progress bar** grows when the mouse passes over it; keep the mouse on a box to see the page. Thumbnails: T key.
- **My comics** (last icon of the right bar): your comics and books with their cover, by series; "Add a folder"; "Continue reading"; right-click: read / unread, show in folder, remove. On an online series page: **Follow this series** (DrYAE checks every 6 hours and tells you about new chapters) and **Download this chapter (.cbz)** (only what you have the right to copy).
- **Media control** (replaces "Picture in picture"): as soon as a tab has a video or a sound, a button appears in the toolbar. One card per tab: play / pause, ±10 s, progress bar, previous / next, picture-in-picture, and **the video's picture at this moment** (saved in Pictures › DrYAE and copied).
- **Live captions** and **Live translate** (in Media control, for all videos): the words show under the video, translated into the chosen language. Without subtitles in the video, the voice is recognised on your PC (45 MB model downloaded only once; the sound is never sent). Size and background: "Caption settings".
  - On **YouTube** (videos and Shorts), DrYAE asks YouTube for its subtitles already translated: the translation follows the voice. Without subtitles, the voice is recognised on the PC: "Fast" (45 MB) or "Accurate" (95 MB) in Settings → Picture in picture; the text comes a few seconds late.
- **Scan translator**: on a chapter, pages are translated one by one from the one you are reading ("Page 3 of 27"). Ads, credits and galleries are left aside; hover over a picture → "Translate this image". Bubbles cut between two pieces of a webtoon are read as a whole; text written on the artwork is erased and the drawing rebuilt (Settings → Scan translator → "Erase text written on the artwork"). "Area" (Ctrl+Shift+S) takes the whole bubble. New: save to an **image folder**.
- **Passwords** (key icon of the right bar): one card per password (site, username, hidden password with copy and show, "Edit"), "All" / "Alerts" filter and a ⋯ menu (add, import a CSV, export, check, options). Showing or copying asks for Windows Hello if it is turned on.
- **Dimmed lights**: 1 click on the bulb dims or restores, 2 clicks open the settings. The veil follows the window size.
- **Reports**: a problem detected by DrYAE comes with a description already written and three short questions to fill in.

## 5a++++. PDF reader and My library (1.7.4)

- **PDFs on your computer** open in DrYAE's PDF reader. At the top right, the **"Tools ▾"** button gathers every tool; **Ctrl+K** finds a tool by its name ("merge", "voice"…).
- **View**: **Dark**, **Sepia** or **Theme** pages (only the background and the text change, images keep their colors), **Invert colors**, **Continuous / Single page / Two pages / Book** layout (remembered for each PDF), **Trim white margins**, **Reading mode** (text put back into paragraphs, A− / A+), **Read aloud** (Windows voices, highlighted sentence, speed).
- **Translate, read, compare**: **Translate the page** (the Scan translator, page by page); select a sentence to translate it; **Make text searchable** for a scanned PDF (all pages, some pages or every PDF in a folder; image cleaned and straightened; doubtful words checked); **Copy an area** (text or image); **Compare with another version** (added words in green, removed in red, list of changes); **Measure** a distance or an area (with a scale for plans).
- **Edit and save** (always a new PDF, next to the original): **Edit a text** (the old text is hidden, not erased); **Erase permanently** (the black areas really remove what is underneath, then DrYAE checks); **Organize pages** (blank page, pages from another PDF, extract, split); **Merge** (one bookmark per file); **Header, footer, watermark, page numbers**; **Save as images**; **Create a PDF from images**; **Export text** (Word with headings, or plain text); **Reduce size**; **Protect with a password**.
- **Document**: **Properties** (title, author, language…), **PDF permissions** (what is forbidden; lifted only with the owner password), **Clean** before sending, **Export / import comments**, **Check accessibility**.
- **Reader**: **History** (go back to an action, reopen a saved version), **Read as a comic**, **Keyboard shortcuts** (those already used by DrYAE are refused). A protected PDF: DrYAE asks for its password once, and the saved file stays protected.
- **Backup copy**: your annotations are kept every minute. If you close an annotated PDF without saving it, DrYAE warns you and offers to recover them the next time it opens.
- **Browser menu** (⋮): three big buttons (New tab, New window, Private browsing), then "Your DrYAE" and "Tools and actions"; Settings, Help and Quit at the bottom.
- **Videos**: the detector also finds videos sent without the right type and HLS / DASH playlists without an extension; public **Vimeo** videos download without an account. On narrow videos (Shorts, TikTok), the "Download this video" button shrinks to an icon.
- **My library** (formerly "My comics"): collapsible sections (they stay as you leave them), **Recent documents** reopened at the right page, **Search a word in my PDFs**, **Images → PDF**. Settings → **"Open PDFs from My library with"**: PDF reader or comic reader; in the comic reader, 📄 goes back to the PDF reader at the same page.

## 5a+++++. Privacy, lock and downloads (1.7.5)
- **Stronger privacy**: "HTTPS only" and "Ask sites not to track me" are on by default. **Block other sites' cookies** stops trackers from following you from site to site; if a sign-in stops working, the **padlock** lets you allow them for that site only. The padlock also shows the **certificate details**, with a warning badge (red: problem, orange: expires soon).
- **Lock private items** (Browser settings → Privacy): after a few minutes of inactivity, or when Windows is locked, DrYAE asks for **Windows Hello** before showing private tabs, passwords and history. Without Windows Hello, a **backup code** (4 to 12 digits) replaces it.
- **Downloads**: **metered connection** (DrYAE protects your data plan when you share your phone's connection), **per-site speed and connection limits**, **move finished files** to another folder, **restart from zero** a link that can't be resumed, and a **choice of sounds**. **Installers** get the right extension (.exe, .msi) even when the site doesn't provide it.
- **Detection**: **Page links and resources** (all links sorted by type, search across linked pages), file types **set per site**, **sort by quality** and filters, **size** shown, **batch of copied links**, and **record a video while it plays** (advanced setting; DRM-protected videos are not affected).
- **Browser**: **pages to read offline** in My library, **customisable big menu buttons**, and new **themes** (Sepia, Mint and "My theme" where you pick your colours).

## 5b. Accessibility
Settings → **Accessibility**: DrYAE text size (up to 200%), **high contrast** (or as Windows), **easy reading** (simple font and wider letter spacing, helpful for dyslexia), **reduce animations**, **simple mode** (only the essential buttons). Everything also works from the keyboard: Tab, arrows, Esc, F6 (address bar → buttons → page), Alt+F (menu). DrYAE works with screen readers (NVDA, Narrator). Your own shortcuts: Settings → **Keyboard shortcuts**.

## 5c. Privacy and security
- **No ads, no account, no data collection.** Settings → Privacy and security → **What DrYAE sends to the internet** lists everything that goes out, with a switch for each one.
- **Dangerous sites:** DrYAE warns you before opening a site known for scams or viruses. The list is kept on your PC: the addresses you visit are sent to no one.

![Dangerous site](images/site-dangereux.jpg)

- **Address bar padlock:** camera, microphone, location, notifications (blocked by default), clipboard, pop-ups, cookie refusal, clear site data.
- **Cookie banners:** DrYAE clicks "Reject" for you when possible.
- **Downloaded files checked:** at the end of each download, DrYAE reads the file's real type. A program disguised as a video, a double extension ("film.mp4.exe") or a reversed name is renamed to ".bloque" and a window offers to delete it; "Open" asks for confirmation first. Programs and archives are scanned by the Windows antivirus, and every file gets Windows' "comes from the Internet" mark. Settings: Settings → Privacy and security.
- **Safety check** in one click: version, weak or reused passwords, extensions with wide access, active protections.

![Safety check](images/controle-securite.jpg)

- **Export / import all my data** (Settings → System): a single file, protected by a password if you include your passwords. **Import from another browser**: bookmarks and history from Chrome, Edge, Brave, Opera, Vivaldi or Firefox.

## 6. Scheduler and limits
- **Scheduler:** set a start time, an end time and the days. DrYAE can also shut down the PC at the end.
- **Speed limit:** use the meter at the bottom left, or Settings → Speed & network. There is also a daily quota in MB.
- **Auto shutdown:** DrYAE can turn off the PC when all downloads are finished. You get 60 seconds to cancel.

## 7. Chrome extension (optional)
It sends Google Chrome downloads, videos and magnet links to DrYAE.
1. Go to Settings → **Chrome extension → Open the extension folder**.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the **Extension Chrome DrYAE** folder.
4. Pin the DrYAE icon. DrYAE must be open to receive downloads.

## 8. Useful settings
- **General:** language, download folder, start with Windows, keep DrYAE in the system tray. When DrYAE starts with Windows, it stays hidden in the taskbar icons; click its icon to open the browser.
- **Downloads:** connections per file (up to 32), simultaneous downloads, what to do if the file already exists, default MP4/MP3 quality.
- **Appearance:** light, dark or black (AMOLED) theme, and accent color (Windows' own color by default).
- **About:** version, **Check for updates**, **Give feedback**, licenses.

## 9. Updates, feedback and problems
- When a new version is out, an **Update** banner appears. Click it: the download shows in the manager. Then click **Restart and install**: DrYAE installs without any window and reopens with your settings and language.
- **Give feedback** opens the [Issues](https://github.com/DrYAE-FPA/dryae/issues) page to suggest an idea.
- **Report a problem…** (⋮ menu → Help, or manager settings → About) creates a small report on your Desktop (versions, Windows, latest errors — no passwords, no history, no full addresses) and opens the issue page. Attach the file to your message.
- **Help improve DrYAE** (Settings → System, asked the first time DrYAE opens): if you agree, when a problem happens DrYAE prepares a prefilled GitHub report; you read it and send it yourself. Nothing is sent on its own. In the image text translator, "Fix the bubble" → **Report this translation** does the same for a wrong translation (text read and translation only).

## 10. Keyboard shortcuts
Press **F1** to open this guide inside DrYAE; the full list of shortcuts is at the top of the guide. You can choose your own shortcuts: Settings → Keyboard shortcuts.

**Download manager (Windows shortcuts):** Ctrl+A (select all) · Ctrl+click / Shift+click · arrows and Shift+arrows · Home / End · Enter (open) · Space (pause/resume) · F2 (rename) · Del (remove from list) · Shift+Del (delete permanently) · Ctrl+Z (undo remove) · Ctrl+C (copy the file) · Ctrl+Shift+C (copy path) · Ctrl+V (paste a link) · Alt+Enter (properties) · Alt+Shift+P (details pane) · Ctrl+Shift+2…8 (views) · F3 / Ctrl+F (search) · F5 (refresh) · Ctrl+E (folder) · Ctrl+N (add link) · Ctrl+T (torrent) · Ctrl+O (.torrent file) · Ctrl+B (browser) · Esc.

**Browser (standard shortcuts):** Ctrl+T · Ctrl+Shift+P (private tab) · Ctrl+W · Ctrl+Shift+T (reopen closed tab) · Ctrl+Tab · Ctrl+1…9 · Ctrl+L / F6 · Ctrl+K (command palette; in a PDF: find a reader tool) · Ctrl+F / F3 · F5 / Ctrl+R · Alt+←/→ · Ctrl+D · Ctrl+H · Ctrl+J (download manager) · Ctrl+Shift+Y (detected files) · Ctrl+P · Ctrl+S · Ctrl+U · Ctrl+M (mute) · Ctrl+ +/−/0 · F11 · F12 · Ctrl+Shift+Del · Ctrl+Shift+Q.

## Responsible use
Only download content you have the right to copy: your own files, free content, or content you are allowed to download. Follow the terms of service of the sites you visit.
