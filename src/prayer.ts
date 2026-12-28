import { getCalendars } from 'expo-localization';
import geo from './data/geo.json';
import { computeDay, type DayTimes, type MethodDef, type PrayerKey } from './solar';
import * as store from './store';

export const NAMES: Record<PrayerKey, string> = { Fajr: 'الفجر', Sunrise: 'الشروق', Dhuhr: 'الظهر', Asr: 'العصر', Maghrib: 'المغرب', Isha: 'العشاء' };
export const ORDER: PrayerKey[] = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
export const SALAH: PrayerKey[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

/** adj = تعديلات بالدقائق تعتمدها الجهة نفسها */
export interface Method extends MethodDef { adj?: Partial<Record<PrayerKey, number>> }
export const METHODS = {
  egypt: { name: 'الهيئة المصرية العامة للمساحة', fajr: 19.5, isha: 17.5 },
  makkah: { name: 'أم القرى (السعودية)', fajr: 18.5, isha: 0, ishaMinutes: 90 },
  kuwait: { name: 'الكويت', fajr: 18, isha: 17.5 },
  qatar: { name: 'قطر', fajr: 18, isha: 0, ishaMinutes: 90 },
  dubai: { name: 'الإمارات', fajr: 18.2, isha: 18.2, adj: { Sunrise: -3, Dhuhr: 3, Asr: 2, Maghrib: 3 } },
  jordan: { name: 'الأردن', fajr: 18, isha: 18, adj: { Maghrib: 5 } },
  morocco: { name: 'المغرب', fajr: 19, isha: 17 },
  algeria: { name: 'الجزائر', fajr: 18, isha: 17 },
  tunisia: { name: 'تونس', fajr: 18, isha: 18 },
  turkey: { name: 'تركيا (ديانت)', fajr: 18, isha: 17, adj: { Sunrise: -7, Dhuhr: 5, Asr: 4, Maghrib: 7 } },
  karachi: { name: 'جامعة كراتشي (باكستان والهند)', fajr: 18, isha: 18 },
  asean: { name: 'ماليزيا وإندونيسيا وسنغافورة', fajr: 20, isha: 18 },
  isna: { name: 'أمريكا الشمالية (ISNA)', fajr: 15, isha: 15 },
  france: { name: 'فرنسا (12°)', fajr: 12, isha: 12 },
  russia: { name: 'روسيا', fajr: 16, isha: 15 },
  mwl: { name: 'رابطة العالم الإسلامي', fajr: 18, isha: 17 },
} satisfies Record<string, Method>;
export type MethodId = keyof typeof METHODS;
const BY_COUNTRY: Record<string, MethodId> = {
  EG: 'egypt', SA: 'makkah', YE: 'makkah', BH: 'makkah', KW: 'kuwait', QA: 'qatar', AE: 'dubai', JO: 'jordan', MA: 'morocco', DZ: 'algeria', TN: 'tunisia',
  TR: 'turkey', PK: 'karachi', IN: 'karachi', BD: 'karachi', AF: 'karachi', MY: 'asean', ID: 'asean', SG: 'asean', BN: 'asean', US: 'isna', CA: 'isna', FR: 'france', RU: 'russia',
};
const HANAFI = ['PK', 'IN', 'BD', 'AF'];

export interface Settings {
  /** auto = حسب دولة الجهاز */
  method: MethodId | 'auto';
  /** 0 = تلقائي حسب الدولة، 1 = الجمهور، 2 = الحنفي */
  asr: 0 | 1 | 2;
  offsets: Partial<Record<PrayerKey, number>>;
  alarms: Partial<Record<PrayerKey, boolean>>;
  /** نظام 24 ساعة بدل 12 */
  h24: boolean;
  /** تعديل التاريخ الهجري بالأيام */
  hijri: number;
  /** صوت وقت الصلاة: أذان كامل أو نغمة منبه */
  sound: 'adhan' | 'bell';
  /** المؤذن المختار (انظر voices.ts) أو custom = ملف من الهاتف */
  voice: string;
  /** ملفات اختارها المستخدم (أندرويد) */
  own?: { uri: string; name: string } | null;
  ownFajr?: { uri: string; name: string } | null;
  /** التطبيق يضبط مستوى صوت الأذان بنفسه ثم يرجّع مستوى الهاتف */
  loud: boolean;
  /** مستوى الأذان العام (10 إلى 100)، ومستوى خاص لأي صلاة */
  volume: number;
  volumes: Partial<Record<PrayerKey, number>>;
}
/** auto = من GPS، وغير كده تقريبي من المنطقة الزمنية */
export interface Place { lat: number; lng: number; name: string; auto: boolean; tz: string; cc: string }

const DEFAULTS: Settings = { method: 'auto', asr: 0, offsets: {}, alarms: {}, h24: false, hijri: 0, sound: 'adhan', voice: 'qatami', loud: true, volume: 100, volumes: {} };
export const volumeOf = (s: Settings, k: PrayerKey) => s.volumes[k] ?? s.volume;
const ZONES = geo.zones as unknown as Record<string, [number, number, string]>;
const COUNTRIES = geo.countries as Record<string, string>;

/** المنطقة الزمنية الحالية للجهاز */
export function deviceTz(): string {
  try { const z = getCalendars()[0]?.timeZone; if (z) return z; } catch { /* نستخدم Intl */ }
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';
}
/** مكان تقريبي من المنطقة الزمنية، لحد ما الموقع الدقيق يتحدد */
export function placeFromTz(tz: string): Place {
  // القاهرة: نقطة معايرة على جدول دار الإفتاء المصرية
  if (tz === 'Africa/Cairo' || tz === 'Egypt' || !ZONES[tz]) return { lat: 30.06, lng: 31.27, name: 'القاهرة', auto: false, tz, cc: 'EG' };
  const [lat, lng, cc] = ZONES[tz];
  return { lat, lng, name: COUNTRIES[cc], auto: false, tz, cc };
}
export const countryOfTz = (tz: string) => ZONES[tz]?.[2] ?? 'EG';

/** base = رقم الأذان الأساسي وقت الحفظ. الأساسي اتغيّر في 4.5: اللي حافظ إعدادات أقدم بينتقل له مرة واحدة، إلا لو مختار ملف من موبايله */
const BASE = 2;
export function getSettings(): Settings {
  const { base, ...s } = store.get<Partial<Settings> & { base?: number }>('settings', {});
  return { ...DEFAULTS, ...s, ...(base !== BASE && s.voice !== 'custom' ? { voice: DEFAULTS.voice } : {}) };
}
export const saveSettings = (s: Settings) => store.set('settings', { ...s, base: BASE });
/** آخر موقع محفوظ؛ ولو الجهاز انتقل لمنطقة زمنية تانية نستخدم المنطقة الجديدة لحد ما GPS يتحدّث */
export function getPlace(): Place {
  const tz = deviceTz(), p = store.get<Place | null>('place', null);
  return p && p.tz === tz ? p : placeFromTz(tz);
}
export const alarmOn = (s: Settings, k: PrayerKey) => s.alarms[k] ?? true;
export const methodId = (s: Settings, p: Place): MethodId => (s.method === 'auto' ? BY_COUNTRY[p.cc] ?? 'mwl' : s.method);
export const asrFactor = (s: Settings, p: Place): 1 | 2 => (s.asr || (HANAFI.includes(p.cc) ? 2 : 1)) as 1 | 2;

export function timesFor(d: Date, s = getSettings(), p = getPlace()): DayTimes {
  const id = methodId(s, p), m: Method = METHODS[id], key = store.dayKey(d);
  // أم القرى: العشاء في رمضان بعد المغرب بساعتين
  const method = id === 'makkah' && geo.ramadan.some(([a, b]) => key >= a && key < b) ? { ...m, ishaMinutes: 120 } : m;
  const offsets: Partial<Record<PrayerKey, number>> = { ...s.offsets };
  for (const k of ORDER) offsets[k] = (offsets[k] ?? 0) + (m.adj?.[k] ?? 0);
  return computeDay(d.getFullYear(), d.getMonth() + 1, d.getDate(), p.lat, p.lng, { method, asrFactor: asrFactor(s, p), offsets });
}
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

export interface Upcoming { key: PrayerKey; at: Date; times: DayTimes; tomorrow: boolean }
/** الصلاة القادمة، وجدول اليوم الذي تقع فيه */
export function upcoming(now = new Date(), s = getSettings(), p = getPlace()): Upcoming {
  // نبدأ من أمس لأن العشاء قد تقع بعد منتصف الليل في البلاد الشمالية
  for (const n of [-1, 0, 1, 2]) {
    const times = timesFor(addDays(now, n), s, p);
    for (const key of SALAH) if (times[key].getTime() > now.getTime()) return { key, at: times[key], times, tomorrow: n > 0 };
  }
  throw new Error('no upcoming prayer');
}
export function fmt(d: Date, h24 = false, suffix = true): string {
  const h = d.getHours(), m = store.pad(d.getMinutes());
  if (h24) return `${store.pad(h)}:${m}`;
  return `${h % 12 || 12}:${m}${suffix ? (h < 12 ? ' ص' : ' م') : ''}`;
}
