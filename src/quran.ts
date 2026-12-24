import * as store from './store';

interface Data { a: string[]; e: string[]; p: number[]; j: number[]; q: number[]; s: [string, string, number, number][] }
let data: Data | null = null;
/** يُحمَّل عند أول فتح للمصحف فقط */
export const quran = (): Data => (data ??= require('./data/quran.json') as Data);
export const PAGES = 604;

/** آخر عنصر في القائمة بدايته <= i */
const last = (l: number[], i: number) => { let a = 0, b = l.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (l[m] <= i) a = m; else b = m - 1; } return a; };
export const pageOf = (i: number) => last(quran().p, i) + 1;
export const juzOf = (i: number) => last(quran().j, i) + 1;
export const surahOf = (i: number) => last(quran().s.map((x) => x[2]), i);
export const surahName = (s: number) => quran().s[s][0];
export const ayahNo = (i: number) => i - quran().s[surahOf(i)][2] + 1;
export const arabic = (n: number) => String(n).replace(/\d/g, (c) => String.fromCharCode(0x660 + Number(c)));
export const ref = (i: number) => `${surahName(surahOf(i))}: ${ayahNo(i)}`;
export const pageRange = (p: number): [number, number] => [quran().p[p - 1], p < PAGES ? quran().p[p] : quran().a.length];
/** مواضع أرباع الحزب التي تبدأ في الصفحة */
export function hizbLabel(p: number): string {
  const n = last(quran().q, pageRange(p)[1] - 1), h = Math.floor(n / 4) + 1;
  return `الحزب ${h}`;
}

export const norm = (s: string) => s.replace(/[\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/\s+/g, ' ').trim();
let index: string[] | null = null;
export function search(text: string, limit = 60): number[] {
  const n = norm(text);
  if (n.length < 2) return [];
  index ??= quran().e.map(norm);
  const out: number[] = [];
  for (let i = 0; i < index.length && out.length < limit; i++) if (index[i].includes(n)) out.push(i);
  return out;
}

export interface Stop { page: number; i: number }
export const getStop = () => store.get<Stop | null>('quranStop', null);
export const setStop = (s: Stop) => store.set('quranStop', s);
/** آخر صفحة اتفتحت من الفهرس أو البحث، من غير ما تأثر على مكان الختمة */
export const getLast = () => store.get<Stop | null>('quranLast', null);
export const setLast = (s: Stop) => store.set('quranLast', s);
export const getMarks = () => store.get<number[]>('quranMarks', []);
export const setMarks = (m: number[]) => store.set('quranMarks', m);

/** سطر من المصحف المطبوع: عنوان سورة، أو بسملة، أو كلمات متوزعة على آيات */
export type Line = { t: 's'; s: number } | { t: 'b' } | { t: 'l'; center: boolean; em: number; count: number; parts: { i: number; words: string[]; end: boolean }[] };
type Raw = string | number[];
let layout: Raw[][] | null = null;
/** سطور الصفحة. الملف فيه أرقام الكلمات بس، والنص نفسه من quran.json المتراجع حرف بحرف. */
export function pageLines(p: number): Line[] {
  layout ??= require('./data/mushaf.json') as Raw[][];
  return layout[p - 1].map((x) => {
    if (typeof x === 'string') return x === 'b' ? { t: 'b' } : { t: 's', s: Number(x.slice(1)) };
    const parts = [];
    for (let k = 3; k < x.length; k += 3) { const all = quran().a[x[k]].split(' '); parts.push({ i: x[k], words: all.slice(x[k + 1], x[k + 2]), end: x[k + 2] === all.length }); }
    return { t: 'l', center: x[0] === 1, em: x[1], count: x[2], parts };
  });
}

export type Tafsir = 'siraj' | 'moyassar';
export const TAFSIR: Record<Tafsir, { tab: string; name: string; by: string }> = {
  siraj: { tab: 'تفسير لغوي', name: 'السراج في بيان غريب القرآن', by: 'د. محمد الخضيري، من موسوعة القرآن الكريم QuranEnc' },
  moyassar: { tab: 'الشرح', name: 'التفسير الميسر', by: 'نخبة من العلماء، مجمع الملك فهد لطباعة المصحف الشريف' },
};
const books: Partial<Record<Tafsir, string[]>> = {};
/** كل كتاب يُحمَّل من الجهاز عند أول استخدام فقط */
export const tafsir = (k: Tafsir, i: number): string => (books[k] ??= (k === 'siraj' ? require('./data/tafsir-siraj.json') : require('./data/tafsir-moyassar.json')) as string[])[i];
