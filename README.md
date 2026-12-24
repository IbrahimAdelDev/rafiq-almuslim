# رفيق المسلم

تطبيق أندرويد وiPhone (React Native / Expo): مواقيت الصلاة بمنبه وودجت، المصحف كامل، الأذكار والرقية، حسابات شخصية، مهام وبومودورو. كله شغال بدون إنترنت.

## تحديث الريبو الموجود عندك

استبدل ملفات المشروع بالملفات الجديدة (سيب فولدر `.git` زي ما هو)، وبعدها:

```bash
git add -A
git commit -m "version 2"
git push
```

من **Actions** استنى البناء، وبعدها نزّل من **Releases**:

- `rafiq-almuslim.apk` لموبايلات أندرويد.
- `rafiq-almuslim-google-play.aab` لجوجل بلاي (بيظهر بعد إضافة مفتاح التوقيع).
- `rafiq-almuslim-unsigned.ipa` للـ iPhone (محتاج توقيع).

## iPhone

آبل مش بتسمح بتثبيت تطبيق من غير توقيع. قدامك طريقين:

1. **تجربة على موبايلك مجانًا:** برنامج [Sideloadly](https://sideloadly.io) على Windows أو Mac. افتح ملف الـ IPA فيه، ووصّل الـ iPhone، ووقّع بـ Apple ID. النسخة بتشتغل 7 أيام وبعدها تعيد التوقيع. الودجت ممكن ماتشتغلش بالحساب المجاني.
2. **نشر على App Store أو TestFlight:** محتاج اشتراك Apple Developer السنوي (99 دولار).

على iPhone المنبه إشعار بصوت لحد 30 ثانية، وبيتأثر بالوضع الصامت. ومجدول 12 يوم لقدّام، فافتح التطبيق مرة كل أسبوع على الأقل.

## المصحف

- النص والخط من مجمع الملك فهد لطباعة المصحف الشريف (الإصدار 3.0)، برواية حفص، من حزمة `@quran.ws/text` (رخصة CC BY 4.0).
- اتقارن بالكامل آليًا (6236 آية) مع: إصدار المجمع 0.18، ونص QuranEnc، ونص Tanzil. الحروف مطابقة في كل الآيات، والفروق الوحيدة في ترميز التنوين وعلامات الرسم.
- `npm test` بيقارن بصمة النص، فأي تغيير فيه ولو حرف بيوقف البناء. **ماتعدّلش `src/data/quran.json` بإيدك.**
- قبل النشر للجمهور، خلي حافظ أو شيخ يراجع العرض على موبايل حقيقي.

## الحسابات

- كل الحسابات في `src/finance.ts` ولها اختبارات. البيانات على الجهاز بس، والنسخة الاحتياطية من الإعدادات.
- الدخل المستمر بيتقدّر بمتوسط آخر 3 شهور قبضت فيهم فعلًا.

## المنبه

المنبهات على أندرويد مجدولة 30 يوم لقدّام وبتتجدد لوحدها. الودجت معاه مواقيت 60 يوم. لو عملت «إيقاف إجباري» للتطبيق، أندرويد بيلغي منبهاته لحد ما تفتحه تاني.

## الأذان

- على أندرويد بيشتغل الأذان كامل وقت الصلاة، والفجر له تسجيل خاص. اسحب الإشعار لإيقافه. الصوت بمستوى صوت **المنبه** في الهاتف.
- على iPhone أول الأذان بس، لأن حد آبل 30 ثانية.
- لتغيير المؤذن: استبدل `adhan.ogg` و`adhan_fajr.ogg` (و`adhan_ios.wav` و`adhan_fajr_ios.wav`) في `assets/sounds` بنفس الأسماء، وغيّر `adhan-v1` و`adhan-fajr-v1` في `src/alarms.ts` إلى `v2`. استخدم تسجيل معاك إذن بنشره.
- حقوق التسجيلات في `docs/AUDIO_CREDITS.md`.

## دقة المواقيت

- المكان من GPS، والتوقيت من المنطقة الزمنية للجهاز، وطريقة الحساب تلقائية حسب الدولة (وتتغير يدويًا من الإعدادات). لو سافرت، كله بيتغيّر أول ما تفتح التطبيق.
- الحساب داخل التطبيق (`src/solar.ts`). `npm test` بيقارنه بجدول دار الإفتاء لديسمبر 2026 وعينات من شهور تانية: أقصى فرق دقيقة واحدة.
- قبل ما تنشر في دولة، قارن كام يوم من مواسم مختلفة بالجدول الرسمي بتاعها. التعديلات في `METHODS` داخل `src/prayer.ts`.

## النشر على Google Play

### 1) مفتاح التوقيع (مرة واحدة)

`keytool` أداة صغيرة بتيجي مع Java. لو معندكش Android Studio، نزّل [Java 17 (Temurin)](https://adoptium.net) وهتلاقيه فيها. شغّل الأمر **برّه** فولدر المشروع، واختار باسورد قوي:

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

