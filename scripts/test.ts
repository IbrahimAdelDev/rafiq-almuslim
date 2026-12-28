/** اختبارات المشروع: npm test */
process.env.TZ = 'Africa/Cairo';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { NO_ZAKAT, zakat, EMPTY, gramPrice, holdingValue, portfolio, sellPart, wealth, withLocalPrice, addMonths, circleGot, debtInstallment, debtPlan, dues, estimate, goalNeed, parseAmount, totals, verdict, type Fin, type Gold, type Holding } from '../src/finance.ts';
import { governorate } from '../src/governorates.ts';
import { fastsOn, fromHijri, hijri, nextHijriYear } from '../src/hijri.ts';
import { fileOf, grade, newPart, NO_HIFZ, oldAudio, oldRecs, RECITERS, slice, toggleWeak, urlsOf, type Rec } from '../src/hifz.ts';
import { marksOf, newLive, step, toText, wordSizes, type Mark } from '../src/listen.ts';
import { addQada, alarms, doneWird, markSalah, newWird, night, NO_SALAH, notes, parseDay, ramadanNow, REMIND, rollWird, streak, type Ctx } from '../src/plan.ts';
import { clockWords, cut, gapFor, parse, phrases, plain, spanWords, speakable, understand, VERSES, yesNo, type Book } from '../src/voice.ts';
import { computeDay, qibla, sunAt, toMakkah } from '../src/solar.ts';

const read = (p: string) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const test = (n: string, f: () => void) => { f(); console.log('ok ', n); };

test('المصحف: 114 سورة، 6236 آية، 604 صفحة، والنص لم يتغير منذ المطابقة', () => {
  const q = read('../src/data/quran.json');
  assert.deepEqual([q.a.length, q.e.length, q.p.length, q.j.length, q.q.length, q.s.length], [6236, 6236, 604, 30, 240, 114]);
  assert.equal(crypto.createHash('sha256').update(q.a.join('\n')).digest('hex'), '00d532c88ad524599391471289f4988e52b086c4d162399328cc6cd40117be8f');
  assert.ok(q.p.every((x: number, i: number) => i === 0 || x > q.p[i - 1]));
});
test('صفحات المصحف المطبوع: كل كلمة مرة واحدة وبالترتيب', () => {
  const q = read('../src/data/quran.json'), m: (string | number[])[][] = read('../src/data/mushaf.json');
  assert.equal(m.length, 604);
  m.forEach((p, i) => assert.equal(p.length, i < 2 ? 8 : 15, `صفحة ${i + 1}`));
  assert.equal(m.flat().filter((x) => typeof x === 'string' && x[0] === 's').length, 114); assert.equal(m.flat().filter((x) => x === 'b').length, 112);
  const text: string[][] = q.a.map(() => []); let at = 0;
  m.forEach((p, n) => p.forEach((x) => {
    if (typeof x === 'string') return;
    for (let k = 3; k < x.length; k += 3) {
      assert.ok(x[k] === at || x[k] === at + 1); at = x[k]; assert.equal(text[at].length, x[k + 1]);
      text[at].push(...q.a[at].split(' ').slice(x[k + 1], x[k + 2])); assert.ok(at >= q.p[n] - 1 && (n === 603 || at <= q.p[n + 1]));
    }
  }));
  assert.equal(crypto.createHash('sha256').update(text.map((x) => x.join(' ')).join('\n')).digest('hex'), '00d532c88ad524599391471289f4988e52b086c4d162399328cc6cd40117be8f');
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(new URL('../src/data/mushaf.json', import.meta.url))).digest('hex'), '9c9f604d179a8d26e2789980ed16d09e1c2e3b46971e0e9d0758463dae6d568f');
});
test('التفسير: لكل آية شرح، والنصوص لم تتغير', () => {
  for (const [f, empty, sha] of [['moyassar', 0, '0842c34edd715b2a549bce034d1f46c0d4881edf2cd24017d2d4122745426e32'], ['siraj', 2588, '376b4158303962ee3cac47e216a6ddc5bef5f512774d3f166d08b555c74ea5e4']] as const) {
    const l: string[] = read(`../src/data/tafsir-${f}.json`);
    assert.equal(l.length, 6236); assert.equal(l.filter((x) => !x).length, empty);
    assert.equal(crypto.createHash('sha256').update(l.join('\n')).digest('hex'), sha);
  }
});
test('التاريخ الهجري', () => {
  assert.equal(hijri(new Date(2026, 11, 24)).text, '15 رجب 1448');
  assert.equal(hijri(new Date(2027, 1, 8)).text, '1 رمضان 1448');
  assert.equal(hijri(new Date(2026, 11, 24), -1).d, 14);
});
test('المحافظات', () => {
  assert.equal(governorate(30.03, 31.21, 'Giza Governorate'), 'الجيزة');
  assert.equal(governorate(31.2, 29.92), 'الإسكندرية');
  assert.equal(governorate(27.18, 31.18), 'أسيوط');
  assert.equal(governorate(30, 31, 'محافظة المنوفية'), 'المنوفية');
});
test('التوقيت الصيفي والشتوي في مصر 2026 و2027', () => {
  const o = { method: { name: '', fajr: 19.5, isha: 17.5 }, asrFactor: 1 as const };
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const noon = (y: number, m: number, d: number) => { const [a, b] = f.format(computeDay(y, m, d, 30.06, 31.27, o).Dhuhr).split(':').map(Number); return a * 60 + b; };
  for (const [y, m, d, dir] of [[2026, 4, 24, 1], [2026, 10, 30, -1], [2027, 4, 30, 1], [2027, 10, 29, -1]]) {
    const jump = noon(y, m, d) - noon(y, m, d - 1);
    assert.ok(Math.abs(jump - dir * 60) <= 1, `${y}-${m}-${d}: ${jump}`);
  }
  // اللحظة الفعلية نفسها لا تقفز: الفرق بين ظهر يومين متتاليين 24 ساعة دائمًا
  for (let i = 0; i < 730; i++) {
    const a = new Date(Date.UTC(2026, 0, 1 + i)), b = new Date(Date.UTC(2026, 0, 2 + i));
    const t = (x: Date) => computeDay(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate(), 30.06, 31.27, o);
    const A = t(a), B = t(b);
    for (const k of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const) assert.ok(Math.abs(B[k].getTime() - A[k].getTime() - 86400000) <= 3 * 60000);
    assert.ok(A.Fajr < A.Sunrise && A.Sunrise < A.Dhuhr && A.Dhuhr < A.Asr && A.Asr < A.Maghrib && A.Maghrib < A.Isha);
  }
});

const M = (n: number) => String(n);
const fin = (x: Partial<Fin>): Fin => ({ ...structuredClone(EMPTY), ...x });
test('قراءة المبالغ', () => {
  assert.equal(parseAmount('١٬٢٥٠٫٥'), 1250.5); assert.equal(parseAmount('1,250'), 1250); assert.ok(Number.isNaN(parseAmount('abc'))); assert.ok(Number.isNaN(parseAmount('')));
});
test('الدخل المتغيّر: متوسط آخر 3 شهور', () => {
  const f = fin({ sources: [{ id: 's', name: 'مرتب', expected: 9000, from: '2026-01-01' }] });
  assert.equal(estimate(f, f.sources[0], '2026-12'), 9000);
  [['2026-09', 8000], ['2026-10', 10000], ['2026-11', 6000], ['2026-08', 100]].forEach(([per, amt], i) => f.tx.push({ id: 't' + i, k: 'in', amt: amt as number, date: per + '-05', cat: 'x', link: { t: 'source', id: 's', per: per as string } }));
  assert.equal(estimate(f, f.sources[0], '2026-12'), 8000);
});
test('الالتزامات: شهري وسنوي ومتأخر وآخر الشهر', () => {
  const f = fin({ bills: [{ id: 'a', name: 'إيجار', amt: 3000, every: 'm', date: '2026-10-31' }, { id: 'b', name: 'تأمين', amt: 1200, every: 'y', date: '2025-12-10' }] });
  f.tx.push({ id: '1', k: 'out', amt: 3000, date: '2026-10-31', cat: 'x', link: { t: 'bill', id: 'a', per: '2026-10' } }, { id: '2', k: 'out', amt: 1200, date: '2025-12-10', cat: 'x', link: { t: 'bill', id: 'b', per: '2025-12' } });
  const d = dues(f, '2026-12', '2026-12-24');
  assert.deepEqual(d.map((x) => [x.id, x.per, x.date, x.late]), [['a', '2026-11', '2026-11-30', true], ['b', '2026-12', '2026-12-10', true], ['a', '2026-12', '2026-12-31', false]]);
});
test('الدين: القسط يتعدل حسب المدفوع والمدة', () => {
  const f = fin({ debts: [{ id: 'd', name: 'قرض', total: 12000, start: '2026-12-01', due: '2027-05-20' }], sources: [{ id: 's', name: 'م', expected: 3000, from: '2026-01-01' }] });
  assert.equal(debtInstallment(f, f.debts[0], '2026-12'), 2000);
  f.tx.push({ id: '1', k: 'out', amt: 7000, date: '2026-12-05', cat: 'x', link: { t: 'debt', id: 'd', per: '2026-12' } });
  assert.equal(dues(f, '2026-12', '2026-12-24')[0].paid, true);
  assert.equal(debtInstallment(f, f.debts[0], '2027-01'), 1000);
  assert.equal(debtPlan(f, f.debts[0], '2026-12-24').ok, true);
  f.sources[0].expected = 500;
  const p = debtPlan(f, f.debts[0], '2026-12-24'); assert.equal(p.ok, false); assert.equal(p.suggest, 10);
});
test('الجمعية: دفع شهري وقبض في الدور', () => {
  const f = fin({ circles: [{ id: 'c', name: 'جمعية', monthly: 1000, months: 10, start: '2026-11-01', turn: 2 }], opening: 5000 });
  assert.equal(dues(f, '2026-12', '2026-12-01').length, 2);
  const v = verdict(f, '2026-12-01', M); assert.equal(v.expectedIn, 10000); assert.equal(v.dueLeft, 2000);
  assert.equal(dues(f, '2027-10', '2027-10-01').filter((x) => x.per === '2027-09').length, 0); // انتهت في 2027-08
  assert.equal(circleGot(f, f.circles[0]), 0); assert.equal(addMonths('2026-12', 1), '2027-01');
});
test('الأهداف: شهري وسنوي وعمر', () => {
  const f = fin({ goals: [{ id: 'y', name: 'عربية', target: 12000, scope: 'y', per: '2027' }, { id: 'l', name: 'بيت', target: 60000, scope: 'l', due: '2027-12-31' }, { id: 'm', name: 'طوارئ', target: 500, scope: 'm', per: '2026-12' }] });
  assert.equal(goalNeed(f, f.goals[0], '2027-01'), 1000); assert.equal(goalNeed(f, f.goals[1], '2027-01'), 5000);
  assert.equal(goalNeed(f, f.goals[2], '2026-12'), 500); assert.equal(goalNeed(f, f.goals[2], '2027-01'), 0);
});
test('الحكم على الوضع', () => {
  assert.equal(verdict(fin({}), '2026-12-24', M).state, 'empty');
  const f = fin({ sources: [{ id: 's', name: 'م', expected: 10000, from: '2026-01-01' }], bills: [{ id: 'b', name: 'إيجار', amt: 3000, every: 'm', date: '2026-12-28' }] });
  let v = verdict(f, '2026-12-24', M); assert.equal(v.state, 'good'); assert.equal(v.leftover, 7000);
  f.goals.push({ id: 'g', name: 'هدف', target: 8000, scope: 'm', per: '2026-12' }); assert.equal(verdict(f, '2026-12-24', M).state, 'warn');
  f.goals = []; f.opening = 5000; f.tx.push({ id: '1', k: 'out', amt: 9000, date: '2026-12-10', cat: 'x' }); v = verdict(f, '2026-12-24', M); assert.equal(v.leftover, -2000); assert.equal(v.state, 'warn');
  f.opening = 0; assert.equal(verdict(f, '2026-12-24', M).state, 'danger');
  assert.deepEqual(totals(f, '2026'), { inc: 0, out: 9000, save: 0, net: -9000 });
});
test('الذهب والاستثمار: السعر والمكسب والبيع', () => {
  const g: Gold = { oz: 3110.34768, fx: { EGP: 50, SAR: 3.75 }, at: 1 };
  assert.equal(gramPrice(g, 'ج.م', 24), 5000); assert.equal(gramPrice(g, 'ج.م', 21), 4375); assert.equal(gramPrice(g, 'ر.س', 24), 375); assert.equal(gramPrice(g, '$', 24), 100);
  assert.equal(gramPrice(g, 'س', 24), null); assert.equal(gramPrice(null, 'ج.م', 21), null);
  const local = withLocalPrice(g, 'ج.م', 4462.5); assert.equal(gramPrice(local, 'ج.م', 21), 4462.5); assert.equal(gramPrice({ ...local, oz: g.oz * 2 }, 'ج.م', 21), 8925); assert.equal(gramPrice(withLocalPrice(local, 'ج.م', null), 'ج.م', 21), 4375);
  assert.equal(gramPrice(withLocalPrice(null, 'ج.م', 4200), 'ج.م', 24), 4800);
  const gold: Holding = { id: 'g', type: 'gold', name: 'ذهب', cost: 40000, date: '2026-01-01', grams: 10, karat: 21 }, home: Holding = { id: 'h', type: 'estate', name: 'أرض', cost: 100000, date: '2026-01-01', value: 130000 }, box: Holding = { id: 'c', type: 'cash', name: 'فلوس', cost: 5000, date: '2026-01-01' };
  const f = fin({ holdings: [gold, home, box], opening: 1000 });
  assert.deepEqual(portfolio(f, g), { cost: 145000, value: 178750, gain: 33750 }); assert.equal(wealth(f, g), 179750); assert.equal(holdingValue(gold, null, 'ج.م'), 40000);
  assert.deepEqual([sellPart(gold, 20000, 4)?.grams, sellPart(gold, 20000, 4)?.cost, sellPart(gold, 1, 10), sellPart(home, 1), sellPart(box, 2000)?.cost, sellPart(box, 5000)], [6, 24000, null, null, 3000, null]);
  // شراء من الرصيد ثم بيع: الرصيد يرجع بالمبلغ المقبوض
  f.tx.push({ id: '1', k: 'save', amt: 600, date: '2026-12-01', cat: 'x', link: { t: 'holding', id: 'c' } }); assert.equal(verdict(f, '2026-12-24', M).balance, 400);
  f.tx.push({ id: '2', k: 'save', amt: -900, date: '2026-12-02', cat: 'x', link: { t: 'holding', id: 'c' } }); assert.equal(verdict(f, '2026-12-24', M).balance, 1300);
});
test('الأذكار والأدعية: النص لم يتغير، وكل آية موجودة في المصحف', () => {
  const q = read('../src/data/quran.json'), d: { id: string; ch: { t: string; i: { b: (string | number[])[]; n: number }[] }[] }[] = read('../src/data/duas.json');
  const items = d.flatMap((c) => c.ch.flatMap((h) => h.i));
  assert.equal(d.length, 27); assert.equal(items.length, 407);
  for (const x of items) {
    assert.ok(x.b.length && x.n >= 1);
    for (const b of x.b) {
      if (typeof b === 'string') { assert.ok(b.trim() && !/[﴿﴾]/.test(b)); continue; }
      if (b.length === 3) assert.ok(b[1] < b[2] && b[2] <= q.a[b[0]].split(' ').length); else assert.ok(b.length === 2 && b[0] <= b[1] && b[1] < 6236);
    }
  }
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(new URL('../src/data/duas.json', import.meta.url))).digest('hex'), '8af685b86f72aff36b6f16006c6e15a34ca4981051e32ed01f47bee991c0db5f');
});
test('أندرويد: مفيش إذن محتاجينه ومتشال', () => {
  // النسخة 3.0.0 كانت بتقفل على أندرويد 14 بسبب مكتبة إذنها متشال
  const pkg = read('../package.json'); assert.ok(!('expo-screen-capture' in pkg.dependencies));
});
await import('./check-times.ts');
const cairo = (d: Date) => computeDay(d.getFullYear(), d.getMonth() + 1, d.getDate(), 30.06, 31.27, { method: { name: '', fajr: 19.5, isha: 17.5 }, asrFactor: 1 });
test('القبلة: القاهرة وإسطنبول ونيويورك وجاكرتا، ومكان الشمس', () => {
  for (const [lat, lng, q] of [[30.0444, 31.2357, 136.1], [41.0082, 28.9784, 151.6], [40.7128, -74.006, 58.5], [-6.2088, 106.8456, 295.1], [51.5074, -0.1278, 119.0]]) assert.ok(Math.abs(qibla(lat, lng) - q) < 0.3, `${lat}: ${qibla(lat, lng)}`);
  assert.ok(Math.abs(toMakkah(30.0444, 31.2357) - 1284) < 15);
  // وقت الظهر الشمس في الجنوب، والشروق على ارتفاع -0.833
  const t = cairo(new Date(2026, 11, 26)); let s = sunAt(t.Dhuhr.getTime(), 30.06, 31.27); assert.ok(Math.abs(s.az - 180) < 0.3 && Math.abs(s.alt - 36.6) < 0.3);
  s = sunAt(t.Sunrise.getTime(), 30.06, 31.27); assert.ok(Math.abs(s.alt + 0.833) < 0.2 && Math.abs(s.az - 117) < 1);
  // تعامد الشمس على الكعبة (28 مايو 09:18 جرينتش): اتجاه الشمس هو اتجاه القبلة في كل مكان
  const z = Date.UTC(2027, 4, 28, 9, 18); for (const [a, b] of [[30.0444, 31.2357], [41.0082, 28.9784], [51.5, -0.13]]) assert.ok(Math.abs(sunAt(z, a, b).az - qibla(a, b)) < 0.6);
});
test('الهجري ذهاب ورجوع، والحول', () => {
  for (let i = 0; i < 3000; i++) { const d = new Date(2026, 0, 1 + i, 12), h = hijri(d); assert.equal(fromHijri(h.y, h.m, h.d).toDateString(), d.toDateString()); }
  assert.equal(fromHijri(1448, 9, 1).toDateString(), new Date(2027, 1, 8).toDateString()); assert.equal(fromHijri(1448, 9, 1, -1).toDateString(), new Date(2027, 1, 9).toDateString());
  for (let i = 0; i < 1000; i++) { const d = new Date(2026, 0, 1 + i, 12), n = nextHijriYear(d), k = Math.round((n.getTime() - d.getTime()) / 86400000); assert.ok(k >= 353 && k <= 356, String(k)); assert.equal(hijri(n).m, hijri(d).m); }
});
test('صيام التطوع: لا صيام في رمضان والعيدين والتشريق', () => {
  let arafah = 0, ashura = 0, white = 0;
  for (let i = 0; i < 3650; i++) {
    const d = new Date(2026, 6, 1 + i, 12), h = hijri(d), f = fastsOn(d);
    if (h.m === 9 || (h.m === 10 && h.d === 1) || (h.m === 12 && h.d >= 10 && h.d <= 13)) assert.equal(f.length, 0);
    else { assert.equal(f.includes('mon'), d.getDay() === 1); assert.equal(f.includes('thu'), d.getDay() === 4); }
    if (f.includes('arafah')) { arafah++; assert.ok(h.m === 12 && h.d === 9); } if (f.includes('ashura')) ashura++; if (f.includes('white')) white++;
  }
  assert.ok(arafah >= 10 && ashura >= 10 && white > 300);
});
test('قيام الليل والثلث الأخير', () => {
  const n = night(new Date(2026, 11, 26, 17, 0), new Date(2026, 11, 27, 5, 0));
  assert.equal(n.half.getHours(), 23); assert.equal(n.third.getHours(), 1); assert.equal(n.third.getMinutes(), 0);
});
test('متابعة الصلوات والقضاء', () => {
  let s = markSalah(NO_SALAH, '2026-12-26', 'Fajr', 2); assert.equal(s.qada.Fajr, 1);
  s = markSalah(s, '2026-12-26', 'Fajr', 1); assert.equal(s.qada.Fajr, 0); s = markSalah(s, '2026-12-26', 'Fajr', null); assert.deepEqual(s.log, {});
  s = addQada(s, 'Asr', 30); s = addQada(s, 'Asr', -1); assert.equal(s.qada.Asr, 29); assert.equal(addQada(s, 'Asr', -99).qada.Asr, 0);
  for (const d of ['2026-12-24', '2026-12-25']) for (const k of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const) s = markSalah(s, d, k, 1);
  assert.equal(streak(s, '2026-12-26'), 2); assert.equal(streak(s, '2026-12-25'), 2); assert.equal(streak(s, '2026-12-28'), 0);
});
test('الورد: بيختم في ميعاده حتى لو فات أيام', () => {
  for (const days of [3, 7, 10, 15, 30, 60, 90, 604]) for (const skip of [0, 3, 5]) {
    let w = newWird(1, days, '2026-12-26', 'Isha'), read = 0;
    for (let i = 0; i < days; i++) {
      const d = new Date(2026, 11, 26 + i, 12), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      w = rollWird(w, k); if (w.next > 604) break; assert.equal(w.today.from, w.next); if (skip && i % skip === 1 && i < days - 1) continue;
      read += w.today.to - w.today.from + 1; w = doneWird(w);
    }
    assert.equal(w.next, 605, `${days}/${skip}`); assert.equal(read, 604);
  }
  assert.equal(doneWird(newWird(1, 30, '2026-12-26', 'Isha'), 30).next, 30);
  assert.equal(rollWird(newWird(600, 2, '2026-12-01', 'Isha'), '2026-12-26').today.to, 604);
});
test('رمضان: عدّاد الإمساك والإفطار', () => {
  const at = (...a: [number, number, number, number, number]) => ramadanNow(new Date(...a), cairo);
  assert.deepEqual([at(2026, 11, 26, 12, 0)].map((x) => x.t === 'wait' && x.days), [44]);
  assert.equal(at(2027, 1, 7, 12, 0).t, 'wait'); let x = at(2027, 1, 7, 22, 0); assert.ok(x.t === 'suhoor' && x.n === 1 && x.at.getDate() === 8);
  x = at(2027, 1, 8, 12, 0); assert.ok(x.t === 'iftar' && x.n === 1); x = at(2027, 1, 9, 2, 0); assert.ok(x.t === 'suhoor' && x.n === 2 && x.at.getDate() === 9);
  const last = new Date(fromHijri(1448, 10, 1).getTime() - 86400000); assert.equal(ramadanNow(new Date(last.getFullYear(), last.getMonth(), last.getDate(), 22), cairo).t, 'eid');
  assert.equal(ramadanNow(fromHijri(1448, 10, 2), cairo).t, 'wait');
});
test('التذكيرات: مفيش تكرار، وكلها في وقتها، وبتقف لما تتقفل', () => {
  const now = new Date(2026, 11, 26, 20, 0), c: Ctx = { now, days: 60, times: cairo, shift: 0, names: { Fajr: 'الفجر', Sunrise: '', Dhuhr: 'الظهر', Asr: 'العصر', Maghrib: 'المغرب', Isha: 'العشاء' }, r: { ...REMIND, qiyam: true }, wird: newWird(1, 30, '2026-12-26', 'Isha'), zakat: '2027-01-10' };
  const l = notes(c); assert.equal(new Set(l.map((x) => x.id)).size, l.length); assert.ok(l.every((x) => x.at > now.getTime()));
  assert.equal(l.filter((x) => x.go === 'm').length, 59); assert.equal(l.filter((x) => x.go === 'zakat').length, 2); assert.equal(l.filter((x) => x.title.startsWith('بكرة أول رمضان')).length, 1);
  for (const x of l.filter((y) => y.go === 'fast')) { const d = new Date(x.at); assert.ok(fastsOn(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12)).length); }
  const a = alarms(c); assert.equal(a.filter((x) => x.k === 'suhoor').length, 16); assert.equal(a.filter((x) => x.k === 'qiyam').length, 59);
  assert.ok(a.every((x) => { const d = new Date(x.at), f = cairo(d).Fajr; return x.at < f.getTime() && f.getTime() - x.at < 6 * 3600000; }));
  const off = Object.fromEntries(Object.entries(REMIND).map(([k, v]) => [k, typeof v === 'boolean' ? false : v])) as unknown as typeof REMIND;
  assert.equal(notes({ ...c, r: off, wird: null, zakat: null }).length, 0); assert.equal(alarms({ ...c, r: off }).length, 0);
});
test('الزكاة: النصاب والمقدار والاستبعاد', () => {
  const g: Gold = { oz: 3110.34768, fx: { EGP: 50 }, at: 1 }; // عيار 21 = 4375 ج.م
  const f = fin({ opening: 400000, holdings: [{ id: 'g', type: 'gold', name: 'ذهب', cost: 1, date: '2026-01-01', grams: 10, karat: 21 }, { id: 'e', type: 'estate', name: 'شقة', cost: 900000, date: '2026-01-01' }], debts: [{ id: 'd', name: 'دين', total: 43750, start: '2026-01-01', due: '2027-01-01' }] });
  let z = zakat(f, g, NO_ZAKAT); assert.equal(z.nisab, 371875); assert.equal(z.assets, 443750); assert.equal(z.net, 400000); assert.equal(z.due, 10000);
  z = zakat(f, g, { ...NO_ZAKAT, off: ['g'] }); assert.equal(z.net, 356250); assert.equal(z.reached, false); assert.equal(z.due, 0);
  z = zakat(f, g, { ...NO_ZAKAT, off: ['g'], minusDebts: false, on: ['e'] }); assert.equal(z.net, 1300000);
  assert.equal(zakat(f, g, { ...NO_ZAKAT, karat: 24 }).nisab, 425000); assert.equal(zakat(f, null, NO_ZAKAT).nisab, null); assert.equal(parseDay('2026-12-26').getDate(), 26);
});
test('الحفظ: أسماء الملفات والبصمات والمراجعة والمسح التلقائي', () => {
  const q = read('../src/data/quran.json'), st: number[] = q.s.map((x: [string, string, number, number]) => x[2]), d = read('../src/data/recite.json');
  assert.equal(fileOf(0, st), '001001.mp3'); assert.equal(fileOf(7, st), '002001.mp3'); assert.equal(fileOf(6235, st), '114006.mp3'); assert.equal(fileOf(7 + 254, st), '002255.mp3');
  assert.equal(new Set(Array.from({ length: 6236 }, (_, i) => fileOf(i, st))).size, 6236);
  const seen = new Set<string>();
  for (const r of RECITERS) { assert.equal(d[r.id].h.length, 6236 * 8); assert.equal(d[r.id].k.length, 6236); for (let i = 0; i < 6236; i++) seen.add(r.id + d[r.id].h.slice(i * 8, i * 8 + 8)); assert.ok(urlsOf(r.id, '001001.mp3').every((u) => u.startsWith('https://') && u.endsWith('/001001.mp3'))); }
  assert.ok(urlsOf('husary', '010050.mp3')[0].includes('Husary_128kbps') && urlsOf('husary', '010051.mp3')[0].includes('Husary_64kbps') && urlsOf('minshawi', '010050.mp3')[0].includes('Minshawy'));
  // البصمات دي للملفات اللي اتسمعت واتطابقت بنص الآيات، فأي تغيير هنا لازم فحص جديد
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(new URL('../src/data/recite.json', import.meta.url))).digest('hex'), '89a860bd540b929faf62718f41a2710dd130c6178e884a888c6fcdbfd01055c3');
  assert.ok(seen.size > 18700); // مفيش آيتين بنفس الملف
  let p = newPart(0, 6, '2026-12-26', 'x'); const due: string[] = [];
  for (let i = 0; i < 7; i++) { p = grade(p, true, p.due); due.push(p.due); }
  assert.deepEqual(due, ['2026-12-27', '2026-12-30', '2027-01-06', '2027-01-20', '2027-02-19', '2027-04-20', '2027-06-19']);
  p = grade(p, false, '2027-06-19'); assert.equal(p.due, '2027-06-20'); assert.equal(p.stage, 0);
  p = toggleWeak(p, 3, 2); p = toggleWeak(p, 3, 0); assert.deepEqual(p.weak, { 3: [0, 2] }); p = toggleWeak(toggleWeak(p, 3, 0), 3, 2); assert.deepEqual(p.weak, {});
  const rec: Rec = { id: 'r', part: 'x', day: '2026-12-20', file: 'r.m4a', kb: 1, ms: 9000, marks: [0, 4000], from: 0 };
  assert.deepEqual([slice(rec, 0), slice(rec, 1)], [[0, 4], [4, 9]]);
  const h = { ...NO_HIFZ, recs: [rec], used: { 'husary/001': '2026-11-20', 'husary/002': '2026-12-20' } };
  assert.equal(oldRecs(h, '2026-12-26').length, 0); assert.equal(oldRecs(h, '2026-12-27').length, 1); assert.equal(oldRecs({ ...h, keepRec: 0 }, '2030-01-01').length, 0);
  assert.deepEqual(oldAudio(h, '2026-12-27'), ['husary/001']);
});
test('التسميع المباشر: الكلمة تظهر لما تتقال، والمنسي أحمر، والشك مش بيتعرض صح', () => {
  const q = read('../src/data/quran.json'), ev = read('./live-events.json') as Record<string, string[]>, first = (s: number) => q.s[s - 1][2] as number;
  let words = 0; for (let i = 0; i < 6236; i++) { const z = wordSizes(q.a[i], i); assert.ok(z.every((n) => n >= 0) && z.some((n) => n)); words += z.reduce((a, b) => a + b, 0); }
  assert.equal(wordSizes(q.a[1808], 1808)[0], 2);
  const go = (k: string, s: number, n: number, until = Infinity) => { const z = Array.from({ length: n }, (_, i) => wordSizes(q.a[first(s) + i], first(s) + i)); let l = newLive(s, 1, z.map((x) => x.reduce((a, b) => a + b, 0))); for (const e of ev[k].slice(0, until)) l = step(l, e); const m = marksOf(l); return { l, m, t: z.map((x, i) => toText(x, m, l.ayahs[i].first)) }; };
  const all = (m: Mark[], x: Mark) => m.length > 0 && m.every((y) => y === x);
  assert.ok(all(go('clean', 67, 5, 0).m, 'hide')); assert.ok(all(go('clean', 67, 5).m, 'ok'));
  // الكلمات بتظهر بالترتيب، ومفيش كلمة بتستخبى بعد ما ظهرت
  let seen = 0; for (let k = 1; k <= ev.clean.length; k += 3) { const { m } = go('clean', 67, 5, k), n = m.filter((x) => x !== 'hide').length; assert.ok(n >= seen && all([...m.slice(0, n), 'ok'], 'ok')); seen = n; }
  const c = go('clean', 67, 5).l.marks; assert.equal(c.length, 5); assert.ok(c.every((x, i) => !i || x > c[i - 1]));
  const s3 = go('skip3', 67, 5).t; assert.ok(all(s3[0], 'ok') && all(s3[1], 'ok') && all(s3[2], 'bad') && all(s3[3], 'ok') && all(s3[4], 'ok'));
  const e = go('early', 67, 5).t; assert.ok(all(e[1], 'ok') && all(e[2], 'hide'));
  assert.ok(go('wrong', 112, 4).t[1].every((x) => x !== 'ok')); assert.equal(step(newLive(1, 1, [4]), 'x').max, 0);
  assert.equal(words, 77433);
});
const book = (): Book => { const q = read('../src/data/quran.json'); return { s: q.s, j: q.j, cats: read('../src/data/duas.json') }; };
test('الأوامر الصوتية: السور والآيات', () => {
  const b = book(), at = (s: string) => { const c = parse(s, b); assert.equal(c?.k, 'quran', s); if (c?.k !== 'quran') return ''; const n = b.s.findIndex((x) => x[2] <= c.from && c.from < x[2] + x[3]); return `${n + 1}:${c.from - b.s[n][2] + 1}+${c.to - c.from + 1}`; };
  // كل سورة باسمها: لازم تفتح هي بالظبط
  b.s.forEach((x, i) => assert.equal(at(`شغل سورة ${x[0]}`), `${i + 1}:1+${x[3]}`, x[0]));
  b.s.forEach((x, i) => assert.equal(at(`سورة ${plain(x[0])}`), `${i + 1}:1+${x[3]}`, x[0]));
  assert.deepEqual(['ياسين', 'سورة الكهف من آية 10', 'سورة البقرة من الآية مية وخمسة وعشرين', 'آية الكرسي', 'جزء عم', 'الجزء الثلاثين', 'تبارك', 'سورة قاف', 'صورة الرحمان', 'سورة المؤمنين', 'المعوذتين', 'خواتيم سورة البقرة', 'سورة الفاتحة'].map(at),
    ['36:1+83', '18:10+101', '2:125+162', '2:255+1', '78:1+564', '78:1+564', '67:1+30', '50:1+45', '55:1+78', '23:1+118', '113:1+11', '2:285+2', '1:1+7']);
});
test('الأوامر الصوتية: الأذكار والمواقيت والتحكم', () => {
  const b = book(), k = (s: string) => { const c = parse(s, b); return c === null ? null : c.k === 'dhikr' ? c.list : c.k === 'dua' ? `${c.cat}/${c.ch}` : c.k === 'when' || c.k === 'prayed' ? `${c.k} ${c.p}` : c.k === 'count' ? `count ${c.n}` : c.k === 'gap' ? `gap ${c.sec}` : c.k === 'repeat' ? `repeat ${c.on}` : c.k === 'reciter' ? c.id : c.k; };
  const want: Record<string, string | null> = {
    'أذكار الصباح': 'm', 'شغلي أذكار المساء': 'e', 'أذكار بعد الصلاة': 'p', 'الرقية الشرعية': 'r', 'الأذكار': 'now', 'أذكار النوم': 'sleep/0', 'دعاء السفر': 'travel/0', 'دعاء لأمي': 'family/0', 'دعاء الهم والحزن': 'relief/0', 'سيد الاستغفار': 'repent/0',
    'العصر الساعة كام': 'when Asr', 'فاضل قد إيه على المغرب': 'when Maghrib', 'الصلاة الجاية إمتى': 'nextPrayer', 'مواقيت الصلاة': 'times', 'صليت الظهر': 'prayed Dhuhr', 'صليت': 'prayed null', 'الساعة كام': 'time', 'النهارده إيه': 'date', 'القبلة فين': 'qibla',
    'كمّلي القرآن': 'resume', 'كمّل': 'resume', 'وقف': 'stop', 'كفاية': 'stop', 'كرر': 'again', 'اللي بعدها': 'next', 'اللي قبلها': 'prev', 'أقول وراه': 'repeat true', 'من غير ترديد': 'repeat false', 'المنشاوي': 'minshawi', 'مشاري': 'mishary', 'الحصري': 'husary', 'سبحة': 'count 33', 'سبحان الله 100 مرة': 'count 100', 'مساعدة': 'help',
    'اقف خمس ثواني': 'gap 5', 'خلي الوقفة ثانية': 'gap 1', 'الوقفة ثانيتين': 'gap 2', 'اقف 3 ثواني': 'gap 3', 'ثانية واحدة': 'gap 1', 'من غير سكوت': 'gap 0', 'وقفة أطول': 'gap more', 'قصر الوقفة': 'gap less', 'اقف قد الآية': 'gap auto', 'الآية الثانية': null,
    'بحبك': null, 'إيه الأخبار': null, 'عايزة أتصل بابني': null, '': null,
  };
  for (const [s, w] of Object.entries(want)) assert.equal(k(s), w, s);
  assert.equal(understand(['كلام مش مفهوم', 'سورة يس'], b)?.k, 'quran');
});
test('الكلام: الوقت، والأذكار بتتقطع من غير ما كلمة تضيع', () => {
  assert.equal(clockWords(new Date(2026, 0, 1, 15, 40)), 'أربعة إلا تلت العصر'); assert.equal(clockWords(new Date(2026, 0, 1, 23, 45)), 'اتناشر إلا ربع بالليل'); assert.equal(clockWords(new Date(2026, 0, 1, 5, 7)), 'خمسة و7 دقايق الصبح');
  assert.equal(spanWords(75 * 60000), 'ساعة وربع'); assert.equal(spanWords(2 * 60000), 'دقيقتين');
  const a = read('../src/data/adhkar.json'), d = read('../src/data/duas.json'), all: string[] = [...['morning', 'evening', 'ruqyahSunnah'].flatMap((x) => a[x].map((y: { text: string }) => y.text)), ...d.flatMap((c: { ch: { i: { b: unknown[] }[] }[] }) => c.ch.flatMap((h) => h.i.flatMap((x) => x.b.filter((y) => typeof y === 'string'))))];
  for (const x of all) for (const short of [true, false]) assert.equal(plain(phrases(x, short).join(' ')), plain(speakable(x)));
  assert.deepEqual([gapFor('auto', 500), gapFor('auto', 10000), gapFor('auto', 90000), gapFor(2, 30000), gapFor(2, 30000, 600), gapFor(0, 9000, 500)], [2200, 12900, 45000, 2000, 1400, 0]);
});
test('القرآن اللي جوه الأذكار بيتسمع بصوت القارئ، ومحدد صح', () => {
  const q = read('../src/data/quran.json'), a = read('../src/data/adhkar.json'), lists = { m: a.morning, e: a.evening, r: [...a.ruqyahQuran, ...a.ruqyahSunnah] };
  const soft = (s: string) => plain(speakable(s)).replace(/[ايو ]/g, '');
  for (const k of ['m', 'e', 'r'] as const) for (const [n, [s, x, y]] of Object.entries(VERSES[k])) {
    const from = q.s[s - 1][2] + x - 1, text = q.e.slice(from, from + y - x + 1).join(' ');
    assert.equal(soft(lists[k][Number(n)].text), soft(text), `${k} ${n}`);
  }
  // ومفيش آية تانية مكتوبة نص عادي وفاتتنا
  assert.equal(lists.r.slice(0, a.ruqyahQuran.length).every((_: unknown, i: number) => VERSES.r[i]), true);
});
test('أماكن وقف القارئ: مرتبة وجوه الآية، ومن غير قطع قصيرة', () => {
  const p = read('../src/data/pauses.json');
  for (const r of RECITERS) { const l = Object.entries(p[r.id]) as [string, number[]][]; assert.ok(l.length > 1900, r.id); for (const [i, x] of l) { assert.ok(Number(i) < 6236); x.forEach((v, n) => assert.ok(v - (x[n - 1] ?? 0) >= 25, `${r.id} ${i}`)); } }
  const e = read('../src/data/edges.json');
  for (const r of RECITERS) { assert.equal(e[r.id].e.length, 6236); assert.equal(e[r.id].h.length, 6236); for (const [i, x] of Object.entries(p[r.id]) as [string, number[]][]) assert.ok(!e[r.id].e[+i] || e[r.id].e[+i] > x[x.length - 1] + 15, `${r.id} ${i}`); }
  assert.deepEqual(cut(7, [50, 120]), [{ i: 7, a: undefined, b: 5 }, { i: 7, a: 5, b: 12 }, { i: 7, a: 12, b: undefined }]); assert.deepEqual(cut(7, undefined), [{ i: 7 }]);
});
test('محرك التسميع المعدّل: موجود وعليه العلامة اللي كوتلن بيدوّر عليها', () => {
  const s = fs.readFileSync(new URL('../modules/live-recite/android/src/main/assets/tilawa/tilawa-embedded.js', import.meta.url), 'utf8');
  assert.ok(s.startsWith('/* rafiq-live-1'));
  for (const x of ['__rqBehind = mark === -9998', 'unchecked.push([ev, te])', 'emitted.push(...checkRest())']) assert.equal(s.split(x).length, 2, x);
});
test('الأوامر الصوتية: قفل وضع الصوت، والتشغيل في الخلفية', () => {
  const b = book(), k = (s: string) => { const c = parse(s, b); return c === null ? null : c.k === 'quran' ? `${b.s.findIndex((x) => x[2] <= c.from && c.from < x[2] + x[3]) + 1}${c.bg ? ' bg' : ''}` : c.k; };
  const want: Record<string, string | null> = {
    'اقفل وضع الصوت': 'exit', 'اقفلي وضع الصوت': 'exit', 'اخرج من وضع الصوت': 'exit', 'وقف الأوامر الصوتية': 'exit', 'اقفل النظام الصوتي': 'exit', 'اقفل نظام التشغيل الصوتي': 'exit', 'الغي الوضع الصوتي': 'exit', 'ارجع للوضع العادي': 'exit', 'ارجعي للشكل العادي': 'exit',
    'اقفل التطبيق': 'quit', 'اخرج من البرنامج': 'quit', 'اقفل': 'stop', 'اقفل الصوت': 'stop', 'وقف': 'stop', 'وقف القرآن': 'stop', 'وقف الترديد': 'repeat',
    'شغل سورة البقرة في الخلفية': '2 bg', 'سورة الكهف والشاشة مقفولة': '18 bg', 'شغلي سورة يس وخليها شغالة': '36 bg', 'شغل في الخلفية': 'bg', 'سيبه شغال': 'bg', 'خليه يفضل شغال في الخلفية': 'bg', 'القرآن في الخلفية': 'bg', 'شغل القرآن زي الموسيقى': 'bg',
    'سورة البقرة': '2', 'كمل القرآن': 'resume', 'سورة الليل': '92',
  };
  for (const [s, w] of Object.entries(want)) assert.equal(k(s), w, s);
  assert.deepEqual([['أيوه'], ['لأ'], ['لا مش عايزة'], ['ايوه اقفلي'], ['سورة يس'], ['نعم']].map(yesNo), [true, false, false, true, null, true]);
});
