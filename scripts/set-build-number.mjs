/** رقم البناء = رقم التشغيل على GitHub، عشان كل نسخة جديدة تتثبّت فوق القديمة */
import fs from 'node:fs';
const n = Number(process.env.GITHUB_RUN_NUMBER || 1) + 100;
const a = JSON.parse(fs.readFileSync('app.json', 'utf8'));
a.expo.android.versionCode = n;
a.expo.ios.buildNumber = String(n);
fs.writeFileSync('app.json', JSON.stringify(a, null, 2) + '\n');
