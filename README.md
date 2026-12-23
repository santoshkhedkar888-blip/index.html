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
- `AI_PROXY_URL`: Gemini AI साठी तुमचा Cloudflare Worker URL (येथे कधीही `GEMINI_API_KEY` ठेवू नका!)

## Gemini AI फीचर्स (`gemini-worker/`)
1. **मराठी AI सेवा सहाय्यक** (`gemini-helium`) — सेवा, कागदपत्रे व वेळेविषयी मराठीत झटपट उत्तरे
2. **कागदपत्र तपासणी** (`gemini-helium` multimodal) — अपलोड केलेल्या फोटो/PDF ची स्पष्टता व योग्यता तपासणी
3. **Admin WhatsApp संदेश जनरेटर** (`gemini-helium`) — अर्जाच्या स्थितीनुसार तयार मराठी संदेश (फक्त Admin)
4. **जॉब वर्गीकरण व तातडी** (`gemini-decision-2`) — कामाचा प्रकार, तातडी व फॉलोअप आपोआप ओळखणे

### AI सुरू करण्यासाठी
`gemini-worker/README.md` मधील पायऱ्या वापरून Worker Cloudflare वर deploy करा आणि मिळालेला URL Admin Panel मधील **AI सेटिंग्ज** मध्ये (किंवा `index.html` मधील `AI_PROXY_URL` मध्ये) टाका. `firestore.rules` मध्ये कोणताही बदल करण्याची गरज नाही.
