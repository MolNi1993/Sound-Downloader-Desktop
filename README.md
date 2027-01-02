<p align="center">
  <img src="docs/icon.png" width="112" alt="Sound Downloader Desktop app icon">
</p>

<h1 align="center">Sound Downloader Desktop</h1>

<p align="center">
  <b>Downloads every sound of a list from Freesound, BigSoundBank and OpenGameArt and sorts them into folders</b><br>
  Windows · Linux · macOS · your own accounts · 11 languages
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/License-Apache--2.0-blue"></a>
  <img alt="Windows, Linux and macOS" src="https://img.shields.io/badge/Windows%2010%2B%20%7C%20Linux%20%7C%20macOS%2013%2B-0b5563">
  <a href="../../releases/latest"><img alt="Version 3.0" src="https://img.shields.io/badge/Version-3.0-success"></a>
  <img alt="Internet: Freesound, BigSoundBank and OpenGameArt only" src="https://img.shields.io/badge/Internet-Freesound%2C%20BigSoundBank%20%26%20OpenGameArt%20only-lightgrey">
</p>

<p align="center">
  <b>English</b> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh.md">中文</a> ·
  <a href="README.hi.md">हिन्दी</a>
</p>

---

You have a page full of links to sounds, for a game, a film or an audio play, and do not want to click through every one of them. Open the page in Sound Downloader Desktop: it reads the links, downloads the sounds with your own accounts and puts them into one folder per heading, together with a `Credits.txt` that names author, license and source. It is the desktop edition of the Android app Sound Downloader.

**Download:** the files for Windows, Linux and macOS are on the [Releases page](../../releases/latest). Requires Windows 10, macOS 13 or a current 64-bit Linux, or later.

<p align="center">
  <img src="docs/screenshots/1-list.png" width="49%" alt="A loaded list">
  <img src="docs/screenshots/2-download.png" width="49%" alt="A running download">
  <img src="docs/screenshots/3-bigsoundbank.png" width="49%" alt="The step on BigSoundBank">
  <img src="docs/screenshots/4-settings.png" width="49%" alt="Settings">
</p>

## Features

- Reads HTML pages, text and Markdown files; headings become folders
- Shows progress, elapsed and remaining time; continues after a stop or a lost connection
- Writes author, license and source of every sound into `Credits.txt`
- Packs everything into one ZIP file if you like
- Light and dark, 11 languages: Arabic, Bengali, Chinese, English, French, German, Hindi, Portuguese, Russian, Spanish, Urdu

## Installation

| System | File | First start |
|---|---|---|
| Windows | `Sound-Downloader-Desktop-v3.0-Windows-x64-Setup.exe` | Run the installer. The program is not signed with a paid certificate, so Windows may show “Windows protected your PC”: choose **More info > Run anyway**. |
| Linux | `Sound-Downloader-Desktop-v3.0-Linux-x86_64.AppImage` | For all distributions: allow the file to be executed (`chmod +x <file>`) and start it. |
| macOS, Apple silicon (M1 or later) | `Sound-Downloader-Desktop-v3.0-macOS-arm64.tar.xz` | Unpack the file with a double-click, or with `tar -xf <file>` in the Terminal, and move the app to “Applications”. It is not notarized by Apple, so macOS blocks the first start: open **System Settings > Privacy & Security** and choose **Open Anyway**. |
| macOS, Intel processor | `Sound-Downloader-Desktop-v3.0-macOS-x64.tar.xz` | ↑ |

## How to use it

1. Sign in to Freesound and BigSoundBank. This happens on the page of the website, inside the app. OpenGameArt needs no account.
2. Choose **Open list**, or drop the file into the window. Several lists are fine, too.
3. Untick what you do not need and choose **Download**.
4. For BigSoundBank one step is left to you: the app marks the sounds as favorites and opens your account page; there you click **Download**. The app takes the ZIP file, sorts the sounds and removes the hearts it has set. For more than about 1 GB, select the sounds in several batches.

The sounds are saved in `Downloads/Sound Downloader`, or in a folder of your choice.

## What a list looks like

Any page with links to sound pages works. A small text next to a link (note · author · size · license) is shown in the app and used for the estimates:

```html
<h1>My film</h1>
<h2>Bells</h2>
<ul>
  <li><a href="https://freesound.org/people/NAME/sounds/12345/">Small bell</a> <small>two strokes · NAME · 1.2 MB · CC BY 4.0</small></li>
  <li><a href="https://bigsoundbank.com/s0042.html">Church bell</a></li>
  <li><a href="https://opengameart.org/content/NAME">Frogs (frogs.zip)</a></li>
</ul>
```

## How it treats the websites

- **Freesound:** one sound at a time by way of the site’s own download button, with a pause of at least two seconds. If the site asks for patience, the app waits as long as it says. Freesound allows an account a limited number of downloads per day (200 according to its [source code](https://github.com/MTG/freesound)). When the limit is reached, the app stops there, says when Freesound starts to count anew (midnight UTC) and loads the rest with the next start.
- **BigSoundBank** asks programs not to fetch its audio files one by one and offers “Download favorites” instead ([ai.txt](https://bigsoundbank.com/ai.txt)). The app uses exactly this way, and a person starts the download. The site is the work of one person and lives on [donations](https://bigsoundbank.com/donation.html).
- **OpenGameArt:** the app opens the page of the work and downloads the files listed there. If the link text in your list names one of the files, as in “Frogs (frogs.zip)”, only that one is loaded. ZIP files stay as they are. At least ten seconds pass between two requests, as the site asks in its [robots.txt](https://opengameart.org/robots.txt).
- The license of each sound applies. This project is not connected to any of these websites.

## Privacy

You type your password on the website itself. The session stays in the built-in browser, and the app does not read it out. There is no tracking and no server of its own. The debug log stays on your computer and contains no passwords, cookies or tokens.

## Build it yourself

Requires [Node.js](https://nodejs.org) 22.12 or later.

```
npm install
npm start              # start from the source code
npm test               # tests of the parts
npm run test:app       # tests of the whole app against copies of the sites
npm run build:windows  # build the files in dist/
npm run build:linux
npm run build:mac
```

Building for macOS works on a Mac, or on Linux with [rcodesign](https://github.com/indygreg/apple-platform-rs); for Windows on Linux you need Wine. `npm run build:linux` also makes a `.deb` package for Debian, Ubuntu and Mint.

## License

[Apache License 2.0](LICENSE). The app uses [Electron](https://www.electronjs.org), [parse5](https://github.com/inikulin/parse5), [yauzl](https://github.com/thejoshwolfe/yauzl) and [yazl](https://github.com/thejoshwolfe/yazl), all under the MIT License.
