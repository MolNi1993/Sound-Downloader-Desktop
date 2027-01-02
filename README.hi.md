<p align="center">
  <img src="docs/icon.png" width="112" alt="Sound Downloader Desktop ऐप आइकन">
</p>

<h1 align="center">Sound Downloader Desktop</h1>

<p align="center">
  <b>Freesound, BigSoundBank और OpenGameArt से किसी सूची की सभी ध्वनियाँ डाउनलोड करके उन्हें फ़ोल्डरों में रखता है</b><br>
  Windows · Linux · macOS · आपके अपने खाते · 11 भाषाएँ
</p>

<p align="center">
  <a href="LICENSE"><img alt="लाइसेंस: Apache-2.0" src="https://img.shields.io/badge/License-Apache--2.0-blue"></a>
  <img alt="Windows, Linux और macOS" src="https://img.shields.io/badge/Windows%2010%2B%20%7C%20Linux%20%7C%20macOS%2013%2B-0b5563">
  <a href="../../releases/latest"><img alt="संस्करण 3.0" src="https://img.shields.io/badge/Version-3.0-success"></a>
  <img alt="इंटरनेट: केवल Freesound, BigSoundBank और OpenGameArt" src="https://img.shields.io/badge/Internet-Freesound%2C%20BigSoundBank%20%26%20OpenGameArt%20only-lightgrey">
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.de.md">Deutsch</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.zh.md">中文</a> ·
  <b>हिन्दी</b>
</p>

---

आपके पास ध्वनियों के लिंक से भरा एक पेज है, किसी गेम, फ़िल्म या ऑडियो नाटक के लिए, और आप हर लिंक पर अलग से क्लिक नहीं करना चाहते। वह पेज Sound Downloader Desktop में खोलें: प्रोग्राम लिंक पढ़ता है, आपके अपने खातों से ध्वनियाँ डाउनलोड करता है और उन्हें हर शीर्षक के फ़ोल्डर में रखता है, साथ में `Credits.txt`, जिसमें लेखक, लाइसेंस और स्रोत लिखे होते हैं। यह Android ऐप Sound Downloader का डेस्कटॉप संस्करण है।

**डाउनलोड:** Windows, Linux और macOS की फ़ाइलें [Releases पेज](../../releases/latest) पर हैं। कम से कम Windows 10, macOS 13 या कोई नया 64-बिट Linux चाहिए।

<p align="center">
  <img src="docs/screenshots/1-list.png" width="49%" alt="खुली हुई सूची">
  <img src="docs/screenshots/2-download.png" width="49%" alt="चलता हुआ डाउनलोड">
  <img src="docs/screenshots/3-bigsoundbank.png" width="49%" alt="BigSoundBank वाला चरण">
  <img src="docs/screenshots/4-settings.png" width="49%" alt="सेटिंग">
</p>

## सुविधाएँ

- HTML पेज, टेक्स्ट और Markdown फ़ाइलें पढ़ता है; शीर्षक फ़ोल्डर बन जाते हैं
- प्रगति, बीता समय और बचा समय दिखाता है; रुकने या कनेक्शन टूटने के बाद आगे बढ़ता है
- हर ध्वनि का लेखक, लाइसेंस और स्रोत `Credits.txt` में लिखता है
- चाहें तो सब कुछ एक ZIP फ़ाइल में बाँध देता है
- हल्का और गहरा रूप, 11 भाषाएँ: अरबी, अंग्रेज़ी, उर्दू, चीनी, जर्मन, पुर्तगाली, फ़्रेंच, बांग्ला, रूसी, स्पेनिश, हिन्दी

## इंस्टॉल करना

| सिस्टम | फ़ाइल | पहली बार खोलना |
|---|---|---|
| Windows | `Sound-Downloader-Desktop-v3.0-Windows-x64-Setup.exe` | इंस्टॉलर चलाएँ। प्रोग्राम पर सशुल्क प्रमाणपत्र का हस्ताक्षर नहीं है, इसलिए Windows “Windows protected your PC” दिखा सकता है: **More info > Run anyway** चुनें। |
| Linux | `Sound-Downloader-Desktop-v3.0-Linux-x86_64.AppImage` | सभी डिस्ट्रिब्यूशन के लिए: फ़ाइल को चलाने की अनुमति दें (`chmod +x <फ़ाइल>`) और खोलें। |
| macOS, Apple चिप (M1 या नया) | `Sound-Downloader-Desktop-v3.0-macOS-arm64.tar.xz` | फ़ाइल को डबल-क्लिक से या Terminal में `tar -xf <फ़ाइल>` से खोलें और ऐप को “Applications” में ले जाएँ। इसे Apple ने प्रमाणित नहीं किया है, इसलिए macOS पहली बार रोकता है: **System Settings > Privacy & Security** खोलें और **Open Anyway** चुनें। |
| macOS, Intel प्रोसेसर | `Sound-Downloader-Desktop-v3.0-macOS-x64.tar.xz` | ↑ |

## इस्तेमाल का तरीका

1. Freesound और BigSoundBank में साइन इन करें। यह ऐप के भीतर वेबसाइट के अपने पेज पर होता है। OpenGameArt के लिए खाता नहीं चाहिए।
2. **सूची खोलें** चुनें या फ़ाइल को विंडो में खींचकर छोड़ें। कई सूचियाँ भी चलती हैं।
3. जो नहीं चाहिए उसका निशान हटाएँ और **डाउनलोड करें** चुनें।
4. BigSoundBank के लिए एक चरण आपका है: ऐप ध्वनियों को पसंदीदा में जोड़ता है और आपके खाते का पेज खोलता है; वहाँ आप **Download** पर क्लिक करते हैं। ऐप ZIP फ़ाइल लेता है, ध्वनियाँ जमाता है और अपने लगाए दिल हटा देता है। लगभग 1 GB से ज़्यादा होने पर ध्वनियाँ कई हिस्सों में चुनें।

ध्वनियाँ `Downloads/Sound Downloader` में या आपके चुने फ़ोल्डर में सहेजी जाती हैं।

## सूची कैसी दिखती है

ध्वनि पेजों के लिंक वाला कोई भी पेज चलता है। लिंक के पास का छोटा पाठ (टिप्पणी · लेखक · आकार · लाइसेंस) ऐप में दिखता है और समय के अनुमान में काम आता है:

```html
<h1>My film</h1>
<h2>Bells</h2>
<ul>
  <li><a href="https://freesound.org/people/NAME/sounds/12345/">Small bell</a> <small>two strokes · NAME · 1.2 MB · CC BY 4.0</small></li>
  <li><a href="https://bigsoundbank.com/s0042.html">Church bell</a></li>
  <li><a href="https://opengameart.org/content/NAME">Frogs (frogs.zip)</a></li>
</ul>
```

## वेबसाइटों के साथ व्यवहार

- **Freesound:** वेबसाइट के अपने डाउनलोड बटन से एक-एक ध्वनि, बीच में कम से कम दो सेकंड का विराम। वेबसाइट रुकने को कहे तो ऐप उतनी देर रुकता है। Freesound हर खाते को दिन में सीमित डाउनलोड की अनुमति देता है (उसके [सोर्स कोड](https://github.com/MTG/freesound) के अनुसार 200)। सीमा पूरी होने पर ऐप वहीं रुकता है, वह समय बताता है जब Freesound फिर से गिनना शुरू करता है (UTC की आधी रात), और बाकी अगली शुरुआत में डाउनलोड करता है।
- **BigSoundBank** प्रोग्रामों से कहता है कि ऑडियो फ़ाइलें एक-एक करके न लें और इसकी जगह “Download favorites” देता है ([ai.txt](https://bigsoundbank.com/ai.txt))। ऐप ठीक यही तरीका अपनाता है और डाउनलोड कोई व्यक्ति शुरू करता है। यह वेबसाइट एक ही व्यक्ति का काम है और [दान](https://bigsoundbank.com/donation.html) से चलती है।
- **OpenGameArt:** ऐप कृति का पेज खोलता है और वहाँ दी गई फ़ाइलें डाउनलोड करता है। अगर आपकी सूची के लिंक का पाठ उनमें से किसी एक का नाम बताता है, जैसे “Frogs (frogs.zip)”, तो केवल वही डाउनलोड होती है। ZIP फ़ाइलें वैसी ही रहती हैं। दो अनुरोधों के बीच कम से कम दस सेकंड का अंतर रहता है, जैसा साइट अपनी [robots.txt](https://opengameart.org/robots.txt) में चाहती है।
- हर ध्वनि पर उसका अपना लाइसेंस लागू होता है। इस प्रोजेक्ट का इन वेबसाइटों से कोई संबंध नहीं है।

## निजता

पासवर्ड आप वेबसाइट पर ही लिखते हैं। सत्र ऐप के ब्राउज़र में रहता है और ऐप उसे नहीं पढ़ता। न कोई ट्रैकिंग है, न अपना सर्वर। डीबग लॉग आपके कंप्यूटर पर ही रहता है और उसमें पासवर्ड, कुकी या टोकन नहीं होते।

## खुद बनाएँ

[Node.js](https://nodejs.org) 22.12 या नया चाहिए।

```
npm install
npm start              # स्रोत कोड से चलाना
npm test               # अलग-अलग हिस्सों की जाँच
npm run test:app       # वेबसाइटों की नकल पर पूरे ऐप की जाँच
npm run build:windows  # dist/ में फ़ाइलें बनाना
npm run build:linux
npm run build:mac
```

macOS का संस्करण Mac पर बनता है, या Linux पर [rcodesign](https://github.com/indygreg/apple-platform-rs) से; Linux पर Windows का संस्करण बनाने के लिए Wine चाहिए। `npm run build:linux` Debian, Ubuntu और Mint के लिए `.deb` पैकेज भी बनाता है।

## लाइसेंस

[Apache License 2.0](LICENSE)। ऐप [Electron](https://www.electronjs.org), [parse5](https://github.com/inikulin/parse5), [yauzl](https://github.com/thejoshwolfe/yauzl) और [yazl](https://github.com/thejoshwolfe/yazl) का उपयोग करता है, सभी MIT लाइसेंस के अंतर्गत।
