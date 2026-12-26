/** اختبارات المشروع: npm test */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { EMPTY, gramPrice, holdingValue, portfolio, sellPart, wealth, withLocalPrice, addMonths, circleGot, debtInstallment, debtPlan, dues, estimate, goalNeed, parseAmount, totals, verdict, type Fin, type Gold, type Holding } from '../src/finance.ts';
import { governorate } from '../src/governorates.ts';
import { hijri } from '../src/hijri.ts';
import { computeDay } from '../src/solar.ts';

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
  assert.equal(d.length, 19); assert.equal(items.length, 304);
  for (const x of items) {
    assert.ok(x.b.length && x.n >= 1);
    for (const b of x.b) {
      if (typeof b === 'string') { assert.ok(b.trim() && !/[﴿﴾]/.test(b)); continue; }
      if (b.length === 3) assert.ok(b[1] < b[2] && b[2] <= q.a[b[0]].split(' ').length); else assert.ok(b.length === 2 && b[0] <= b[1] && b[1] < 6236);
    }
  }
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(new URL('../src/data/duas.json', import.meta.url))).digest('hex'), '25bc1f899410e7ea9fefcd0b714fca23421df10b7fa714818eded0a7189d20e9');
});
test('أندرويد: مفيش إذن محتاجينه ومتشال', () => {
  // النسخة 3.0.0 كانت بتقفل على أندرويد 14 بسبب مكتبة إذنها متشال
  const pkg = read('../package.json'); assert.ok(!('expo-screen-capture' in pkg.dependencies));
});
await import('./check-times.ts');
