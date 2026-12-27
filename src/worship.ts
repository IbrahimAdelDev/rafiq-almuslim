import { hijri, nextHijriYear } from './hijri';
import { alarms, NO_SALAH, notes, parseDay, REMIND, rollWird, type Alarm, type Ctx, type Note, type Remind, type Salah, type Wird } from './plan';
import { getPlace, getSettings, NAMES, timesFor } from './prayer';
import type { Hifz } from './hifz';
import { NO_ZAKAT, type Zakat } from './finance';
import * as store from './store';

export const getRemind = (): Remind => ({ ...REMIND, ...store.get<Partial<Remind>>('remind', {}) });
export const setRemind = (r: Remind) => store.set('remind', r);
export const getSalah = () => store.get<Salah>('salah', NO_SALAH);
export const setSalah = (s: Salah) => store.set('salah', s);
/** الورد، ومعاه نصيب اليوم الجديد لو اليوم اتغيّر */
export function getWird(day = store.dayKey()): Wird | null {
  const w = store.get<Wird | null>('wird', null);
  if (!w) return null;
  const n = rollWird(w, day);
  if (n !== w) store.set('wird', n);
  return n;
}
export const setWird = (w: Wird | null) => store.set('wird', w);
export const getZakat = (): Zakat => ({ ...NO_ZAKAT, ...store.get<Partial<Zakat>>('zakat', {}) });
export const setZakat = (z: Zakat) => store.set('zakat', z);
/** اليوم اللي الحول بيتم فيه */
export const hawl = (z: Zakat): string | null => (z.start ? store.dayKey(nextHijriYear(parseDay(z.start), getSettings().hijri)) : null);
export const isRamadan = (d = new Date()) => hijri(d, getSettings().hijri).m === 9;

const ctx = (days: number): Ctx => {
  const s = getSettings(), p = getPlace();
  return { now: new Date(), days, times: (d) => timesFor(d, s, p), shift: s.hijri, names: NAMES, r: getRemind(), wird: getWird(), zakat: hawl(getZakat()), hifz: store.get<Partial<Hifz>>('hifz', {}).parts?.map((x) => x.due) };
};
export const comingNotes = (days: number): Note[] => notes(ctx(days));
export const comingAlarms = (days: number): Alarm[] => alarms(ctx(days));
