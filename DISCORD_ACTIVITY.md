# دليل تشغيل Bashword كـ Discord Activity

تم تجهيز **Bashword** بالكامل للعمل كـ **Discord Activity** عبر `@discord/embedded-app-sdk`:
- يقرأ حساب المستخدم تلقائياً (الاسم + صورة البروفايل في ديسكورد) عبر OAuth2.
- يقرأ جميع الأصدقاء المتصلين في نفس الروم الصوتي (`instanceId`).
- **استضافة وانضمام تلقائي:** أول شخص يفتح اللعبة داخل الروم الصوتي يصبح **قائد الغرفة (Host)** تلقائياً، وكل صديق يضغط **Join Activity** في نفس الروم ينضم مباشرة لنفس الغرفة بدون رموز أو روابط!
- يدعم زر **«دعوة أصدقاء ديسكورد»** داخل اللوبي مباشرة عبر `openInviteDialog()`.

---

## خطوات التفعيل (4 خطوات فقط)

### 1. إنشاء التطبيق في Discord Developer Portal
1. ادخل إلى: https://discord.com/developers/applications
2. اضغط **New Application** وسمّه **Bashword**.
3. من قائمة **OAuth2**:
   - انسخ **`CLIENT ID`**.
   - اضغط **Reset Secret** وانسخ **`CLIENT SECRET`**.
   - أضف في **Redirects** الرابط التالي (مطلوب لبعض اختبارات OAuth):
     `https://bashword-game.vercel.app`

### 2. تفعيل Activities وضبط URL Mappings
1. من القائمة الجانبية ادخل إلى **Activities → Settings**:
   - فعّل خيار **Enable Activities**.
2. من القائمة الجانبية ادخل إلى **Activities → URL Mappings**:
   - أضف قاعدة واحدة:
     - **PREFIX:** `/`
     - **TARGET:** `bashword-game.vercel.app`
   - *(ملاحظة: ديسكورد يمرّر تلقائياً طلبات `/.proxy/api/...` و `/.proxy/socket.io/...` إلى هذا الـ Target).*

### 3. إضافة المفاتيح إلى Vercel (أو `.env` محلياً)
أضف هذين المتغيرين في إعدادات المشروع على Vercel (**Settings → Environment Variables**) أو عبر الطرفية:

```bash
vercel env add DISCORD_CLIENT_ID production
vercel env add DISCORD_CLIENT_SECRET production
```

ثم أعد النشر (Redeploy) مرة واحدة لتفعيل المتغيرات:
```bash
vercel deploy --prod --yes
```

*(ملاحظة: لا تحتاج لوضع `DISCORD_CLIENT_SECRET` في الواجهة أبداً — الخادم يقرأه بأمان في `/api/discord/token`، والواجهة تجلب `DISCORD_CLIENT_ID` العام تلقائياً من `/api/discord/config`).*

### 4. التجربة داخل ديسكورد!
1. افتح ديسكورد وفعّل **Developer Mode** (من User Settings → Advanced).
2. ادخل أي روم صوتي في سيرفر تجريبي (أقل من 25 عضواً أثناء التطوير).
3. اضغط أيقونة الصاروخ 🚀 (**Start an Activity**) واختر **Bashword**.
4. سيتصل بحسابك تلقائياً وينشئ الغرفة ويجعلك القائد، وأي صديق معك في الروم يضغط **Join** يدخل معك مباشرة بصورته واسمه في ديسكورد!
