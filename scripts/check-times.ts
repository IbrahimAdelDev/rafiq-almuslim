/** يقارن المحرّك بجداول القاهرة المنشورة: npm test */
import fs from 'node:fs';
import { computeDay, rawTimes } from '../src/solar.ts';
const K = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
const { rows } = JSON.parse(fs.readFileSync(new URL('./reference-cairo.json', import.meta.url), 'utf8')) as { rows: string[] };
const o = { method: { name: '', fajr: 19.5, isha: 17.5 }, asrFactor: 1 as const };
const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const sec = (s: string) => s.split(':').reduce((a, x, i) => a + Number(x) * [3600, 60, 1][i], 0);
let same = 0, total = 0, worst = 0, minutes = 0;
for (const r of rows) {
  const [md, ...ref] = r.split(' '), [m, d] = md.split('-').map(Number);
  const t = computeDay(2026, m, d, 30.06, 31.27, o), raw = rawTimes(2026, m, d, 30.06, 31.27, o);
  K.forEach((k, i) => {
    const diff = Math.abs(sec(f.format(t[k])) - sec(ref[i])) / 60;
    total++; if (diff === 0) same++; minutes = Math.max(minutes, diff);
    worst = Math.max(worst, Math.abs(sec(f.format(raw[k])) - sec(ref[i])));
  });
}
console.log(`${same}/${total} identical to the published minute; max displayed difference ${minutes} min; max raw difference ${worst}s`);
if (minutes > 1) process.exit(1);
