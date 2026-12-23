# SK Computer — Gemini API Proxy (Cloudflare Worker)

ही साइट **public GitHub Pages** वर असल्यामुळे **`GEMINI_API_KEY` कधीही `index.html` मध्ये ठेवू नका.**
हा Cloudflare Worker (`worker.js`) तुमची API key सुरक्षित ठेवून खालील ४ features चालवतो:

1. `POST /api/assistant` — मराठी AI सेवा सहाय्यक (`gemini-helium`)
2. `POST /api/check-document` — कागदपत्र स्पष्टता व योग्यता तपासणी (`gemini-helium` multimodal)
3. `POST /api/whatsapp-message` — Admin साठी तयार मराठी WhatsApp संदेश (`gemini-helium`, Active Admin-only)
4. `POST /api/classify-job` — कामाचा प्रकार, तातडी व फॉलोअप वर्गीकरण (`gemini-decision-2`)

## Deploy कसे करावे (एकदाच)

1. Node.js इंस्टॉल केल्यानंतर Cloudflare Wrangler वापरा:
   ```bash
   cd gemini-worker
   npx wrangler login
   ```
2. Secrets सुरक्षितपणे सेट करा (Git वर कधीही टाकू नका):
   ```bash
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler secret put FIREBASE_WEB_API_KEY
   ```
   > **टीप:** चॅटमध्ये किंवा Git मध्ये कधीही उघडलेली Gemini key वापरू नका — [Google AI Studio](https://aistudio.google.com/api-keys) वरून नवीन key तयार करून तीच येथे वापरा.
   > `FIREBASE_WEB_API_KEY` म्हणजे तुमच्या Firebase प्रोजेक्टची (`sk-computer-53668`) वेब API key (लॉगिन ID token पडताळणीसाठी).
3. Deploy करा:
   ```bash
   npx wrangler deploy
   ```
4. **सध्याचा deployed Worker URL:** `https://sk-computer-gemini-proxy.santoshkhedkar888.workers.dev`
   - `index.html` मधील `AI_PROXY_URL` हा आधीच या URL वर सेट आहे.
   - हवा असल्यास Admin Panel मधील **AI सेटिंग्ज** मध्ये दुसरा URL देऊन तपासू शकता.
   - फक्त Cloudflare Dashboard → Workers → `sk-computer-gemini-proxy` → Settings → Variables and Secrets मध्ये नवीन **`GEMINI_API_KEY`** secret जोडा (Firebase project/web config आधीच सेट आहे).

## सुरक्षा नोंदी
- `ALLOWED_ORIGINS` मध्ये फक्त तुमच्या साइटचा domain ठेवा.
- `/api/whatsapp-message` फक्त सक्रिय Admin (`admins/{uid}`) साठीच चालतो.
- `/api/check-document` आणि `/api/classify-job` साठी ईमेल व्हेरिफाय केलेले लॉगिन किंवा Admin token आवश्यक आहे.
- सर्व Interactions कॉल्स `store: false` सह पाठवले जातात.
- Production साठी Cloudflare Dashboard मध्ये **Rate Limiting rule** सुरू करण्याची शिफारस आहे.
