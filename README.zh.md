<p align="center">
  <img src="docs/icon.png" width="112" alt="Sound Downloader Desktop 应用图标">
</p>

<h1 align="center">Sound Downloader Desktop</h1>

<p align="center">
  <b>从 Freesound、BigSoundBank 和 OpenGameArt 下载列表中的全部声音，并分类放入文件夹</b><br>
  Windows · Linux · macOS · 使用你自己的账户 · 11 种语言
</p>

<p align="center">
  <a href="LICENSE"><img alt="许可证：Apache-2.0" src="https://img.shields.io/badge/License-Apache--2.0-blue"></a>
  <img alt="Windows、Linux 和 macOS" src="https://img.shields.io/badge/Windows%2010%2B%20%7C%20Linux%20%7C%20macOS%2013%2B-0b5563">
  <a href="../../releases/latest"><img alt="版本 3.0" src="https://img.shields.io/badge/Version-3.0-success"></a>
  <img alt="联网：仅 Freesound、BigSoundBank 和 OpenGameArt" src="https://img.shields.io/badge/Internet-Freesound%2C%20BigSoundBank%20%26%20OpenGameArt%20only-lightgrey">
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.ru.md">Русский</a> ·
  <b>中文</b> ·
  <a href="README.hi.md">हिन्दी</a>
</p>

---

你有一个满是声音链接的页面，用于游戏、电影或广播剧，又不想逐个点击。用 Sound Downloader Desktop 打开这个页面：程序会读取链接，用你自己的账户下载声音，按标题放入各个文件夹，并附上 `Credits.txt`，写明作者、许可和来源。这是 Android 应用 Sound Downloader 的桌面版。

**下载：** Windows、Linux 和 macOS 的文件都在 [Releases 页面](../../releases/latest)。需要 Windows 10、macOS 13 或较新的 64 位 Linux 及以上版本。

<p align="center">
  <img src="docs/screenshots/1-list.png" width="49%" alt="已载入的列表">
  <img src="docs/screenshots/2-download.png" width="49%" alt="正在下载">
  <img src="docs/screenshots/3-bigsoundbank.png" width="49%" alt="BigSoundBank 的步骤">
  <img src="docs/screenshots/4-settings.png" width="49%" alt="设置">
</p>

## 功能

- 读取 HTML 页面、文本和 Markdown 文件；标题会成为文件夹
- 显示进度、已用时间和剩余时间；停止或断线后可继续
- 将每个声音的作者、许可和来源写入 `Credits.txt`
- 可将全部内容打包为一个 ZIP 文件
- 浅色与深色，11 种语言：阿拉伯语、孟加拉语、中文、英语、法语、德语、印地语、葡萄牙语、俄语、西班牙语、乌尔都语

## 安装

| 系统 | 文件 | 首次启动 |
|---|---|---|
| Windows | `Sound-Downloader-Desktop-v3.0-Windows-x64-Setup.exe` | 运行安装程序。本程序没有付费证书签名，Windows 可能显示“Windows 已保护你的电脑”：请选择 **更多信息 > 仍要运行**。 |
| Linux | `Sound-Downloader-Desktop-v3.0-Linux-x86_64.AppImage` | 适用于所有发行版：为文件加上执行权限（`chmod +x <文件>`）后启动。 |
| macOS, Apple 芯片（M1 或更新） | `Sound-Downloader-Desktop-v3.0-macOS-arm64.tar.xz` | 双击解压文件，或在终端中运行 `tar -xf <文件>`，然后将应用移到“应用程序”。它未经 Apple 公证，因此 macOS 会阻止首次启动：打开 **系统设置 > 隐私与安全性**，选择 **仍要打开**。 |
| macOS, Intel 处理器 | `Sound-Downloader-Desktop-v3.0-macOS-x64.tar.xz` | ↑ |

## 使用方法

1. 登录 Freesound 和 BigSoundBank。登录在应用内的网站页面上完成。OpenGameArt 不需要账户。
2. 选择 **打开列表**，或把文件拖入窗口。也可以打开多个列表。
3. 取消勾选不需要的声音，然后选择 **下载**。
4. BigSoundBank 还有一步要由你完成：应用把声音加入收藏并打开你的账户页面，你在那里点击 **Download**。应用接收 ZIP 文件、整理声音，并移除自己添加的红心。超过约 1 GB 时，请分批选择声音。

声音保存在 `Downloads/Sound Downloader`（下载文件夹）或你选择的文件夹中。

## 列表的格式

任何包含声音页面链接的网页都可以。链接旁的小字（备注 · 作者 · 大小 · 许可）会显示在应用中，并用于估算时间：

```html
<h1>My film</h1>
<h2>Bells</h2>
<ul>
  <li><a href="https://freesound.org/people/NAME/sounds/12345/">Small bell</a> <small>two strokes · NAME · 1.2 MB · CC BY 4.0</small></li>
  <li><a href="https://bigsoundbank.com/s0042.html">Church bell</a></li>
  <li><a href="https://opengameart.org/content/NAME">Frogs (frogs.zip)</a></li>
</ul>
```

## 如何对待这些网站

- **Freesound：** 通过网站自己的下载按钮逐个下载，每次至少间隔两秒。如果网站要求等待，应用会按其要求的时间等待。Freesound 对每个账户每天的下载次数有限制（根据其[源代码](https://github.com/MTG/freesound)为 200 次）。达到上限后，应用会停止该网站的下载，显示 Freesound 重新计数的时间（UTC 午夜），并在下次开始时下载剩余部分。
- **BigSoundBank** 请程序不要逐个获取音频文件，而是提供“Download favorites”（[ai.txt](https://bigsoundbank.com/ai.txt)）。应用正是使用这种方式，并由真人开始下载。该网站由一个人制作，依靠[捐款](https://bigsoundbank.com/donation.html)维持。
- **OpenGameArt：** 应用打开作品页面并下载其中列出的文件。如果列表中的链接文字写明了某个文件，例如“Frogs (frogs.zip)”，则只下载该文件。ZIP 文件保持原样。两次请求之间至少间隔十秒，这是该网站在其 [robots.txt](https://opengameart.org/robots.txt) 中的要求。
- 每个声音适用其自身的许可。本项目与这些网站均无关联。

## 隐私

你在网站上直接输入密码。会话保留在内置浏览器中，应用不会读取。没有跟踪，也没有自己的服务器。调试日志只保存在你的电脑上，不含密码、Cookie 或令牌。

## 自行构建

需要 [Node.js](https://nodejs.org) 22.12 或更高版本。

```
npm install
npm start              # 从源代码启动
npm test               # 各部分的测试
npm run test:app       # 用各网站的副本测试整个应用
npm run build:windows  # 在 dist/ 中生成文件
npm run build:linux
npm run build:mac
```

macOS 版本可在 Mac 上构建，或在 Linux 上借助 [rcodesign](https://github.com/indygreg/apple-platform-rs) 构建；在 Linux 上构建 Windows 版本需要 Wine。`npm run build:linux` 还会生成适用于 Debian、Ubuntu 和 Mint 的 `.deb` 软件包。

## 许可证

[Apache 许可证 2.0](LICENSE)。应用使用 [Electron](https://www.electronjs.org)、[parse5](https://github.com/inikulin/parse5)、[yauzl](https://github.com/thejoshwolfe/yauzl) 和 [yazl](https://github.com/thejoshwolfe/yazl)，均采用 MIT 许可证。
