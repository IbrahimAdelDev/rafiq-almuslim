# رفيق المسلم — تطبيق موبايل (React Native / Expo)

أذكار الصباح والمساء والرقية، مواقيت الصلاة بمنبه، ودجت للشاشة الرئيسية، مهام، وبومودورو. كله شغال من غير إنترنت.

## تطلّع ملف APK (من غير أي أدوات موبايل)

محتاج بس **Git** وحساب **GitHub**.

1. اعمل Repository جديد فاضي على GitHub باسم `rafiq-almuslim` (من غير README). خليه **Public** عشان تقدر تفتح رابط التحميل من موبايلك من غير تسجيل دخول.
2. فك الضغط، وافتح Terminal جوّه فولدر المشروع، واكتب (غيّر `USERNAME` لاسمك):

   ```bash
   git init -b main
   git add .
   git commit -m "Rafiq Al-Muslim app"
   git remote add origin https://github.com/USERNAME/rafiq-almuslim.git
   git push -u origin main
   ```
3. افتح تبويب **Actions** في الريبو، واستنى لحد ما العلامة تبقى خضرا ✅.
4. من موبايلك افتح `https://github.com/USERNAME/rafiq-almuslim/releases` ونزّل `rafiq-almuslim.apk`.
5. افتحه، ووافق على «السماح بالتثبيت من هذا المصدر»، وثبّت.

أي `git push` بعد كده بيطلّع نسخة جديدة، وتتثبّت فوق القديمة من غير ما بياناتك تضيع.

## أول تشغيل

1. وافق على إذن **الموقع** لما يظهر. لو رفضت، التطبيق يستخدم مكان تقريبي حسب المنطقة الزمنية للجهاز.
2. تبويب **الصلاة** ← **🔔 تفعيل المنبه** ← اسمح بالإشعارات (وبالمنبهات لو طلبها).
3. **⚙️ الإعدادات** ← **🔋 إلغاء توفير البطارية** ← «بدون قيود».
4. **🔊 جرّب المنبه** واقفل الشاشة: لازم يرن بعد 10 ثواني. مستوى الصوت هو مستوى صوت **المنبه** في الهاتف.
5. **📱 إضافة الودجت**.

المنبهات مجدولة 20 يوم لقدّام وبتتجدد لوحدها لما تفتح التطبيق أو الودجت يتحدّث. لو عملت «إيقاف إجباري» للتطبيق، أندرويد بيلغي كل منبهاته لحد ما تفتحه تاني.

## تغيير صوت المنبه لأذان

حط ملف WAV مكان `assets/sounds/prayer_alarm.wav` بنفس الاسم، وغيّر `prayer-alarm-v1` في `src/alarms.ts` إلى `prayer-alarm-v2`، وارفع التعديل. (على iPhone الحد الأقصى 30 ثانية.)

## دقة المواقيت

- المكان من GPS، والتوقيت من المنطقة الزمنية للجهاز، وطريقة الحساب تلقائية حسب الدولة (وتتغير يدويًا من الإعدادات). لو سافرت، كله بيتغيّر أول ما تفتح التطبيق.
- الحساب داخل التطبيق (`src/solar.ts`). `npm test` بيقارنه بجدول دار الإفتاء لديسمبر 2026 وعينات من شهور تانية: أقصى فرق دقيقة واحدة.
- قبل ما تنشر في دولة، قارن كام يوم من مواسم مختلفة بالجدول الرسمي بتاعها. التعديلات في `METHODS` داخل `src/prayer.ts`.

## التطوير بـ Android Studio (اختياري)

1. ثبّت [Node.js 22 LTS](https://nodejs.org) و[Android Studio](https://developer.android.com/studio) بالإعدادات الافتراضية (Standard).
2. في Android Studio: **More Actions ← SDK Manager ← SDK Tools**، وعلّم على **Android SDK Command-line Tools** و**Android SDK Platform-Tools** ثم Apply.
3. عرّف مكان الـ SDK والـ Java، وبعدها افتح Terminal جديد:

   **Linux** — ضيف في آخر `~/.bashrc` (عدّل مسار Android Studio لو مختلف عندك):

   ```bash
   export ANDROID_HOME=$HOME/Android/Sdk
   export JAVA_HOME=/opt/android-studio/jbr
   export PATH=$PATH:$ANDROID_HOME/platform-tools:$JAVA_HOME/bin
   ```

   **Windows** — في PowerShell:

   ```powershell
   setx ANDROID_HOME "$env:LOCALAPPDATA\Android\Sdk"
   setx JAVA_HOME "C:\Program Files\Android\Android Studio\jbr"
   ```

   وحط المشروع في مسار قصير بحروف إنجليزي زي `C:\dev\rafiq-almuslim`.
4. وافق على تراخيص الـ SDK. Linux: `$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager --licenses` — Windows: `& "$env:ANDROID_HOME\cmdline-tools\latest\bin\sdkmanager.bat" --licenses`
5. على الموبايل: الإعدادات ← حول الهاتف ← اضغط 7 مرات على «رقم الإصدار» ← خيارات المطوّر ← فعّل **USB debugging**. وصّله بالكابل ووافق على الرسالة.
6. جوّه فولدر المشروع:

   ```bash
   npm ci
   npx expo run:android
   ```

بعد أول مرة، أي تعديل في الكود بيظهر على الموبايل فورًا. عدّل الكود في VS Code عادي؛ فولدر `android` بيتولّد لوحده فمتعدلش جواه. لو ركّبت نسخة GitHub قبل كده، احذفها من الموبايل الأول لأن التوقيع مختلف.

## النشر على Google Play

### 1) مفتاح التوقيع (مرة واحدة)

`keytool` بييجي مع Android Studio. شغّل الأمر **برّه** فولدر المشروع، واختار باسورد قوي:

```bash
keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

احفظ `upload.jks` والباسورد في مكان آمن (نسختين)، ومتبعتهمش لحد ومترفعهمش على GitHub.

حوّل الملف لنص — Linux: `base64 -w0 upload.jks > key.txt` — Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\upload.jks")) | Set-Content key.txt`

في الريبو: **Settings ← Secrets and variables ← Actions ← New repository secret**، وضيف:

- `KEYSTORE_BASE64` = محتوى `key.txt`
- `KEYSTORE_PASSWORD` = الباسورد

وامسح `key.txt`. أي بناء بعد كده هيطلّع كمان `rafiq-almuslim-google-play.aab` في Releases.

### 2) صفحة سياسة الخصوصية

في الريبو: **Settings ← Pages ← Deploy from a branch ← main ← /docs ← Save**. الرابط: `https://USERNAME.github.io/rafiq-almuslim/`

### 3) Play Console

1. اعمل حساب مطوّر، وأنشئ التطبيق (مجاني)، وارفع ملف الـ AAB في **Closed testing**.
2. حط رابط سياسة الخصوصية، واملأ Data safety واستبيان التصنيف العمري حسب اللي التطبيق بيعمله فعلًا.
3. لو سألك عن إذن **Exact alarm**: التطبيق منبه، والمستخدم بيفعّل منبه كل صلاة في وقتها. لو جوجل رفضت الإذن، احذف سطر `USE_EXACT_ALARM` من `app.json`؛ التطبيق ساعتها هيطلب الإذن من المستخدم بنفسه.

**قبل أول رفع:** تأكد من اسم الحزمة `com.ibrahimadel.rafiqalmuslim` في `app.json`، لأنه ميتغيرش بعد النشر.

## ملاحظات

**Expo Go لا يدعم الودجت ولا صوت المنبه.** نسخة iPhone محتاجة Mac وحساب مطور Apple، والودجت حاليًا أندرويد فقط.
