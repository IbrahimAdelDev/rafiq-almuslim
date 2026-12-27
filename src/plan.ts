/** منطق العبادات اليومية: دوال صافية بدون واجهة ولا تخزين. */
import { FAST, fastsOn, fromHijri, hijri, type Fast } from './hijri.ts';
import type { DayTimes, PrayerKey } from './solar.ts';

const MIN = 60000;
const p2 = (n: number) => String(n).padStart(2, '0');
const key = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
export const parseDay = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)), 12);
export const daysTo = (a: string, b: string) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86400000);
export const FIVE: PrayerKey[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

/* ---------- قيام الليل ---------- */
/** الليل من المغرب للفجر: نصفه، وبداية ثلثه الأخير */
export function night(maghrib: Date, fajr: Date) {
  const a = maghrib.getTime(), b = fajr.getTime();
  return { half: new Date(a + (b - a) / 2), third: new Date(b - (b - a) / 3), fajr };
}

/* ---------- متابعة الصلوات والقضاء ---------- */
/** 1 = صليت، 2 = فاتتني */
export type Mark = 1 | 2;
export type QadaKey = PrayerKey | 'Sawm';
export interface Salah { log: Record<string, Partial<Record<PrayerKey, Mark>>>; qada: Partial<Record<QadaKey, number>> }
export const NO_SALAH: Salah = { log: {}, qada: {} };
/** تسجيل صلاة. «فاتتني» بتزوّد القضاء، والرجوع عنها بيشيلها. */
export function markSalah(s: Salah, day: string, k: PrayerKey, m: Mark | null): Salah {
  const old = s.log[day]?.[k] ?? null, d = { ...s.log[day] };
  if (old === m) return s;
  if (m) d[k] = m; else delete d[k];
  const delta = (m === 2 ? 1 : 0) - (old === 2 ? 1 : 0), log = { ...s.log, [day]: d };
  if (!Object.keys(d).length) delete log[day];
  const days = Object.keys(log).sort();
  for (const x of days.slice(0, Math.max(0, days.length - 400))) delete log[x];
  return { log, qada: delta ? addQada(s, k, delta).qada : s.qada };
}
export const addQada = (s: Salah, k: QadaKey, n: number): Salah => ({ ...s, qada: { ...s.qada, [k]: Math.max(0, Math.min(99999, (s.qada[k] ?? 0) + n)) } });
/** أيام متتالية كاملة لحد النهارده (والنهارده بيتحسب لو كمل) */
export function streak(s: Salah, today: string): number {
  const full = (d: string) => FIVE.every((k) => s.log[d]?.[k] === 1);
  let d = parseDay(today), n = 0;
  if (!full(today)) d = plus(d, -1);
  while (full(key(d))) { n++; d = plus(d, -1); }
  return n;
}

/* ---------- الورد ---------- */
/** next = أول صفحة لسه ماتقرتش، end = آخر يوم في الختمة */
export interface Wird { next: number; end: string; after: PrayerKey; remind: boolean; today: { day: string; from: number; to: number; done: boolean } }
const LAST = 604;
const share = (next: number, end: string, day: string) => { const left = Math.max(1, daysTo(day, end) + 1); return Math.min(LAST, next + Math.ceil((LAST - next + 1) / left) - 1); };
export const newWird = (from: number, days: number, day: string, after: PrayerKey): Wird => {
  const end = key(plus(parseDay(day), days - 1));
  return { next: from, end, after, remind: true, today: { day, from, to: share(from, end, day), done: false } };
};
/** يوم جديد: الباقي بيتقسم على الأيام الباقية، فاللي فات بيتوزّع لوحده */
export function rollWird(w: Wird, day: string): Wird {
  if (w.today.day === day || w.next > LAST) return w;
  return { ...w, today: { day, from: w.next, to: share(w.next, w.end, day), done: false } };
}
/** at = الصفحة اللي وصلها لو عدّى نهاية الورد */
export const doneWird = (w: Wird, at = 0): Wird => ({ ...w, next: Math.max(w.today.to + 1, Math.min(at, LAST)), today: { ...w.today, done: true } });

/* ---------- رمضان ---------- */
export type RamadanNow = { t: 'iftar' | 'suhoor'; at: Date; n: number } | { t: 'wait'; days: number; first: Date } | { t: 'eid' };
/** times(d) = مواقيت اليوم */
export function ramadanNow(now: Date, times: (d: Date) => DayTimes, shift = 0): RamadanNow {
  const a = times(now), h = hijri(now, shift);
  if (h.m === 9 && now >= a.Fajr && now < a.Maghrib) return { t: 'iftar', at: a.Maghrib, n: h.d };
  const d = now < a.Fajr ? now : plus(now, 1), f = hijri(d, shift);
  if (f.m === 9 && (now < a.Fajr || now >= a.Maghrib)) return { t: 'suhoor', at: times(d).Fajr, n: f.d };
  if (h.m === 9 || (h.m === 10 && h.d === 1)) return { t: 'eid' };
  const first = fromHijri(h.m < 9 ? h.y : h.y + 1, 9, 1, shift);
  return { t: 'wait', days: daysTo(key(now), key(first)), first };
}

/* ---------- التذكيرات ---------- */
export interface Remind {
  morning: boolean; morningAfter: number; evening: boolean; eveningAfter: number; after: boolean; afterMin: number;
  week: boolean; white: boolean; big: boolean;
  /** منبه القيام: 0 = بداية الثلث الأخير، وغيرها دقائق قبل الفجر */
  hifz: boolean; qiyam: boolean; qiyamAt: number; suhoor: boolean; suhoorMin: number; ramadan: boolean;
}
export const REMIND: Remind = { morning: true, morningAfter: 30, evening: true, eveningAfter: 30, after: true, afterMin: 15, week: true, white: true, big: true, hifz: true, qiyam: false, qiyamAt: 0, suhoor: true, suhoorMin: 45, ramadan: true };
export type Go = 'm' | 'e' | 'p' | 'fast' | 'wird' | 'hifz' | 'ramadan' | 'zakat';
export interface Note { id: string; at: number; title: string; body: string; go: Go }
export interface Alarm { at: number; k: 'qiyam' | 'suhoor' }
export interface Ctx { now: Date; days: number; times: (d: Date) => DayTimes; shift: number; names: Record<PrayerKey, string>; r: Remind; wird?: Wird | null; zakat?: string | null; /** مواعيد مراجعة الحفظ */ hifz?: string[] }

const wanted = (f: Fast, r: Remind) => (f === 'mon' || f === 'thu' ? r.week : f === 'white' ? r.white : r.big);
export function notes(c: Ctx): Note[] {
  const { r, shift } = c, out: Note[] = [];
  const add = (go: Go, at: number, title: string, body: string, tag = '') => { if (at > c.now.getTime() + 2000) out.push({ id: `${go}${tag}-${at}`, at, title, body, go }); };
  for (let n = 0; n < c.days; n++) {
    const d = plus(c.now, n), t = c.times(d), next = plus(d, 1), h = hijri(d, shift), hn = hijri(next, shift);
    if (r.morning) add('m', t.Fajr.getTime() + r.morningAfter * MIN, 'أذكار الصباح', 'ابدأ يومك بذكر الله.');
    if (r.evening) add('e', t.Asr.getTime() + r.eveningAfter * MIN, 'أذكار المساء', 'حصّن نفسك قبل ما اليوم يخلص.');
    if (r.after) for (const k of FIVE) add('p', t[k].getTime() + r.afterMin * MIN, `أذكار بعد صلاة ${c.names[k]}`, 'لو صليت، ماتنساش أذكار ما بعد الصلاة.', k);
    const f = fastsOn(next, shift).filter((x) => wanted(x, r)), eve = t.Maghrib.getTime() + 60 * MIN;
    if (f.length) add('fast', eve, `بكرة ${FAST[f[0]]}`, `${f[0] === 'arafah' ? 'صيامه سنة لغير الحاج. ' : ''}${f.length > 1 ? `ومعاه ${f.slice(1).map((x) => FAST[x]).join(' و')}. ` : ''}الفجر ${p2(c.times(next).Fajr.getHours())}:${p2(c.times(next).Fajr.getMinutes())}.`);
    if (r.ramadan && hn.m === 9 && hn.d === 1) add('ramadan', eve, 'بكرة أول رمضان حسب التقويم', 'تابع إعلان رؤية الهلال في بلدك. كل عام وأنتم بخير.');
    if (r.ramadan && h.m === 8 && h.d === 15) add('ramadan', eve, 'باقي حوالي أسبوعين على رمضان', 'لو عليك أيام قضاء، الحق صومها.', 'q');
    const w = c.wird;
    if (w?.remind && w.next <= LAST && !(n === 0 && w.today.done)) {
      const to = n === 0 ? w.today.to : 0;
      add('wird', t[w.after].getTime() + 45 * MIN, 'ورد القرآن', to ? (w.today.from === to ? `وردك النهارده صفحة ${to}.` : `وردك النهارده من صفحة ${w.today.from} إلى ${to}.`) : 'وقت وردك اليومي.');
    }
    if (r.hifz && c.hifz?.length) {
      const k = key(d), due = c.hifz.filter((x) => x <= k).length;
      if (due) add('hifz', t.Maghrib.getTime() + 30 * MIN, 'مراجعة الحفظ', due === 1 ? 'عندك مقطع ميعاد مراجعته النهارده.' : due === 2 ? 'عندك مقطعين ميعاد مراجعتهم النهارده.' : `عندك ${due} ${due < 11 ? 'مقاطع' : 'مقطع'} للمراجعة النهارده.`);
    }
    if (c.zakat) {
      const left = daysTo(key(d), c.zakat), at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 11).getTime();
      if (left === 0) add('zakat', at, 'الحول تم على مالك', 'افتح حاسبة الزكاة وراجع المبلغ.');
      if (left === 7) add('zakat', at, 'باقي أسبوع على ميعاد زكاتك', 'جهّز حساباتك من دلوقتي.');
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
/** منبهات بصوت: قيام الليل والسحور */
export function alarms(c: Ctx): Alarm[] {
  const out: Alarm[] = [];
  for (let n = 0; n < c.days; n++) {
    const d = plus(c.now, n), f = c.times(d).Fajr, ram = hijri(d, c.shift).m === 9;
    if (c.r.qiyam) out.push({ k: 'qiyam', at: c.r.qiyamAt ? f.getTime() - c.r.qiyamAt * MIN : Math.ceil(night(c.times(plus(d, -1)).Maghrib, f).third.getTime() / MIN) * MIN });
    if (c.r.suhoor && ram) out.push({ k: 'suhoor', at: f.getTime() - c.r.suhoorMin * MIN });
  }
  return out.filter((x) => x.at > c.now.getTime() + 1000).sort((a, b) => a.at - b.at);
}
