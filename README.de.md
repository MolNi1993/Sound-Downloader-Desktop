<p align="center">
  <img src="docs/icon.png" width="112" alt="Sound Downloader Desktop App-Symbol">
</p>

<h1 align="center">Sound Downloader Desktop</h1>

<p align="center">
  <b>Lädt alle Klänge einer Liste von Freesound, BigSoundBank und OpenGameArt herunter und sortiert sie in Ordner</b><br>
  Windows · Linux · macOS · eigene Konten · 11 Sprachen
</p>

<p align="center">
  <a href="LICENSE"><img alt="Lizenz: Apache-2.0" src="https://img.shields.io/badge/License-Apache--2.0-blue"></a>
  <img alt="Windows, Linux und macOS" src="https://img.shields.io/badge/Windows%2010%2B%20%7C%20Linux%20%7C%20macOS%2013%2B-0b5563">
  <a href="../../releases/latest"><img alt="Version 3.0" src="https://img.shields.io/badge/Version-3.0-success"></a>
  <img alt="Internet: nur Freesound, BigSoundBank und OpenGameArt" src="https://img.shields.io/badge/Internet-Freesound%2C%20BigSoundBank%20%26%20OpenGameArt%20only-lightgrey">
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.fr.md">Français</a> ·
  <b>Deutsch</b> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh.md">中文</a> ·
  <a href="README.hi.md">हिन्दी</a>
</p>

---

Du hast eine Seite voller Links zu Klängen, etwa für ein Spiel, einen Film oder ein Hörspiel, und möchtest nicht jeden einzeln anklicken. Öffne die Seite in Sound Downloader Desktop: Das Programm liest die Links, lädt die Klänge mit deinen eigenen Konten herunter und legt sie in einen Ordner je Überschrift, dazu eine `Credits.txt` mit Urheber, Lizenz und Quelle. Es ist die Desktop-Ausgabe der Android-App Sound Downloader.

**Download:** Die Dateien für Windows, Linux und macOS liegen auf der [Releases-Seite](../../releases/latest). Benötigt mindestens Windows 10, macOS 13 oder ein aktuelles 64-Bit-Linux.

<p align="center">
  <img src="docs/screenshots/1-list.png" width="49%" alt="Eine geladene Liste">
  <img src="docs/screenshots/2-download.png" width="49%" alt="Ein laufender Download">
  <img src="docs/screenshots/3-bigsoundbank.png" width="49%" alt="Der Schritt bei BigSoundBank">
  <img src="docs/screenshots/4-settings.png" width="49%" alt="Einstellungen">
</p>

## Funktionen

- Liest HTML-Seiten, Text- und Markdown-Dateien; Überschriften werden zu Ordnern
- Zeigt Fortschritt, vergangene Zeit und Restzeit; macht nach einem Stopp oder Verbindungsabbruch weiter
- Schreibt Urheber, Lizenz und Quelle jedes Klangs in die `Credits.txt`
- Packt auf Wunsch alles in eine ZIP-Datei
- Hell und dunkel, 11 Sprachen: Arabisch, Bengalisch, Chinesisch, Deutsch, Englisch, Französisch, Hindi, Portugiesisch, Russisch, Spanisch, Urdu

## Installation

| System | Datei | Erster Start |
|---|---|---|
| Windows | `Sound-Downloader-Desktop-v3.0-Windows-x64-Setup.exe` | Installer ausführen. Das Programm ist nicht mit einem bezahlten Zertifikat signiert, daher zeigt Windows eventuell „Der Computer wurde durch Windows geschützt“: **Weitere Informationen > Trotzdem ausführen** wählen. |
| Linux | `Sound-Downloader-Desktop-v3.0-Linux-x86_64.AppImage` | Für alle Distributionen: die Datei ausführbar machen (`chmod +x <Datei>`) und starten. |
| macOS, Apple-Chip (M1 oder neuer) | `Sound-Downloader-Desktop-v3.0-macOS-arm64.tar.xz` | Datei per Doppelklick entpacken, oder im Terminal mit `tar -xf <Datei>`, und die App nach „Programme“ verschieben. Sie ist nicht von Apple beglaubigt, daher blockiert macOS den ersten Start: **Systemeinstellungen > Datenschutz & Sicherheit** öffnen und **Dennoch öffnen** wählen. |
| macOS, Intel-Prozessor | `Sound-Downloader-Desktop-v3.0-macOS-x64.tar.xz` | ↑ |

## Bedienung

1. Bei Freesound und BigSoundBank anmelden. Das geschieht auf der Seite der Website, innerhalb der App. OpenGameArt braucht kein Konto.
2. **Liste öffnen** wählen oder die Datei ins Fenster ziehen. Mehrere Listen gehen auch.
3. Abwählen, was du nicht brauchst, und **Herunterladen** wählen.
4. Bei BigSoundBank bleibt dir ein Schritt: Die App markiert die Klänge als Favoriten und öffnet deine Kontoseite; dort klickst du auf **Download**. Die App übernimmt die ZIP-Datei, sortiert die Klänge ein und entfernt die Herzen, die sie gesetzt hat. Bei mehr als etwa 1 GB die Klänge in mehreren Portionen auswählen.

Gespeichert wird in `Downloads/Sound Downloader` oder in einem Ordner deiner Wahl.

## So sieht eine Liste aus

Jede Seite mit Links zu Klangseiten funktioniert. Kleiner Text neben einem Link (Notiz · Urheber · Größe · Lizenz) erscheint in der App und dient der Schätzung:

```html
<h1>My film</h1>
<h2>Bells</h2>
<ul>
  <li><a href="https://freesound.org/people/NAME/sounds/12345/">Small bell</a> <small>two strokes · NAME · 1.2 MB · CC BY 4.0</small></li>
  <li><a href="https://bigsoundbank.com/s0042.html">Church bell</a></li>
  <li><a href="https://opengameart.org/content/NAME">Frogs (frogs.zip)</a></li>
</ul>
```

## Umgang mit den Websites

- **Freesound:** ein Klang nach dem anderen über den Download-Knopf der Website, mit mindestens zwei Sekunden Pause. Bittet die Website um Geduld, wartet die App so lange wie angegeben. Freesound erlaubt jedem Konto nur eine begrenzte Zahl an Downloads pro Tag (laut [Quellcode](https://github.com/MTG/freesound) 200). Ist die Grenze erreicht, hört die App dort auf, nennt die Uhrzeit, ab der Freesound neu zählt (Mitternacht UTC), und lädt den Rest beim nächsten Start.
- **BigSoundBank** bittet Programme, die Audiodateien nicht einzeln abzurufen, und bietet dafür „Download favorites“ an ([ai.txt](https://bigsoundbank.com/ai.txt)). Genau diesen Weg nutzt die App, und ein Mensch startet den Download. Die Website ist das Werk einer einzelnen Person und lebt von [Spenden](https://bigsoundbank.com/donation.html).
- **OpenGameArt:** Die App öffnet die Seite des Werks und lädt die dort aufgeführten Dateien. Nennt der Linktext in deiner Liste eine davon, etwa „Frogs (frogs.zip)“, lädt sie nur diese. ZIP-Dateien bleiben, wie sie sind. Zwischen zwei Anfragen liegen mindestens zehn Sekunden, wie es die Website in ihrer [robots.txt](https://opengameart.org/robots.txt) verlangt.
- Für jeden Klang gilt seine Lizenz. Dieses Projekt steht mit keiner dieser Websites in Verbindung.

## Datenschutz

Dein Passwort gibst du auf der Website selbst ein. Die Sitzung bleibt im eingebauten Browser, die App liest sie nicht aus. Es gibt kein Tracking und keinen eigenen Server. Das Debug-Protokoll bleibt auf deinem Computer und enthält keine Passwörter, Cookies oder Anmeldetoken.

## Selbst bauen

Benötigt [Node.js](https://nodejs.org) ab Version 22.12.

```
npm install
npm start              # aus dem Quellcode starten
npm test               # Tests der Einzelteile
npm run test:app       # Tests der ganzen App gegen Nachbauten der Websites
npm run build:windows  # Dateien in dist/ bauen
npm run build:linux
npm run build:mac
```

Für macOS baut man auf einem Mac oder unter Linux mit [rcodesign](https://github.com/indygreg/apple-platform-rs); für Windows braucht man unter Linux Wine. `npm run build:linux` erstellt zusätzlich ein `.deb`-Paket für Debian, Ubuntu und Mint.

## Lizenz

[Apache-Lizenz 2.0](LICENSE). Die App nutzt [Electron](https://www.electronjs.org), [parse5](https://github.com/inikulin/parse5), [yauzl](https://github.com/thejoshwolfe/yauzl) und [yazl](https://github.com/thejoshwolfe/yazl), alle unter der MIT-Lizenz.
