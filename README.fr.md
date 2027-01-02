<p align="center">
  <img src="docs/icon.png" width="112" alt="Sound Downloader Desktop icône de l’application">
</p>

<h1 align="center">Sound Downloader Desktop</h1>

<p align="center">
  <b>Télécharge tous les sons d’une liste depuis Freesound, BigSoundBank et OpenGameArt et les classe dans des dossiers</b><br>
  Windows · Linux · macOS · vos propres comptes · 11 langues
</p>

<p align="center">
  <a href="LICENSE"><img alt="Licence : Apache-2.0" src="https://img.shields.io/badge/License-Apache--2.0-blue"></a>
  <img alt="Windows, Linux et macOS" src="https://img.shields.io/badge/Windows%2010%2B%20%7C%20Linux%20%7C%20macOS%2013%2B-0b5563">
  <a href="../../releases/latest"><img alt="Version 3.0" src="https://img.shields.io/badge/Version-3.0-success"></a>
  <img alt="Internet : Freesound, BigSoundBank et OpenGameArt uniquement" src="https://img.shields.io/badge/Internet-Freesound%2C%20BigSoundBank%20%26%20OpenGameArt%20only-lightgrey">
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <b>Français</b> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh.md">中文</a> ·
  <a href="README.hi.md">हिन्दी</a>
</p>

---

Vous avez une page remplie de liens vers des sons, pour un jeu, un film ou une fiction audio, et vous ne voulez pas cliquer sur chacun d’eux. Ouvrez cette page dans Sound Downloader Desktop : le programme lit les liens, télécharge les sons avec vos propres comptes et les range dans un dossier par titre, avec un fichier `Credits.txt` qui indique l’auteur, la licence et la source. C’est l’édition de bureau de l’application Android Sound Downloader.

**Téléchargement :** les fichiers pour Windows, Linux et macOS se trouvent sur la [page Releases](../../releases/latest). Nécessite au minimum Windows 10, macOS 13 ou un Linux 64 bits récent.

<p align="center">
  <img src="docs/screenshots/1-list.png" width="49%" alt="Une liste chargée">
  <img src="docs/screenshots/2-download.png" width="49%" alt="Un téléchargement en cours">
  <img src="docs/screenshots/3-bigsoundbank.png" width="49%" alt="L’étape sur BigSoundBank">
  <img src="docs/screenshots/4-settings.png" width="49%" alt="Paramètres">
</p>

## Fonctions

- Lit les pages HTML et les fichiers texte ou Markdown ; les titres deviennent des dossiers
- Affiche la progression, le temps écoulé et le temps restant ; reprend après un arrêt ou une coupure
- Inscrit l’auteur, la licence et la source de chaque son dans `Credits.txt`
- Regroupe le tout dans un fichier ZIP si vous le souhaitez
- Clair et sombre, 11 langues : allemand, anglais, arabe, bengali, chinois, espagnol, français, hindi, ourdou, portugais, russe

## Installation

| Système | Fichier | Premier lancement |
|---|---|---|
| Windows | `Sound-Downloader-Desktop-v3.0-Windows-x64-Setup.exe` | Lancez l’installateur. Le programme n’est pas signé avec un certificat payant ; Windows peut donc afficher « Windows a protégé votre ordinateur » : choisissez **Informations complémentaires > Exécuter quand même**. |
| Linux | `Sound-Downloader-Desktop-v3.0-Linux-x86_64.AppImage` | Pour toutes les distributions : rendez le fichier exécutable (`chmod +x <fichier>`), puis lancez-le. |
| macOS, Puce Apple (M1 ou ultérieure) | `Sound-Downloader-Desktop-v3.0-macOS-arm64.tar.xz` | Décompressez le fichier par un double-clic, ou avec `tar -xf <fichier>` dans le Terminal, puis déplacez l’application dans « Applications ». Elle n’est pas notariée par Apple ; macOS bloque donc le premier lancement : ouvrez **Réglages Système > Confidentialité et sécurité** et choisissez **Ouvrir quand même**. |
| macOS, Processeur Intel | `Sound-Downloader-Desktop-v3.0-macOS-x64.tar.xz` | ↑ |

## Utilisation

1. Connectez-vous à Freesound et à BigSoundBank. Cela se fait sur la page du site, à l’intérieur de l’application. OpenGameArt ne demande pas de compte.
2. Choisissez **Ouvrir une liste** ou déposez le fichier dans la fenêtre. Plusieurs listes sont possibles.
3. Décochez ce dont vous n’avez pas besoin et choisissez **Télécharger**.
4. Pour BigSoundBank, une étape vous revient : l’application ajoute les sons à vos favoris et ouvre la page de votre compte ; vous y cliquez sur **Download**. L’application récupère le fichier ZIP, range les sons et retire les cœurs qu’elle a ajoutés. Au-delà d’environ 1 Go, sélectionnez les sons en plusieurs fois.

Les sons sont enregistrés dans `Downloads/Sound Downloader` (dossier Téléchargements) ou dans le dossier de votre choix.

## À quoi ressemble une liste

Toute page contenant des liens vers des pages de sons convient. Un petit texte à côté du lien (note · auteur · taille · licence) s’affiche dans l’application et sert aux estimations :

```html
<h1>My film</h1>
<h2>Bells</h2>
<ul>
  <li><a href="https://freesound.org/people/NAME/sounds/12345/">Small bell</a> <small>two strokes · NAME · 1.2 MB · CC BY 4.0</small></li>
  <li><a href="https://bigsoundbank.com/s0042.html">Church bell</a></li>
  <li><a href="https://opengameart.org/content/NAME">Frogs (frogs.zip)</a></li>
</ul>
```

## Respect des sites web

- **Freesound :** un son à la fois, par le bouton de téléchargement du site, avec une pause d’au moins deux secondes. Si le site demande de patienter, l’application attend le temps indiqué. Freesound n’autorise qu’un nombre limité de téléchargements par jour et par compte (200 selon son [code source](https://github.com/MTG/freesound)). Une fois la limite atteinte, l’application s’arrête là, indique l’heure à laquelle Freesound recommence à compter (minuit UTC) et charge le reste au prochain démarrage.
- **BigSoundBank** demande aux programmes de ne pas récupérer ses fichiers audio un par un et propose « Download favorites » à la place ([ai.txt](https://bigsoundbank.com/ai.txt)). L’application suit exactement cette voie, et c’est une personne qui lance le téléchargement. Le site est l’œuvre d’une seule personne et vit de [dons](https://bigsoundbank.com/donation.html).
- **OpenGameArt :** l’application ouvre la page de l’œuvre et télécharge les fichiers qui y figurent. Si le texte du lien dans votre liste nomme l’un d’eux, comme « Frogs (frogs.zip) », seul celui-ci est téléchargé. Les fichiers ZIP restent tels quels. Au moins dix secondes séparent deux requêtes, comme le site le demande dans son [robots.txt](https://opengameart.org/robots.txt).
- La licence de chaque son s’applique. Ce projet n’a aucun lien avec ces sites.

## Confidentialité

Vous saisissez votre mot de passe sur le site lui-même. La session reste dans le navigateur intégré et l’application ne la lit pas. Il n’y a ni pistage ni serveur propre. Le journal de débogage reste sur votre ordinateur et ne contient ni mot de passe, ni cookie, ni jeton.

## Compiler soi-même

Nécessite [Node.js](https://nodejs.org) 22.12 ou une version ultérieure.

```
npm install
npm start              # lancer depuis le code source
npm test               # tests des différentes parties
npm run test:app       # tests de l’application entière avec des copies des sites
npm run build:windows  # créer les fichiers dans dist/
npm run build:linux
npm run build:mac
```

La version macOS se construit sur un Mac, ou sous Linux avec [rcodesign](https://github.com/indygreg/apple-platform-rs) ; la version Windows nécessite Wine sous Linux. `npm run build:linux` crée aussi un paquet `.deb` pour Debian, Ubuntu et Mint.

## Licence

[Licence Apache 2.0](LICENSE). L’application utilise [Electron](https://www.electronjs.org), [parse5](https://github.com/inikulin/parse5), [yauzl](https://github.com/thejoshwolfe/yauzl) et [yazl](https://github.com/thejoshwolfe/yazl), tous sous licence MIT.
