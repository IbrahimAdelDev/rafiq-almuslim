/** منطق الحفظ: دوال صافية. الآيات بأرقامها في المصحف كله (0 إلى 6235). */
import { daysTo, parseDay } from './plan.ts';

export type ReciterId = 'husary' | 'mishary' | 'minshawi';
/** كلهم مرتّل برواية حفص. folder = everyayah.com، mirror = نسخة Maqra منه على Hugging Face */
export const RECITERS: { id: ReciterId; name: string; note: string; folder: string; mirror: string }[] = [
  { id: 'husary', name: 'محمود خليل الحصري', note: 'هادي ومخارجه واضحة، أنسب بداية للحفظ', folder: 'Husary_64kbps', mirror: 'mahmoud-al-husary-murattal-64kbps' },
  { id: 'minshawi', name: 'محمد صديق المنشاوي', note: 'خاشع ومتأني، وملفاته أكبر حجمًا', folder: 'Minshawy_Murattal_128kbps', mirror: 'mohamed-siddiq-al-minshawi-murattal-128kbps' },
  { id: 'mishary', name: 'مشاري راشد العفاسي', note: 'أسرع شوية، وأخف في الحجم', folder: 'Alafasy_64kbps', mirror: 'mishari-alafasy-64kbps' },
];
export const reciter = (id: ReciterId) => RECITERS.find((r) => r.id === id) ?? RECITERS[0];
const p3 = (n: number) => String(n).padStart(3, '0');
/** اسم ملف الآية: السورة ثم رقم الآية. starts = أول آية في كل سورة */
export function fileOf(i: number, starts: number[]): string {
  let s = starts.length - 1;
  while (starts[s] > i) s--;
  return `${p3(s + 1)}${p3(i - starts[s] + 1)}.mp3`;
}
/**
 * نسخة 64 للحصري فيها غلط تقطيع في موضعين: أول يونس 50 وأول النحل 107 لازقين في آخر الآية اللي قبلهم.
 * الأربع آيات دول بييجوا من نسخة 128 لنفس التسجيل، ومقطوعة صح.
 */
const HUSARY_128 = ['010049.mp3', '010050.mp3', '016106.mp3', '016107.mp3'];
export const isFixed = (id: ReciterId, file: string) => id === 'husary' && HUSARY_128.includes(file);
export const urlsOf = (id: ReciterId, file: string): string[] => {
  const r = isFixed(id, file) ? { folder: 'Husary_128kbps', mirror: 'mahmoud-al-husary-murattal-128kbps' } : reciter(id);
  return [`https://everyayah.com/data/${r.folder}/${file}`, `https://huggingface.co/datasets/maqra-project/${r.mirror}/resolve/main/${file}`];
};

/** المراجعة على فترات بتكبر كل ما تتقن المقطع */
export const STEPS = [1, 3, 7, 14, 30, 60];
export interface Part { id: string; from: number; to: number; stage: number; due: string; last?: string; /** رقم الآية: أماكن الكلمات اللي المستخدم علّم عليها */ weak: Record<string, number[]> }
export interface Hifz { reciter: ReciterId; parts: Part[]; repeat: number; loop: number; /** أيام الاحتفاظ. 0 = من غير مسح تلقائي */ keepRec: number; keepAudio: number; /** آخر استخدام لتلاوة كل سورة: husary/067 */ used: Record<string, string>; recs: Rec[] }
export interface Rec { id: string; part: string; day: string; file: string; kb: number; ms: number; /** بداية كل آية بالمللي ثانية */ marks: number[]; from: number }
export const NO_HIFZ: Hifz = { reciter: 'husary', parts: [], repeat: 3, loop: 1, keepRec: 7, keepAudio: 30, used: {}, recs: [] };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const plusDays = (day: string, n: number) => { const d = parseDay(day); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12)); };
export const newPart = (from: number, to: number, day: string, id: string): Part => ({ id, from, to, stage: 0, due: day, weak: {} });
/** حكم المستخدم نفسه: أتقنه (الفترة تكبر) أو محتاج يعيد (يرجع بكرة) */
export const grade = (p: Part, good: boolean, day: string): Part => {
  const stage = good ? Math.min(p.stage + 1, STEPS.length) : 0;
  return { ...p, stage, last: day, due: plusDays(day, good ? STEPS[stage - 1] : 1) };
};
export const toggleWeak = (p: Part, ayah: number, w: number): Part => {
  const l: number[] = p.weak[ayah] ?? [], n = l.includes(w) ? l.filter((x) => x !== w) : [...l, w].sort((a, b) => a - b), weak: Record<string, number[]> = { ...p.weak, [ayah]: n };
  if (!n.length) delete weak[ayah];
  return { ...p, weak };
};
export const dueParts = (h: Hifz, day: string) => h.parts.filter((p) => p.due <= day).sort((a, b) => a.due.localeCompare(b.due));
export const partSize = (p: { from: number; to: number }) => p.to - p.from + 1;

/** اللي ميعاد مسحه جه */
export const oldRecs = (h: Hifz, day: string) => (h.keepRec ? h.recs.filter((r) => daysTo(r.day, day) >= h.keepRec) : []);
export const oldAudio = (h: Hifz, day: string) => (h.keepAudio ? Object.keys(h.used).filter((k) => daysTo(h.used[k], day) >= h.keepAudio) : []);
/** جزء آية من التسجيل: من، إلى (ثواني) */
export const slice = (r: Rec, n: number): [number, number] => [(r.marks[n] ?? 0) / 1000, (r.marks[n + 1] ?? r.ms) / 1000];
