/**
 * التسميع المباشر: بيحوّل أحداث محرك Tilawa لحالة كل كلمة. دوال صافية.
 * hide = لسه، ok = اتقالت، bad = غلط أو اتنسيت، ask = المحرك مش متأكد.
 * القاعدة: أي شك مايتعرضش على إنه صح.
 */
export type Mark = 'hide' | 'ok' | 'bad' | 'ask';
interface Ref { surah: number; ayah: number; word: number }
interface Ev { type: string; timeMs?: number; state?: string; due?: boolean; id?: string; errorClass?: string; location?: Ref; observed?: { word: Ref; span: { start: Ref; end: Ref } }[] | string }
export interface Live {
  /** كلمات كل آية بالترتيب: رقم الآية في السورة، وأول كلمة فيها */
  ayahs: { ayah: number; first: number; count: number }[]; surah: number;
  /** أبعد كلمة وصلها القارئ (عدد) */
  max: number; heard: boolean[]; flags: Record<string, { at: number; cls: string; st: 'bad' | 'ask' }>;
  /** بداية كل آية في التسجيل بالمللي ثانية */
  marks: number[];
}
/** counts = عدد كلمات كل آية زي ما المحرك بيعدّها */
export function newLive(surah: number, fromAyah: number, counts: number[]): Live {
  let n = 0;
  const ayahs = counts.map((count, i) => { const a = { ayah: fromAyah + i, first: n, count }; n += count; return a; });
  return { surah, ayahs, max: 0, heard: new Array(n).fill(false), flags: {}, marks: [0] };
}
const index = (l: Live, r?: Ref): number => {
  if (!r || r.surah !== l.surah) return -1;
  const a = l.ayahs[r.ayah - l.ayahs[0].ayah];
  return a && r.word >= 1 && r.word <= a.count ? a.first + r.word - 1 : -1;
};
export function step(l: Live, json: string): Live {
  let e: Ev;
  try { e = JSON.parse(json) as Ev; } catch { return l; }
  if (e.type === 'position' && Array.isArray(e.observed) && e.observed[0] && (e.state === 'locked' || e.state === 'ambiguous')) {
    const o = e.observed[0], to = index(l, o.word);
    if (to < 0) return l;
    const from = index(l, o.span.start), heard = l.heard.slice(), marks = l.marks.slice();
    for (let i = from < 0 || from > to ? to : from; i <= to; i++) heard[i] = true;
    for (let k = marks.length; k < l.ayahs.length && l.ayahs[k].first <= to; k++) marks[k] = Math.max(marks[k - 1], (e.timeMs ?? 0) - 700);
    return { ...l, heard, marks, max: Math.max(l.max, to + 1) };
  }
  if (e.type === 'checker' && e.id) {
    const at = index(l, e.location), flags = { ...l.flags };
    if (at < 0) return l;
    if (e.state === 'resolved') delete flags[e.id];
    else flags[e.id] = { at, cls: e.errorClass ?? '', st: e.state === 'confirmed' || (e.state === 'suspected' && e.due) ? 'bad' : 'ask' };
    return { ...l, flags };
  }
  return l;
}
/** حالة كل كلمات المقطع */
export function marksOf(l: Live): Mark[] {
  const out: Mark[] = l.heard.map((h, i) => (i < l.max ? (h ? 'ok' : 'ask') : 'hide'));
  for (const f of Object.values(l.flags)) {
    // علامة على كلمة لسه ماوصلهاش القارئ: نستنى، عشان مانكشفهاش
    if (f.at >= l.max) continue;
    let end = f.at;
    if (f.cls === 'skipped_passage' || f.cls === 'omitted_word') while (end + 1 < l.max && !l.heard[end + 1]) end++;
    for (let i = f.at; i <= end; i++) if (out[i] !== 'bad') out[i] = f.st;
  }
  return out;
}

const LETTER = /[\u0621-\u064a\u0671]/;
/** الحجر 7: «لَّوۡمَا» كلمة واحدة في المصحف، والمحرك بيعدّها اتنين (لو، ما) */
const TWO = 1808;
/** كلمات الآية المكتوبة وعدد كلمات المحرك المقابل لكل واحدة (علامة زي ۞ = صفر) */
export const wordSizes = (text: string, i: number): number[] => text.split(' ').map((w, n) => (LETTER.test(w) ? (i === TWO && n === 0 ? 2 : 1) : 0));
/** من حالات كلمات المحرك لحالات الكلمات المكتوبة: أسوأ حالة هي اللي بتظهر */
export function toText(sizes: number[], m: Mark[], first: number): Mark[] {
  const rank: Mark[] = ['ok', 'hide', 'ask', 'bad'];
  let at = first;
  const out = sizes.map((n) => { const s = m.slice(at, at + n); at += n; return s.length ? s.reduce((a, b) => (rank.indexOf(b) > rank.indexOf(a) ? b : a)) : null; });
  // العلامة من غير حروف بتظهر مع الكلمة اللي جنبها
  return out.map((x, n) => x ?? out[n + 1] ?? out[n - 1] ?? 'hide');
}
