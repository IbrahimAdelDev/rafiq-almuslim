/**
 * محرّك حساب مواقيت الصلاة.
 * موضع الشمس من معادلات Meeus/NOAA، ويُعاد حسابه عند لحظة كل صلاة نفسها
 * (وليس مرة واحدة في اليوم) حتى لا يتراكم خطأ في العصر والعشاء.
 */
export type PrayerKey = 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
export type DayTimes = Record<PrayerKey, Date>;
export interface MethodDef { name: string; fajr: number; isha: number; ishaMinutes?: number }
export interface CalcOptions {
  method: MethodDef;
  /** 1 = الجمهور، 2 = الحنفي */
  asrFactor: 1 | 2;
  /** تعديل يدوي بالدقائق */
  offsets?: Partial<Record<PrayerKey, number>>;
}

const R = Math.PI / 180;
const DAY = 86400000;

/** الميل (بالراديان) ومعادلة الزمن (بالدقائق) عند لحظة معيّنة */
export function sun(ms: number) {
  const T = (ms / DAY + 2440587.5 - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const M = (357.52911 + T * (35999.05029 - 0.0001537 * T)) * R;
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C =
    Math.sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * M) * (0.019993 - 0.000101 * T) + Math.sin(3 * M) * 0.000289;
  const om = (125.04 - 1934.136 * T) * R;
  const lam = (L0 + C - 0.00569 - 0.00478 * Math.sin(om)) * R;
  const eps = (23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om)) * R;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lam));
  const y = Math.tan(eps / 2) ** 2;
  const l = L0 * R;
  const eot = (4 / R) * (y * Math.sin(2 * l) - 2 * e * Math.sin(M) + 4 * e * y * Math.sin(M) * Math.cos(2 * l)
    - 0.5 * y * y * Math.sin(4 * l) - 1.25 * e * e * Math.sin(2 * M));
  return { dec, eot };
}

const roundMinute = (ms: number) => Math.round(ms / 60000) * 60000;

/** y, m (1-12), d: اليوم الميلادي في الموقع */
export function rawTimes(y: number, m: number, d: number, lat: number, lng: number, o: CalcOptions): Record<PrayerKey, number> {
  const noon0 = Date.UTC(y, m - 1, d, 12) - lng * 4 * 60000;
  let noon = noon0;
  for (let i = 0; i < 3; i++) noon = noon0 - sun(noon).eot * 60000;
  const phi = lat * R;

  /** لحظة وصول الشمس لارتفاع معيّن؛ dir = -1 قبل الظهر، 1 بعده */
  const at = (altitude: (dec: number) => number, dir: 1 | -1) => {
    let t = noon + dir * 6 * 3600000;
    for (let i = 0; i < 8; i++) {
      const { dec, eot } = sun(t);
      const c = (Math.sin(altitude(dec)) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
      if (c < -1 || c > 1) return NaN;
      t = noon0 - eot * 60000 + dir * (Math.acos(c) / R) * 4 * 60000;
    }
    return t;
  };
  const deg = (a: number) => () => a * R;

  // المناطق القطبية: لو الشمس لا تشرق/تغرب نستخدم أقرب خط عرض له شروق وغروب
  let sunrise = at(deg(-0.833), -1), maghrib = at(deg(-0.833), 1);
  if (isNaN(sunrise) || isNaN(maghrib)) {
    return rawTimes(y, m, d, Math.sign(lat) * (Math.abs(lat) - 0.5), lng, o);
  }
  const asr = at((dec) => Math.atan(1 / (o.asrFactor + Math.tan(Math.abs(phi - dec)))), 1);

  // خطوط العرض العالية: الفجر والعشاء لا يتجاوزان منتصف الليل
  const night = DAY - (maghrib - sunrise);
  let fajr = at(deg(-o.method.fajr), -1);
  if (isNaN(fajr) || sunrise - fajr > night / 2) fajr = sunrise - night / 2;
  let isha = o.method.ishaMinutes ? maghrib + o.method.ishaMinutes * 60000 : at(deg(-o.method.isha), 1);
  if (isNaN(isha) || (!o.method.ishaMinutes && isha - maghrib > night / 2)) isha = maghrib + night / 2;

  return { Fajr: fajr, Sunrise: sunrise, Dhuhr: noon, Asr: asr, Maghrib: maghrib, Isha: isha };
}

export function computeDay(y: number, m: number, d: number, lat: number, lng: number, o: CalcOptions): DayTimes {
  const r = rawTimes(y, m, d, lat, lng, o);
  const out = {} as DayTimes;
  (Object.keys(r) as PrayerKey[]).forEach((k) => {
    out[k] = new Date(roundMinute(r[k]) + (o.offsets?.[k] ?? 0) * 60000);
  });
  return out;
}

const KAABA = { lat: 21.422487 * R, lng: 39.826206 * R };
const turn = (d: number) => ((d % 360) + 360) % 360;
/** اتجاه القبلة بالدرجات من الشمال الحقيقي مع عقارب الساعة */
export function qibla(lat: number, lng: number): number {
  const a = lat * R, d = KAABA.lng - lng * R;
  return turn(Math.atan2(Math.sin(d), Math.cos(a) * Math.tan(KAABA.lat) - Math.sin(a) * Math.cos(d)) / R);
}
/** المسافة إلى مكة بالكيلومتر */
export function toMakkah(lat: number, lng: number): number {
  const a = lat * R, h = Math.sin((KAABA.lat - a) / 2) ** 2 + Math.cos(a) * Math.cos(KAABA.lat) * Math.sin((KAABA.lng - lng * R) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(h)));
}
/** مكان الشمس الآن: az من الشمال مع عقارب الساعة، alt الارتفاع */
export function sunAt(ms: number, lat: number, lng: number): { az: number; alt: number } {
  const { dec, eot } = sun(ms), min = (ms % DAY) / 60000, ha = (min + eot + 4 * lng - 720) / 4 * R, a = lat * R;
  const alt = Math.asin(Math.sin(a) * Math.sin(dec) + Math.cos(a) * Math.cos(dec) * Math.cos(ha));
  return { az: turn(180 + Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(a) - Math.tan(dec) * Math.cos(a)) / R), alt: alt / R };
}
