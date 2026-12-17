# حكاية كود — Hekayet Code

منصة تعليمية عربية تفاعلية لتعلّم البرمجة من الصفر للاحتراف لطلاب الجامعات التكنولوجية (فريق Siraj Squad)، عبر حكايات وحوارات تفاعلية بين **الأستاذ سراج** وتلميذه **كوكو** مع تشغيل فوري للكود داخل المتصفح.

---

## المميزات الأساسية
- **وضع التجربة بدون تسجيل (Guest Trial)**: جرّب الدرس الأول مباشرة من الصفحة الرئيسية مع حفظ تقدمك في المتصفح فقط.
- **تعلّم بالحكاية والتجربة**: دروس تفاعلية بصيغة محادثة مع تحديات برمجية حية، أسئلة اختيار من متعدد، وتوقّع مخرجات.
- **مسارات تعمل داخل المتصفح بدون خوادم خارجية**:
  - **Python** (Pyodide WebAssembly في Web Worker مع مهلة 5 ثوانٍ، زر إعادة محاولة، ودعم `input()` التفاعلي)
  - **JavaScript** (Web Worker معزول مع مهلة 5 ثوانٍ)
  - **HTML5 & CSS3** (معاينة حية Sandboxed Iframe + فحص DOM/Computed Styles)
  - **SQL** (`sql.js` WebAssembly في Web Worker مع مهلة 5 ثوانٍ وجداول نتائج حقيقية)
  - **C++, Java, C#** (معروضة مع خطط المنهج كمسارات **قريباً** مع زر «نبهني عند التفعيل»)
- **ساحة التحدي (Problem-Solving Arena) وأكاديمية ICPC**: تذاكر هندسية مع اختبارات ظاهرة ومخفية، خارطة طريق ECPC/ICPC (تدريب غير تابع رسمياً لمنظمة ICPC)، ومولد ملف TRD.
- **مصادر التعلم والبحث الذكي (`/resources`)**: بحث Google وYouTube ومساعد بحث ثنائي اللغة بالذكاء الاصطناعي — محمي بتحقق Firebase ID Token، وحد يومي قابل للضبط، وكاش لمدة 24 ساعة.
- **تغذية راجعة ذكية من الأستاذ سراج (`POST /api/feedback`)**: نصيحة برمجية اختيارية أسفل شاشة المخرجات عبر n8n (نصيحة فقط ولا تقرر النجاح أو الفشل).
- **تطبيق ويب تقدمي (PWA)**: قابل للتثبيت مع دعم عربي RTL / English وتبديل الوضع الليلي والنهاري.

---

## التشغيل والتطوير محلياً (AI Studio / Local)

```bash
npm install
npm run dev
```

يعمل الخادم (`server.ts` على المنفذ `3000`) عبر Express مع Vite Middleware في التطوير، ويشغّل واجهة React مع مسارات API التالية:
- `GET /api/health`
- `POST /api/ask-siraj`
- `POST /api/feedback`
- `GET|POST /api/search/google` و `GET|POST /api/search/youtube`
- `POST /api/research`
- `POST /api/remote-run`
- `GET /api/icpc/judge-status` و `POST /api/icpc/judge`

للبناء والتشغيل في الإنتاج محلياً:
```bash
npm run build
npm start
```

---

## النشر على Vercel + Firebase

### 1) إعداد مشروع Firebase الخاص بك
1. في **Firebase Console > Authentication > Sign-in method**:
   - فعّل **Google** و **Email/Password**.
   - أضف نطاق Vercel الخاص بك (مثل `your-app.vercel.app`) ضمن **Authorized domains**.
2. أنشئ قاعدة بيانات **Firestore Database** ثم انشر قواعد الأمان والفهارس من المشروع:
   ```bash
   npx eslint firestore.rules
   firebase login
   firebase use <your-firebase-project-id>
   firebase deploy --only firestore:rules,firestore:indexes
   ```

### 2) إعداد متغيرات البيئة على Vercel
من **Vercel Project Settings > Environment Variables** أضف القيم التالية (راجع `.env.example` — لا ترفع أي أسرار إلى GitHub):

**متغيرات الواجهة الأمامية (Public `VITE_*`):**
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_DATABASE_ID` (اضبطها على `(default)` ما لم تستخدم قاعدة بيانات مسماة)

**أسرار الخادم (Server-only — بدون بادئة `VITE_`):**
- `FIREBASE_PROJECT_ID` (نفس معرّف مشروع Firebase للتحقق من ID Tokens)
- `GEMINI_API_KEY` (لأستاذ سراج ومساعد البحث)
- `SERPAPI_KEY` (لبحث Google وYouTube؛ الافتراضي 10 عمليات/مستخدم يومياً، 30 إجمالياً يومياً، وكاش 24 ساعة عبر `SERPAPI_DAILY_USER_CAP`, `SERPAPI_DAILY_GLOBAL_CAP`, `SERPAPI_CACHE_TTL_HOURS`)
- `N8N_WEBHOOK_URL` و `N8N_SECRET` (لتغذية الأستاذ سراج الراجعة على الكود عبر `/api/feedback`؛ عند تركهما فارغين تظهر شارة «قريباً»)

### 3) النشر
- المشروع مضبوط بملف `vercel.json` (`buildCommand: "npm run build"`, `outputDirectory: "dist"`) مع إعادة توجيه مسارات SPA دون التأثير على `/api/*` وملفات `/sql-wasm.wasm` وPWA.
- **ملاحظة مهمة حول Vercel Serverless**: حدود البحث اليومية، ومحدد السرعة لكل مستخدم، وكاش الـ 24 ساعة تعمل في الذاكرة (`in-memory`) لكل نسخة خادم بدون Firestore على الخادم، لذلك قد يُعاد ضبطها عند إعادة التشغيل البارد (cold start) أو تختلف بين النسخ المتوازية.

---

## إضافة لغة أو درس أو تحدي جديد
- **لغة جديدة**: أضفها في `data/languages.json` مع ملف منهج في `data/<lang>/curriculum.json`.
- **درس جديد**: أضف ملف JSON داخل `data/<lang>/lessons/<id>.json` (أو `data/lessons/` لبايثون)، وسيُكتشف تلقائياً عبر `curriculumLoader.ts`.
- **تحدي ساحة جديد**: أضف التذكرة في `data/<lang>/arena/tasks.json` مع `visibleTests`, `hiddenTests`, و3 `hints`.
