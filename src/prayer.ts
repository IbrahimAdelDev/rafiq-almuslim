import { computeDay, type DayTimes, type MethodDef, type PrayerKey } from './solar';
import * as store from './store';

export const NAMES: Record<PrayerKey, string> = { Fajr: 'الفجر', Sunrise: 'الشروق', Dhuhr: 'الظهر', Asr: 'العصر', Maghrib: 'المغرب', Isha: 'العشاء' };
export const ORDER: PrayerKey[] = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
export const SALAH: PrayerKey[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

export const METHODS = {
  egypt: { name: 'الهيئة المصرية العامة للمساحة', fajr: 19.5, isha: 17.5 },
  makkah: { name: 'أم القرى (العشاء بعد المغرب بـ 90 دقيقة)', fajr: 18.5, isha: 0, ishaMinutes: 90 },
  mwl: { name: 'رابطة العالم الإسلامي', fajr: 18, isha: 17 },
  karachi: { name: 'جامعة كراتشي', fajr: 18, isha: 18 },
  kuwait: { name: 'الكويت', fajr: 18, isha: 17.5 },
  qatar: { name: 'قطر', fajr: 18, isha: 0, ishaMinutes: 90 },
  isna: { name: 'أمريكا الشمالية (ISNA)', fajr: 15, isha: 15 },
} satisfies Record<string, MethodDef>;
export type MethodId = keyof typeof METHODS;

export interface Settings {
  method: MethodId;
  asr: 1 | 2;
  offsets: Partial<Record<PrayerKey, number>>;
  alarms: Partial<Record<PrayerKey, boolean>>;
  h12: boolean;
}
export interface Place { lat: number; lng: number; name: string; auto: boolean }

const DEFAULTS: Settings = { method: 'egypt', asr: 1, offsets: {}, alarms: {}, h12: false };
/** النقطة المرجعية للقاهرة: معايرة على جدول دار الإفتاء المصرية */
export const CAIRO: Place = { lat: 30.06, lng: 31.27, name: 'القاهرة (افتراضي)', auto: false };

export const getSettings = (): Settings => ({ ...DEFAULTS, ...store.get<Partial<Settings>>('settings', {}) });
export const saveSettings = (s: Settings) => store.set('settings', s);
export const getPlace = (): Place => store.get('place', CAIRO);
export const alarmOn = (s: Settings, k: PrayerKey) => s.alarms[k] ?? true;

export function timesFor(d: Date, s = getSettings(), p = getPlace()): DayTimes {
  return computeDay(d.getFullYear(), d.getMonth() + 1, d.getDate(), p.lat, p.lng, { method: METHODS[s.method], asrFactor: s.asr, offsets: s.offsets });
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
export function fmt(d: Date, h12: boolean, suffix = true): string {
  const h = d.getHours(), m = store.pad(d.getMinutes());
  if (!h12) return `${store.pad(h)}:${m}`;
  return `${h % 12 || 12}:${m}${suffix ? (h < 12 ? ' ص' : ' م') : ''}`;
}
