import * as Location from 'expo-location';
import { governorate } from './governorates';
import { countryOfTz, deviceTz, getPlace, type Place } from './prayer';
import * as store from './store';

const km = (a: Place, lat: number, lng: number) =>
  Math.hypot((a.lat - lat) * 111, (a.lng - lng) * 111 * Math.cos((lat * Math.PI) / 180));

async function save(lat: number, lng: number): Promise<Place> {
  const tz = deviceTz();
  let cc = countryOfTz(tz), region: string | null = null, city: string | null = null;
  try {
    const [g] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    cc = g?.isoCountryCode?.toUpperCase() || cc;
    region = g?.region ?? null; city = g?.city ?? g?.subregion ?? g?.district ?? region;
  } catch { /* بدون إنترنت: المحافظة تتحدد من الإحداثيات */ }
  const name = cc === 'EG' ? governorate(lat, lng, region) : city ?? `${lat.toFixed(2)}, ${lng.toFixed(2)}`;
  const p: Place = { lat, lng, name, auto: true, tz, cc };
  await store.set('place', p);
  return p;
}

/** تحديث صامت عند فتح التطبيق: لو الإذن موجود واتحركت أكتر من 2 كم */
export async function refreshQuietly(): Promise<boolean> {
  try {
    if (!(await Location.getForegroundPermissionsAsync()).granted) return false;
    const cur = getPlace();
    let pos = await Location.getLastKnownPositionAsync({ maxAge: 30 * 60000, requiredAccuracy: 3000 });
    // أول مرة أو بعد السفر لمنطقة زمنية تانية: لازم قراءة جديدة
    if (!pos && !cur.auto) return (await locate()).ok;
    if (!pos) return false;
    if (cur.auto && km(cur, pos.coords.latitude, pos.coords.longitude) < 2) return false;
    await save(pos.coords.latitude, pos.coords.longitude);
    return true;
  } catch { return false; }
}

/** أول تشغيل: نطلب إذن الموقع مرة واحدة تلقائيًا */
export async function firstRun(): Promise<boolean> {
  if (store.get('askedLocation', false)) return false;
  await store.set('askedLocation', true);
  return (await locate()).ok;
}

export async function locate(): Promise<{ ok: boolean; error?: string }> {
  try {
    if (!(await Location.requestForegroundPermissionsAsync()).granted) return { ok: false, error: 'اسمح للتطبيق بالموقع من إعدادات الهاتف عشان المواقيت تبقى على مكانك بالظبط.' };
    if (!(await Location.hasServicesEnabledAsync())) return { ok: false, error: 'خدمة الموقع (GPS) مقفولة. افتحها وجرّب تاني.' };
    const pos = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<null>((r) => setTimeout(() => r(null), 15000)),
    ]) ?? (await Location.getLastKnownPositionAsync());
    if (!pos) return { ok: false, error: 'تعذّر تحديد الموقع. جرّب وإنت قريب من شباك أو في مكان مفتوح.' };
    await save(pos.coords.latitude, pos.coords.longitude);
    return { ok: true };
  } catch { return { ok: false, error: 'تعذّر تحديد الموقع. جرّب تاني.' }; }
}
