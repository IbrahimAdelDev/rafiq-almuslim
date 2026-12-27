import table from './data/hijri.json' with { type: 'json' };

const MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
const [Y, M, D] = table.from.split('-').map(Number);

export interface Hijri { y: number; m: number; d: number; text: string }
/** تقويم أم القرى. shift = تعديل بالأيام لو رؤية بلدك مختلفة */
export function hijri(date: Date, shift = 0): Hijri {
  let left = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(Y, M - 1, D)) / 86400000) + shift;
  let y = table.y, m = table.m;
  for (const c of table.len) {
    const n = 29 + Number(c);
    if (left < n) break;
    left -= n;
    if (++m > 12) { m = 1; y++; }
  }
  return { y, m, d: left + 1, text: `${left + 1} ${MONTHS[m - 1]} ${y}` };
}
export const HMONTHS = MONTHS;
/** اليوم الميلادي المقابل لتاريخ هجري (الساعة 12 ظهرًا) */
export function fromHijri(y: number, m: number, d: number, shift = 0): Date {
  let n = 0, cy = table.y, cm = table.m;
  for (const c of table.len) {
    if (cy === y && cm === m) break;
    n += 29 + Number(c);
    if (++cm > 12) { cm = 1; cy++; }
  }
  return new Date(Y, M - 1, D + n + d - 1 - shift, 12);
}
/** نفس اليوم الهجري في السنة اللي بعدها (الحول) */
export function nextHijriYear(date: Date, shift = 0): Date {
  const h = hijri(date, shift), a = fromHijri(h.y + 1, h.m, h.d, shift);
  // يوم 30 في شهر طلع 29: آخر يوم في الشهر
  return hijri(a, shift).m === h.m ? a : new Date(a.getFullYear(), a.getMonth(), a.getDate() - 1, 12);
}
export type Fast = 'arafah' | 'ashura' | 'tasua' | 'white' | 'mon' | 'thu';
export const FAST: Record<Fast, string> = { arafah: 'يوم عرفة', ashura: 'يوم عاشوراء', tasua: 'يوم تاسوعاء', white: 'الأيام البيض', mon: 'صيام الاثنين', thu: 'صيام الخميس' };
/** صيام التطوع في اليوم ده. رمضان والعيدين وأيام التشريق مستبعدة. */
export function fastsOn(date: Date, shift = 0): Fast[] {
  const { m, d } = hijri(date, shift), w = date.getDay(), o: Fast[] = [];
  if (m === 9 || (m === 10 && d === 1) || (m === 12 && d >= 10 && d <= 13)) return o;
  if (m === 12 && d === 9) o.push('arafah');
  if (m === 1 && d === 10) o.push('ashura');
  if (m === 1 && d === 9) o.push('tasua');
  if (d >= 13 && d <= 15) o.push('white');
  if (w === 1) o.push('mon');
  if (w === 4) o.push('thu');
  return o;
}
