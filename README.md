# حكاية كود — Hekayet Code

منصة تعليمية عربية تفاعلية لتعلّم البرمجة من الصفر للاحتراف لطلاب الجامعات التكنولوجية، عبر حكايات وحوارات تفاعلية بين **الأستاذ سراج** وتلميذه **كوكو** مع تشغيل فوري للكود داخل المتصفح.

---

## المميزات الأساسية
- **تعلّم بالحكاية والتجربة**: دروس تفاعلية بصيغة محادثة مع تحديات برمجية حية، أسئلة اختيار من متعدد، وتوقّع مخرجات.
- **مسارات متعددة اللغات داخل المتصفح**:
  - **Python** (Pyodide WebAssembly + دعم `input()` التفاعلي)
  - **JavaScript** (Web Worker معزول)
  - **HTML5 & CSS3** (معاينة حية Sandboxed Iframe + فحص DOM/Computed Styles)
  - **SQL** (`sql.js` WebAssembly + جداول نتائج حقيقية)
  - **C++ & Java** (هياكل المناهج + تشغيل سحابي اختياري عبر Judge0)
- **ساحة التحدي (Problem-Solving Arena)**: 45 تذكرة هندسية حقيقية مع اختبارات ظاهرة ومخفية، 3 تلميحات، وشرح هندسي يفتح بعد الحل أو 5 محاولات، بالإضافة إلى **التحدي اليومي (+100 XP)**.
- **تحديد المستوى التكيفي (Placement Test)**: 12–15 سؤالاً بدون تلميحات لتحديد المستوى المناسب لكل مسار.
- **لوحة المتعلم ولوحة الصدارة والشهادات**: Bento Dashboard، خريطة نشاط 12 أسبوعاً، خريطة مهارات، لوحة صدارة عالمية/جامعية، 37 شارة، وشهادات PNG قابلة للتحميل.
- **اسأل الأستاذ سراج (Contextual AI)**: مساعد ذكي مدمج داخل الدرس فقط لمساعدة الطالب على فهم كود الدرس الحالي عبر `/api/ask-siraj`.
- **تطبيق ويب تقدمي (PWA)**: قابل للتثبيت على الهواتف وسطح المكتب مع دعم العمل دون اتصال.

---

## التشغيل والتطوير محلياً

```bash
npm install
npm run dev
```

يعمل الخادم (`server.ts` على المنفذ `3000`) عبر Express مع Vite Middleware في التطوير، ويشغّل واجهة React مع مسارات API:
- `POST /api/ask-siraj`
- `POST /api/remote-run`

للبناء والتشغيل في الإنتاج:
```bash
npm run build
npm start
```

---

## متغيرات البيئة (`.env`)
انسخ `.env.example` إلى `.env` واضبط القيم حسب الحاجة:
- `GEMINI_API_KEY`: مطلوب لتفعيل ميزة «اسأل الأستاذ سراج» داخل الدروس (`/api/ask-siraj`).
- `JUDGE0_API_URL` و `JUDGE0_API_KEY`: اختياريان لتفعيل التشغيل السحابي لمساري C++ و Java عبر Judge0.
- `VITE_JUDGE0_ENABLED`: اضبطها على `"true"` عند تفعيل Judge0 لإظهار المسارات السحابية كمتاحة.

---

## إعداد Firebase و Firestore
1. في **Firebase Console > Authentication > Sign-in method**:
   - فعّل **Google** و **Email/Password** (مطلوب لتدفق التفعيل وإعادة تعيين كلمة المرور).
2. نشر قواعد الأمان والفهارس المركبة:
   ```bash
   npx eslint firestore.rules
   firebase deploy --only firestore:rules,firestore:indexes
   ```
3. **ملاحظة مكافحة الغش (Anti-Cheat)**:
   - قواعد `firestore.rules` الحالية تفرض الملكية (`uid == auth.uid`)، التحقق من البريد (`email_verified`)، حدود الحقول، وعدم نقصان الـ XP والـ Streak، مع سقف لكل تحديث.
   - للإنتاج الكامل، يُنصح بنقل احتساب النقاط ومنح الشارات وتحديث `publicProfiles` إلى **Firebase Cloud Functions (Admin SDK)** بحيث يكون الخادم هو مصدر الحقيقة الوحيد للـ XP والـ Badges.

---

## إضافة لغة أو درس أو تحدي جديد
- **لغة جديدة**: أضفها في `data/languages.json` مع ملف منهج في `data/<lang>/curriculum.json`.
- **درس جديد**: أضف ملف JSON داخل `data/<lang>/lessons/<id>.json` (أو `data/lessons/` لبايثون)، وسيُكتشف تلقائياً عبر `curriculumLoader.ts`.
- **تحدي ساحة جديد**: أضف التذكرة في `data/<lang>/arena/tasks.json` مع `visibleTests`, `hiddenTests`, و3 `hints`.
