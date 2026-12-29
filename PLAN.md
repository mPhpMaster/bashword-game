# خطة التنفيذ والهندسة التقنية — Bashword

> هذه الوثيقة تحول الدراسة الموجودة في [STUDY.md](./STUDY.md) إلى معمارية برمجية وخارطة طريق تنفيذية قابلة للتطبيق المباشر داخل `d:\laragon\www\bashword`.

---

## 1. اختيار المعمارية والتقنيات (Tech Stack Decision)

بيئة العمل المتوفرة على الجهاز (Laragon) تضم `Node.js v22` و `PHP 8.3` و `Composer`. بما أن **Bashword** لعبة جماعية لحظية (Real-Time) تعتمد على حالة غرف مؤقتة في الذاكرة + بث مخصص لكل لاعب (لإخفاء الكلمة السرية عن المخمّن)، قارنّا خيارين:

| المعيار | الخيار أ (الموصى به): Node.js + Socket.IO + React (Vite/TS) | الخيار ب: Laravel 11/12 + Reverb + Inertia/Vue |
| :--- | :--- | :--- |
| **الاستجابة اللحظية (WebSockets)** | مدمجة وبسيطة جداً عبر `Socket.IO` مع Rooms & Per-Socket Emit. | ممتازة عبر Reverb لكن تتطلب خادمَين + طوابير + ضبط أكبر. |
| **منع تسريب البيانات للمخمّن** | مباشر 100%: دالة `serializeRoomForPlayer(room, playerId)` لكل Socket. | يتطلب قنوات خاصة لكل لاعب (`PrivateChannel`) وإدارة Auth. |
| **سرعة التطوير والاختبار** | عالية جداً، كود مشترك (TypeScript Types) بين الواجهة والخادم. | متوسطة إلى عالية، لكن فصل الأنواع بين PHP و JS. |
| **الاستضافة المجانية/الخفيفة** | خادم واحد يخدم الواجهة + API + WebSockets (Render / Fly.io / Railway / VPS). | يحتاج PHP-FPM + WebSocket daemon + Redis للإنتاج. |

### القرار المقترح: **الخيار أ (Full-Stack TypeScript)**
- **الخادم (Server):** `Node.js 22` + `Express` (أو `Fastify`) + `Socket.IO` + `TypeScript`.
- **الواجهة (Client):** `React 19` + `Vite` + `TypeScript` + `Tailwind CSS` + `Framer Motion` (لأنيميشن اصطدام البطاقات وقلبها).
- **التخزين (Persistence):**
  - **حالة الغرف النشطة:** في الذاكرة (`In-Memory RoomStore`) مع تنظيف تلقائي (TTL)، وقابلية التبديل لاحقاً لـ Redis.
  - **مكتبة الكلمات والإحصائيات/الحزم المخصصة:** ملفات JSON منظمة في MVP، مع `SQLite` (عبر `better-sqlite3` أو `Drizzle`) في V1 لحفظ الحزم المخصصة والتحدي اليومي وسجل المباريات.
- **تعدد اللغات (i18n):** ملفات ترجمة خفيفة (`ar.json` / `en.json`) مع تبديل تلقائي لسمة `<html dir="rtl|ltr">`.
- **الاختبارات:** `Vitest` لاختبارات محرك التطبيع/التصادم وآلة الحالات + `Playwright` لاختبار تدفق غرفة متعددة اللاعبين.

---

## 2. معمارية النظام (System Architecture)

```mermaid
flowchart LR
    subgraph Clients["اللاعبون (متصفح جوال / كمبيوتر)"]
        G["المخمّن (Guesser)"]
        C1["مقدم تلميح 1"]
        C2["مقدم تلميح 2"]
        CN["مقدم تلميح N"]
    end

    subgraph Server["Bashword Server (Node.js + Socket.IO)"]
        WS["Socket Gateway & Auth Token"]
        RM["Room Manager & State Machine"]
        BE["Bash Engine (Normalize + Detect)"]
        PR["State Projector (Role-Based Filter)"]
        WP["Word Pack Loader (AR / EN / Custom)"]
    end

    G <-->|"Filtered State (No Secret Word!)"| WS
    C1 <-->|"Clue-Giver State"| WS
    C2 <-->|"Clue-Giver State"| WS
    CN <-->|"Clue-Giver State"| WS

    WS --> RM
    RM --> BE
    RM --> WP
    RM --> PR
    PR --> WS
```

> **مبدأ الأمان الأساسي (Role-Based Projection):** الخادم لا يبث كائن الغرفة الخام أبداً (`io.to(roomCode).emit(rawRoom)` ممنوع!). بدلاً من ذلك يمرر الحالة عبر `projectRoomState(room, playerId)` لكل لاعب:
> - إذا كان `playerId === room.currentRound.guesserId` والمرحلة ليست `ROUND_RESULT` ولا `GAME_OVER`:
>   - `secretWord` ← `null`
>   - `clues` أثناء `CLUE_SUBMISSION` و `BASH_REVIEW` ← مصفوفة حالات فقط (`{ playerId, submitted: boolean }`) بدون نص التلميحات!
>   - `clues` أثناء `GUESSING` ← التلميحات **الناجية فقط** بدون كشف التلميحات المحذوفة أو نصوصها (تُظهر فقط عدد التلميحات المحذوفة: *«اصطدمت 2 تلميحات!»*).

---

## 3. آلة حالات الغرفة (Room State Machine)

```mermaid
stateDiagram-v2
    [*] --> LOBBY : إنشاء غرفة
    LOBBY --> WORD_SELECT : بدء اللعبة (3+ لاعبين)
    WORD_SELECT --> CLUE_SUBMISSION : اختيار الكلمة السرية
    CLUE_SUBMISSION --> BASH_REVIEW : انتهاء المؤقت أو إرسال الجميع
    BASH_REVIEW --> GUESSING : اعتماد المراجعة أو انتهاء المؤقت
    GUESSING --> ROUND_RESULT : تخمين / تمرير / انتهاء المؤقت
    ROUND_RESULT --> WORD_SELECT : الجولة التالية (يوجد جولات متبقية)
    ROUND_RESULT --> GAME_OVER : اكتمال الجولات أو نفاد القلوب
    GAME_OVER --> LOBBY : العب مجدداً (نفس الغرفة)
```

### تفاصيل الانتقالات والمؤقتات
| المرحلة | المدة الافتراضية | شرط الانتقال المبكر |
| :--- | :---: | :--- |
| `LOBBY` | مفتوح | ضغط المضيف «ابدأ اللعبة» (≥ 3 لاعبين، أو ≥ 1 مع بوتات في V2). |
| `WORD_SELECT` | تلقائي (أو 10 ثوانٍ في نمط اختيار رقم 1–5) | اختيار الرقم أو التوليد التلقائي. |
| `CLUE_SUBMISSION` | 45 ثانية (قابل للتعديل: 30 / 45 / 60 / بدون مؤقت) | إرسال جميع مقدمي التلميحات. |
| `BASH_REVIEW` | 20 ثانية (تُتخطى تلقائياً إذا بقي 0 أو 1 تلميح؟ لا، تُعرض للمراجعة للتأكد من صحة التلميح الوحيد) | ضغط أغلبية/جميع مقدمي التلميحات «جاهز للكشف». |
| `GUESSING` | 60 ثانية (أو بدون مؤقت) | إرسال التخمين أو الضغط على «تمرير». |
| `ROUND_RESULT` | مفتوح (مع خيار انتقال تلقائي بعد 15 ثانية) | ضغط المضيف أو المخمّن «الجولة التالية». |

---

## 4. محرك كشف التصادم والتطبيع (Bash Engine Design)

يمر كل تلميح بـ **5 مراحل متسلسلة** عند الإرسال وعند إغلاق مرحلة التلميحات:

### المرحلة 1: التحقق الفوري عند الإدخال (Pre-Submit Validation)
1. **تقليم وتنظيف:** إزالة المسافات من البداية والنهاية + تطبيق `normalize('NFKC')`.
2. **كلمة واحدة فقط:** رفض وجود أي مسافة داخلية أو سطر جديد (`/\s/`).
3. **حروف صالحة:** السماح بالحروف العربية والإنجليزية والأرقام والشرطة الوسطية الاختيارية، ومنع الإيموجي والرموز العشوائية.
4. **حماية الكلمة السرية (Rule 2):**
   - تطبيع `clue` وتطبيع `secretWord` (وأي ترجمات مرتبطة بها إن وُجدت في بطاقة الكلمة).
   - رفض التلميح فوراً مع رسالة لطيفة للمقدم (دون كشفها لغيره) إذا:
     - تطابقا بعد التطبيع (`normClue === normSecret`).
     - احتوى أحدهما الآخر وكان طول الأصغر ≥ 3 أحرف (`normClue.includes(normSecret)` أو `normSecret.includes(normClue)` مثل `BOOK` و `BOOKEND`).

### المرحلة 2: دالة التطبيع اللغوي (`normalizeWord(text, lang)`)
- **عربي:**
  - إزالة التشكيل `[\u064B-\u065F\u0670]` والتطويل `\u0640`.
  - توحيد `[أإآٱ]` ← `ا`، `ى` ← `ي`، `ة` ← `ه` (لمفتاح المقارنة)، `ؤ` ← `و`، `ئ` ← `ي`.
  - إزالة بادئة `ال` التعريفية إذا كان طول الكلمة ≥ 5 أحرف وليست في قائمة الاستثناءات (`الله`, `الوان`, `المانيا`, ...).
- **إنجليزي:**
  - تحويل إلى `toLowerCase()`.
  - إزالة علامات الترقيم (مثل `'` و `-`).
  - تطبيق Stemmer خفيف للجمع والملكية (`cats` ← `cat`، `boxes` ← `box`، `cities` ← `city`).

### المرحلة 3: كشف التصادم التلقائي (Auto-Bash)
- تجميع التلميحات حسب `normalizedKey`.
- أي مفتاح يظهر **أكثر من مرة** ← تُوسم جميع تلميحاته بالحالة `AUTO_BASHED` مع ربطها بـ `bashGroupId` (ليعرف الأنيميشن أي بطاقات تصطدم ببعضها!).

### المرحلة 4: كشف الاشتباه الذكي (Soft Warnings للمراجعة)
- مقارنة أزواج التلميحات الناجية بـ **مسافة Levenshtein**:
  - إذا كانت المسافة = 1 (لكلمات طولها ≥ 4 أحرف، مثل `wurds` و `words` أو `طيارة` و `طياره`) ← تُوسم كـ `SIMILAR_WARNING` وتُبرز في شاشة المراجعة ليحسمها اللاعبون بضغطة واحدة.
- تحذير **اللغة المخالفة**: إذا كانت الغرفة عربية وكُتب تلميح بأحرف لاتينية (أو العكس) ← شارة خفيفة `تحقق: ليست ترجمة؟` (لا تُرفض تلقائياً لأن أسماء الأعلام مثل `Disney` مسموحة!).

### المرحلة 5: مراجعة اللاعبين (Peer Review)
- لكل تلميح في شاشة `BASH_REVIEW`، يستطيع مقدمو التلميحات الضغط لتبديل حالته:
  - `VALID` (ناجٍ ✅)
  - `MANUAL_BASHED` (تصادم يدوي 💥)
  - `INVALID_RULE` (مخالف للقواعد ❌ — مثل: كلمتين مدمجتين، قافية بلا رابط، ترجمة، مشتق من الإجابة)
- آلية القرار: **تصويت بالأغلبية البسيطة** (أو بضغطة المضيف في نمط «إشراف سريع») لمنع العبث.

---

## 5. نماذج البيانات وبروتوكول WebSocket

### نموذج الغرفة الأساسي (TypeScript Schema)
```ts
type Phase =
  | 'LOBBY'
  | 'WORD_SELECT'
  | 'CLUE_SUBMISSION'
  | 'BASH_REVIEW'
  | 'GUESSING'
  | 'ROUND_RESULT'
  | 'GAME_OVER';

interface RoomSettings {
  language: 'ar' | 'en' | 'mixed';
  mode: 'classic' | 'endless' | 'blitz';
  totalRounds: number;           // افتراضي 13
  clueTimeSec: number;           // 0 = بلا مؤقت، افتراضي 45
  reviewTimeSec: number;         // افتراضي 20
  guessTimeSec: number;          // 0 = بلا مؤقت، افتراضي 60
  wordPackIds: string[];
  allowTwoCluesForThreePlayers: boolean;
  wrongGuessPenalty: boolean;    // قاعدة Just One الكلاسيكية
  allBashedBehavior: 'free_pass' | 'blind_guess' | 'reclue';
}

interface ClueEntry {
  id: string;
  playerId: string;
  rawText: string;
  normalizedKey: string;
  status: 'VALID' | 'AUTO_BASHED' | 'MANUAL_BASHED' | 'INVALID_RULE';
  bashGroupId?: string;
  warnings: ('SIMILAR' | 'CROSS_SCRIPT' | 'LONG_WORD')[];
  flagVotes: string[];           // playerIds الذين صوّتوا باستبعاده
}
```

### أحداث Socket.IO
**من العميل إلى الخادم (`Client -> Server`):**
- `room:create` (`{ playerName, avatar, language }`) ← يعيد `{ roomCode, playerId, reconnectToken }`
- `room:join` (`{ roomCode, playerName, avatar, reconnectToken? }`)
- `room:settings:update` (`Partial<RoomSettings>`) — للمضيف فقط في `LOBBY`
- `room:pack:upload` (`{ name, words: string[] }`) — حزمة مخصصة
- `game:start` ()
- `round:pick_word_index` (`{ index: 0..4 }`) — للمخمّن في نمط البطاقة
- `clue:submit` (`{ text }`) — يعيد تأكيد أو خطأ فوري (`RULE_VIOLATION`)
- `review:toggle_flag` (`{ clueId, reason }`) — لمقدمي التلميحات فقط
- `review:ready` () — لمقدمي التلميحات
- `guess:submit` (`{ text }`) — للمخمّن فقط
- `guess:pass` () — للمخمّن فقط
- `guess:override_accept` () — لمقدمي التلميحات لقبول تخمين قريب إملائياً
- `round:next` ()
- `reaction:send` (`{ emoji }`)

**من الخادم إلى العميل (`Server -> Client`):**
- `room:state` (`ProjectedRoomState`) — حالة مخصصة لكل لاعب
- `timer:sync` (`{ phaseEndsAt, serverNow }`)
- `reaction:broadcast` (`{ playerId, emoji }`)
- `toast:notice` (`{ type, code, message }`)

---

## 6. هيكل المشروع المقترح (`d:\laragon\www\bashword`)

```text
bashword/
├── STUDY.md                  # الدراسة الشاملة
├── PLAN.md                   # خطة التنفيذ والمعمارية
├── README.md                 # فهرس المشروع
├── package.json              # Workspaces (shared + server + client)
├── shared/                   # كود وأنواع مشتركة بين الخادم والعميل
│   └── src/
│       ├── types.ts          # الواجهات وأحداث Socket
│       ├── normalizer.ts     # التطبيع اللغوي (عربي/إنجليزي)
│       └── bashEngine.ts     # خوارزمية كشف التصادم والقواعد
├── server/                   # خادم Node.js + Socket.IO
│   ├── data/
│   │   └── packs/            # حزم الكلمات (ar-classic.json, en-classic.json, ...)
│   └── src/
│       ├── index.ts          # Express + Socket.IO bootstrap
│       ├── roomManager.ts    # إدارة الغرف و TTL وإعادة الاتصال
│       ├── stateMachine.ts   # انتقالات المراحل والمؤقتات
│       ├── projector.ts      # تصفية الحالة حسب الدور (Anti-Cheat)
│       └── socketHandlers.ts # معالجات الأحداث
├── client/                   # تطبيق React + Vite + Tailwind
│   └── src/
│       ├── locales/          # ar.json / en.json
│       ├── components/       # البطاقات، أنيميشن Bash، شريط المؤقت، دليل القواعد
│       ├── screens/          # Home, Lobby, ClueScreen, ReviewScreen, GuessScreen, RecapScreen
│       ├── hooks/            # useSocket, useSound, useRoom
│       └── stores/           # Zustand store لحالة الغرفة المحلية
└── tests/                    # اختبارات شاملة
    ├── normalizer.test.ts    # اختبارات التطبيع العربي والإنجليزي
    ├── bashEngine.test.ts    # اختبارات التصادم والقواعد الـ 7
    ├── projector.test.ts     # اختبار أمان عدم تسريب الكلمة للمخمّن
    └── stateMachine.test.ts  # اختبارات دورة المباراة الكاملة
```

---

## 7. خارطة الطريق المرحلية (Execution Roadmap)

### المرحلة 1: النواة القابلة للعب (MVP — الأولوية القصوى)
- [ ] تهيئة مشروع Monorepo (`shared`, `server`, `client`) بـ TypeScript + Vite + Tailwind + Socket.IO.
- [ ] بناء واختبار `normalizer.ts` و `bashEngine.ts` (دعم كامل للعربية والإنجليزية + جميع القواعد الآلية).
- [ ] بناء `roomManager.ts` و `stateMachine.ts` و `projector.ts` مع اختبارات وحدة تضمن عدم تسريب الكلمة السرية.
- [ ] إعداد حزمتين أساسيتين غنيتين: **250+ كلمة عربية** و **250+ كلمة إنجليزية** (مع ترجمات متقاطعة لمنع الغش بالترجمة).
- [ ] بناء شاشات اللعب الأساسية بتصميم Mobile-First ودعم RTL/LTR كامل:
  - الصفحة الرئيسية (إنشاء غرفة / انضمام برمز).
  - اللوبي (قائمة اللاعبين، الإعدادات، نسخ رابط الدعوة، دليل القواعد السريع).
  - شاشة كتابة التلميح + شاشة انتظار المخمّن.
  - شاشة المراجعة والتصادم (Review & Bash).
  - شاشة التخمين (عرض التلميحات الناجية + تخمين/تمرير + زر «قبول قريب»).
  - شاشة نتيجة الجولة (عرض التلميحات المصطدمة!) وشاشة نهاية اللعبة.
- [ ] تشغيل وتجربة محلية عبر `npm run dev` مع اختبار متعدد المتصفحات (3–5 تبويبات).

### المرحلة 2: الصقل والمتعة (V1 — Party Polish)
- [ ] أنيميشن **Bash!** (تصادم البطاقات المتطابقة وتناثرها + قلب البطاقات الناجية).
- [ ] مؤثرات صوتية خفيفة قابلة للكتم (كتابة، تصادم، كشف، إجابة صحيحة، تمرير، مؤقت).
- [ ] **وضع الـ 3 لاعبين** (تلميحان لكل مقدم تلميح).
- [ ] إعادة الاتصال السلسة (`reconnectToken`) ونقل المضيف تلقائياً عند المغادرة.
- [ ] **حزم الكلمات المخصصة** (إنشاء/استيراد كلمات خاصة بالجلسة) + إضافة حزم ثقافة بوب وعربية متنوعة.
- [ ] أوضاع إضافية: `Endless Streak` و `Blitz`.
- [ ] تفاعلات الإيموجي العائمة + ألقاب نهاية المباراة (`Bash Magnet`, `Lone Wolf`, `Clutch Guesser`) + بطاقة ملخص قابلة للمشاركة كصورة.

### المرحلة 3: التوسع والذكاء الاصطناعي (V2 — Advanced)
- [ ] **بوتات ذكية (AI Players):** للعب الفردي أو إكمال الغرف الصغيرة (مقدمو تلميحات + مخمّن).
- [ ] **حكم AI اختياري (Smart Referee):** فحص اختياري في شاشة المراجعة لكشف الكلمات المدمجة والقوافي بلا رابط والترجمات.
- [ ] **التحدي اليومي (Daily Bash):** كلمة يومية عالمية مع لوحة نتائج وبطاقة مشاركة.
- [ ] **وضع الشاشة المشتركة (TV / Streamer Mode):** رابط عرض خاص للشاشة الكبيرة/البث.
- [ ] تجهيز النشر الإنتاجي (Docker / Render / VPS + ربط نطاق مخصص).

---

## 8. خطة الاختبارات والجودة (QA Checklist)

1. **اختبارات المحرك اللغوي (`normalizer.test.ts` & `bashEngine.test.ts`):**
   - `BOOK` و `BOOKEND` ← رفض تلقائي.
   - `book` و `Books` و `BOOK` ← تصادم تلقائي (`AUTO_BASHED`).
   - `كتاب` و `الكتاب` و `كِتَاب` ← تصادم تلقائي.
   - `أحمد` و `احمد` ← تصادم تلقائي.
   - `STOP DOING THIS` ← رفض (مسافات).
   - `words` و `wurds` ← تنبيه تشابه (`SIMILAR`) في شاشة المراجعة.
2. **اختبارات الأمان (`projector.test.ts`):**
   - التحقق الآلي أن كائن الحالة المرسل لـ `guesserId` لا يحتوي الكلمة السرية ولا نصوص التلميحات في `CLUE_SUBMISSION` أو `BASH_REVIEW`، ولا يحتوي نصوص التلميحات المحذوفة في `GUESSING`.
3. **اختبارات التكامل (E2E):**
   - محاكاة 4 لاعبين يلعبون مباراة كاملة (تخمين صحيح، تخمين خاطئ، تمرير، تصادم كامل، انقطاع اتصال وعودة).

---

## 9. قرارات سريعة قبل بدء البرمجة

قبل الانتقال من التخطيط إلى كتابة الكود (المرحلة 1)، يُفضّل تأكيد 4 نقاط:
1. **التقنية:** هل تعتمد **Node.js + Socket.IO + React (Vite/TS)** أم تفضّل **Laravel + Reverb** (بما أن المشروع داخل Laragon)؟
2. **اللغة الافتراضية:** هل تبدأ الواجهة بـ **العربية افتراضياً مع زر تبديل للإنجليزية** أم العكس؟
3. **قاعدة العقوبة عند الخطأ:** هل نعتمد قاعدة *Just One* الكلاسيكية (الخطأ يخسّر جولة إضافية) أم النمط الخفيف (الخطأ = 0 نقاط فقط) كخيار افتراضي؟
4. **الهوية البصرية:** هل تفضّل ثيم **فاتح مرح (بطاقات ورقية وألوان جريئة)** أم **داكن نيون (أسلوب ألعاب البثوث والديسكورد)**؟
