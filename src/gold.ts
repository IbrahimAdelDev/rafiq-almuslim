import { FX, type Gold } from './finance';
import * as store from './store';

/** سعر الذهب العالمي وسعر الدولار من خدمتين مجانيتين. بنطلب السعر بس، ومفيش أي بيانات للمستخدم بتتبعت. */
const PRICE = 'https://api.gold-api.com/price/XAU';
const RATES = 'https://open.er-api.com/v6/latest/USD';
const HOUR = 3600000;
export const STALE = 48 * HOUR;

export const getGold = () => store.get<Gold | null>('gold', null);
export const setGold = (g: Gold) => store.set('gold', g);

async function json(url: string): Promise<Record<string, unknown>> {
  const c = new AbortController(), timer = setTimeout(() => c.abort(), 12000);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } finally { clearTimeout(timer); }
}
let running: Promise<boolean> | null = null;
/** يحدّث السعر لو فيه نت. من غير نت بيفضل آخر سعر محفوظ شغال. */
export function refreshGold(force = false): Promise<boolean> {
  const old = getGold();
  if (!force && old && Date.now() - old.at < HOUR && Date.now() >= old.at) return Promise.resolve(false);
  running ??= (async () => {
    try {
      const [p, r] = await Promise.all([json(PRICE), json(RATES)]), oz = Number(p.price), rates = r.rates as Record<string, number>;
      if (!(oz > 300 && oz < 100000) || !(rates?.EGP > 0)) return false;
      const now = getGold();
      await setGold({ adj: now?.adj, manual: now?.manual, oz, fx: Object.fromEntries(FX.filter((c) => rates[c] > 0).map((c) => [c, rates[c]])), at: Date.now() });
      return true;
    } catch { return false; } finally { running = null; }
  })();
  return running;
}
export function ageText(at: number, now = Date.now()): string {
  const h = Math.floor((now - at) / HOUR);
  return h < 1 ? 'اتحدّث دلوقتي' : h < 24 ? `اتحدّث من ${h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h < 11 ? `${h} ساعات` : `${h} ساعة`}` : `اتحدّث من ${h < 48 ? 'يوم' : h < 72 ? 'يومين' : h < 264 ? `${Math.floor(h / 24)} أيام` : `${Math.floor(h / 24)} يوم`}`;
}
