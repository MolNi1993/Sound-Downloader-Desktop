<p align="center">
  <img src="docs/icon.png" width="112" alt="Sound Downloader Desktop значок приложения">
</p>

<h1 align="center">Sound Downloader Desktop</h1>

<p align="center">
  <b>Скачивает все звуки из списка с Freesound, BigSoundBank и OpenGameArt и раскладывает их по папкам</b><br>
  Windows · Linux · macOS · ваши аккаунты · 11 языков
</p>

<p align="center">
  <a href="LICENSE"><img alt="Лицензия: Apache-2.0" src="https://img.shields.io/badge/License-Apache--2.0-blue"></a>
  <img alt="Windows, Linux и macOS" src="https://img.shields.io/badge/Windows%2010%2B%20%7C%20Linux%20%7C%20macOS%2013%2B-0b5563">
  <a href="../../releases/latest"><img alt="Версия 3.0" src="https://img.shields.io/badge/Version-3.0-success"></a>
  <img alt="Интернет: только Freesound, BigSoundBank и OpenGameArt" src="https://img.shields.io/badge/Internet-Freesound%2C%20BigSoundBank%20%26%20OpenGameArt%20only-lightgrey">
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <b>Русский</b> ·
  <a href="README.zh.md">中文</a> ·
  <a href="README.hi.md">हिन्दी</a>
</p>

---

У вас есть страница со множеством ссылок на звуки, например для игры, фильма или аудиоспектакля, и вы не хотите открывать каждую по отдельности. Откройте эту страницу в Sound Downloader Desktop: программа прочитает ссылки, скачает звуки через ваши аккаунты и разложит их по папкам согласно заголовкам, а в файле `Credits.txt` укажет автора, лицензию и источник. Это версия Android-приложения Sound Downloader для компьютера.

**Скачать:** файлы для Windows, Linux и macOS находятся на [странице Releases](../../releases/latest). Требуется Windows 10, macOS 13 или современный 64-разрядный Linux либо новее.

<p align="center">
  <img src="docs/screenshots/1-list.png" width="49%" alt="Загруженный список">
  <img src="docs/screenshots/2-download.png" width="49%" alt="Идёт скачивание">
  <img src="docs/screenshots/3-bigsoundbank.png" width="49%" alt="Шаг на BigSoundBank">
  <img src="docs/screenshots/4-settings.png" width="49%" alt="Настройки">
</p>

## Возможности

- Читает HTML-страницы, текстовые файлы и Markdown; заголовки становятся папками
- Показывает ход работы, прошедшее и оставшееся время; продолжает после остановки или обрыва связи
- Записывает автора, лицензию и источник каждого звука в `Credits.txt`
- По желанию упаковывает всё в один ZIP-файл
- Светлая и тёмная темы, 11 языков: английский, арабский, бенгальский, испанский, китайский, немецкий, португальский, русский, урду, французский, хинди

## Установка

| Система | Файл | Первый запуск |
|---|---|---|
| Windows | `Sound-Downloader-Desktop-v3.0-Windows-x64-Setup.exe` | Запустите установщик. Программа не подписана платным сертификатом, поэтому Windows может показать предупреждение «Система Windows защитила ваш компьютер»: выберите **Подробнее > Выполнить в любом случае**. |
| Linux | `Sound-Downloader-Desktop-v3.0-Linux-x86_64.AppImage` | Для всех дистрибутивов: сделайте файл исполняемым (`chmod +x <файл>`) и запустите его. |
| macOS, Процессор Apple (M1 или новее) | `Sound-Downloader-Desktop-v3.0-macOS-arm64.tar.xz` | Распакуйте файл двойным щелчком или командой `tar -xf <файл>` в Терминале и переместите приложение в «Программы». Оно не заверено Apple, поэтому macOS блокирует первый запуск: откройте **Системные настройки > Конфиденциальность и безопасность** и выберите **Всё равно открыть**. |
| macOS, Процессор Intel | `Sound-Downloader-Desktop-v3.0-macOS-x64.tar.xz` | ↑ |

## Как пользоваться

1. Войдите в Freesound и BigSoundBank. Вход выполняется на странице самого сайта внутри приложения. Для OpenGameArt аккаунт не нужен.
2. Нажмите **Открыть список** или перетащите файл в окно. Можно открыть и несколько списков.
3. Снимите отметки с ненужного и нажмите **Скачать**.
4. Для BigSoundBank один шаг остаётся за вами: приложение добавляет звуки в избранное и открывает страницу вашего аккаунта; там вы нажимаете **Download**. Приложение принимает ZIP-файл, раскладывает звуки и убирает поставленные им сердечки. Если объём больше примерно 1 ГБ, выбирайте звуки частями.

Звуки сохраняются в папку `Downloads/Sound Downloader` (Загрузки) или в папку по вашему выбору.

## Как выглядит список

Подойдёт любая страница со ссылками на страницы звуков. Мелкий текст рядом со ссылкой (примечание · автор · размер · лицензия) показывается в приложении и нужен для оценки времени:

```html
<h1>My film</h1>
<h2>Bells</h2>
<ul>
  <li><a href="https://freesound.org/people/NAME/sounds/12345/">Small bell</a> <small>two strokes · NAME · 1.2 MB · CC BY 4.0</small></li>
  <li><a href="https://bigsoundbank.com/s0042.html">Church bell</a></li>
  <li><a href="https://opengameart.org/content/NAME">Frogs (frogs.zip)</a></li>
</ul>
```

## Отношение к сайтам

- **Freesound:** звуки скачиваются по одному через кнопку самого сайта с паузой не менее двух секунд. Если сайт просит подождать, приложение ждёт столько, сколько он укажет. Freesound разрешает каждому аккаунту ограниченное число скачиваний в день (200 согласно [исходному коду](https://github.com/MTG/freesound)). Когда лимит достигнут, приложение останавливается на этом сайте, показывает время, с которого Freesound считает заново (полночь UTC), и скачивает остальное при следующем запуске.
- **BigSoundBank** просит программы не скачивать аудиофайлы по одному и предлагает вместо этого «Download favorites» ([ai.txt](https://bigsoundbank.com/ai.txt)). Приложение использует именно этот путь, а скачивание запускает человек. Сайт создан одним человеком и живёт на [пожертвования](https://bigsoundbank.com/donation.html).
- **OpenGameArt:** приложение открывает страницу работы и скачивает указанные там файлы. Если текст ссылки в вашем списке называет один из них, например «Frogs (frogs.zip)», скачивается только он. ZIP-файлы остаются как есть. Между двумя запросами проходит не менее десяти секунд, как просит сайт в своём [robots.txt](https://opengameart.org/robots.txt).
- Для каждого звука действует его лицензия. Проект не связан ни с одним из этих сайтов.

## Конфиденциальность

Пароль вы вводите на самом сайте. Сеанс остаётся во встроенном браузере, приложение его не считывает. Нет ни слежки, ни собственного сервера. Журнал отладки остаётся на вашем компьютере и не содержит паролей, cookie и токенов.

## Сборка из исходного кода

Требуется [Node.js](https://nodejs.org) 22.12 или новее.

```
npm install
npm start              # запуск из исходного кода
npm test               # тесты отдельных частей
npm run test:app       # тесты всего приложения на копиях сайтов
npm run build:windows  # сборка файлов в dist/
npm run build:linux
npm run build:mac
```

Версия для macOS собирается на Mac или в Linux с помощью [rcodesign](https://github.com/indygreg/apple-platform-rs); для сборки под Windows в Linux нужен Wine. Команда `npm run build:linux` создаёт также пакет `.deb` для Debian, Ubuntu и Mint.

## Лицензия

[Apache License 2.0](LICENSE). Приложение использует [Electron](https://www.electronjs.org), [parse5](https://github.com/inikulin/parse5), [yauzl](https://github.com/thejoshwolfe/yauzl) и [yazl](https://github.com/thejoshwolfe/yazl), все под лицензией MIT.
