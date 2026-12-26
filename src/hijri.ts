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
