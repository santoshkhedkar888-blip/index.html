# SK Computer - आपले सरकार व डिजिटल सेवा केंद्र, एकनाथवाडी

ग्राहक व Admin पोर्टल (मराठी). एकच `index.html` फाईल, Firebase (Auth, Firestore, Storage) वर चालते आणि GitHub Pages वर होस्ट होते.

## फाईल्स
| फाईल | काम |
|---|---|
| `index.html` | संपूर्ण साइट: ग्राहक पोर्टल, Admin पॅनल, पावती, Tracking |
| `admin.html` | `index.html` कडे पाठवणारे पान |
| `privacy-policy.html` | गोपनीयता धोरण |
| `firestore.rules` | Firestore सुरक्षा नियम |
| `storage.rules` | Storage सुरक्षा नियम |

## अपडेट कसे करावे
1. `firestore.rules` आणि `storage.rules` बदलल्या असतील तर Firebase Console मध्ये (Firestore Database → Rules, Storage → Rules) पेस्ट करून **Publish** करा. GitHub वर टाकल्याने त्या आपोआप लागू होत नाहीत.
2. `index.html` बदलून `main` branch वर commit करा.

## सोपे बदल (`index.html` मध्ये शोधा)
- `SHOP_HOURS`: केंद्राची सुरू/बंद होण्याची वेळ
- `NOTICES`: वरच्या सूचना पट्टीतील संदेश
- `SERVICES`: सेवा व लागणारी कागदपत्रे
