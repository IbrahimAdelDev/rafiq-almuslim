import adhkar from './data/adhkar.json';
import duas from './data/duas.json';
import { SALAH, upcoming } from './prayer';
import { ayahNo, quran, surahName, surahOf } from './quran';
import type { ReciterId } from './hifz';
import * as store from './store';
import { getVoice } from './voicecfg';
import { cut, phrases, plain, timesWords, VERSES, type Book, type Cmd, type Seg } from './voice';

/** وحدة واحدة: آية، أو ذكر. count = بيتعدّ باللمس بعد ما يتقري */
export interface Item { segs: Seg[]; label: string; count?: { text: string; n: number }; done?: () => void; ayah?: number }
export interface Job { kind: 'q' | 'd'; title: string; intro: string; size: number; at: (n: number, repeat: boolean, r: ReciterId) => Item; /** القرآن: أول آية وآخر آية */ from?: number; to?: number }

let stops: Record<ReciterId, Record<string, number[]>> | null = null;
/** أماكن وقف القارئ جوه الآيات الطويلة، محسوبة من الملفات نفسها */
const stopsOf = (r: ReciterId, i: number) => !getVoice().split ? undefined : (stops ??= require('./data/pauses.json') as Record<ReciterId, Record<string, number[]>>)[r][i];
/** سكوت أول وآخر ملفات القارئ: e = مكان نهاية التلاوة لو بعدها سكوت طويل، h = سكوت البداية. كله بعُشر الثانية */
let edges: Record<ReciterId, { e: number[]; h: string }> | null = null;
const edge = (r: ReciterId) => (edges ??= require('./data/edges.json') as Record<ReciterId, { e: number[]; h: string }>)[r];
export const endOf = (r: ReciterId, i: number): number | undefined => edge(r).e[i] / 10 || undefined;
export const headMs = (r: ReciterId, i: number) => parseInt(edge(r).h[i], 36) * 100;
interface Cat { id: string; name: string; ch: { t: string; i: { b: (string | number[])[]; n: number }[] }[] }
const CATS = duas as unknown as Cat[];
export const book = (): Book => ({ s: quran().s, j: quran().j, cats: CATS });

/** أسماء السور المكتوبة حروف: محرك الكلام محتاج نطقها */
const SPOKEN: Record<number, string> = { 19: 'طاها', 35: 'ياسين', 37: 'صاد', 49: 'قاف' };
export const surahSaid = (s: number) => SPOKEN[s] ?? surahName(s);
export const placeSaid = (i: number) => `سورة ${surahSaid(surahOf(i))}، آية ${ayahNo(i)}`;

export function quranJob(from: number, to: number, title: string): Job {
  return {
    kind: 'q', title, from, to, size: to - from + 1,
    intro: ayahNo(from) === 1 ? '' : placeSaid(from),
    at: (n, repeat, r) => {
      const i = from + n, s = surahOf(i), first = ayahNo(i) === 1, segs: Seg[] = [];
      if (first) segs.push({ say: `سورة ${surahSaid(s)}`, flat: true });
      // البسملة من تلاوة القارئ نفسه. الفاتحة البسملة أول آية فيها، والتوبة من غير بسملة.
      if (first && s !== 0 && s !== 8) segs.push({ i: 0 });
      segs.push(...cut(i, repeat ? stopsOf(r, i) : undefined));
      return { segs, ayah: i, label: `${surahName(s)}: ${ayahNo(i)}` };
    },
  };
}

const BASMALA = plain('بسم الله الرحمن الرحيم');
const words = (text: string, repeat: boolean): Seg[] => (plain(text) === BASMALA ? [{ i: 0 }] : phrases(text, repeat).map((say) => ({ say })));
const ayat = (a: number, b: number, repeat: boolean, r: ReciterId): Seg[] => Array.from({ length: b - a + 1 }, (_, k) => cut(a + k, repeat ? stopsOf(r, a + k) : undefined)).flat();
/** 10 مرات فأكتر بتتعدّ باللمس، وأقل من كده بيتكرر لوحده */
function dhikrItem(once: Seg[], n: number, label: string, text: string, done: () => void): Item {
  if (n >= 10) return { segs: once, label, count: { text, n }, done };
  const many = Array.from({ length: n }, () => once).flat();
  return { segs: n > 1 ? [{ say: timesWords(n), flat: true }, ...many] : many, label, done };
}
const mark = (key: string, k: string | number, n: number) => store.set(key, { ...store.get<Record<string, number>>(key, {}), [k]: n });

const LISTS = { m: adhkar.morning, e: adhkar.evening, r: [...adhkar.ruqyahQuran, ...adhkar.ruqyahSunnah] } as Record<'m' | 'e' | 'r', { pre?: string; text: string; count: number }[]>;
const NAMES = { m: 'أذكار الصباح', e: 'أذكار المساء', r: 'الرقية الشرعية' };
const duaItem = (d: { b: (string | number[])[]; n: number }, label: string, repeat: boolean, r: ReciterId, done: () => void): Item => {
  const segs = d.b.flatMap((b): Seg[] => (typeof b === 'string' ? words(b, repeat)
    // جزء من آية: مابنقصّش صوت القارئ، فبتتسمع الآية كاملة
    : b.length === 3 ? [{ say: 'من الآية', flat: true }, ...ayat(b[0], b[0], repeat, r)] : ayat(b[0], b[1], repeat, r)));
  return dhikrItem(segs, d.n, label, d.b.filter((b) => typeof b === 'string').join(' '), done);
};

export function dhikrJob(c: Extract<Cmd, { k: 'dhikr' | 'dua' }>): Job {
  const day = store.dayKey(), hour = new Date().getHours();
  if (c.k === 'dua') {
    const cat = CATS.find((x) => x.id === c.cat)!, a0 = c.ch;
    const all = cat.ch.flatMap((h, a) => (a0 === null || a === a0 ? h.i.map((d, b) => ({ d, t: h.t, k: `${cat.id}-${a}-${b}` })) : []));
    return { kind: 'd', title: c.name, intro: c.name, size: all.length, at: (n, rep, r) => { const x = all[n]; return duaItem(x.d, x.t, rep, r, () => { if (x.d.n > 1) mark(`az_d_${day}`, x.k, x.d.n); }); } };
  }
  const list = c.list === 'now' ? (hour >= 3 && hour < 13 ? 'm' : 'e') : c.list;
  if (list === 'p') {
    const l = CATS.find((x) => x.id === 'prayer')!.ch.find((h) => h.t === 'الأذكار بعد السلام من الصلاة')!.i, last = SALAH[(SALAH.indexOf(upcoming().key) + 4) % 5];
    return { kind: 'd', title: 'أذكار بعد الصلاة', intro: 'أذكار بعد الصلاة', size: l.length, at: (n, rep, r) => duaItem(l[n], 'أذكار بعد الصلاة', rep, r, () => mark(`az_p_${day}_${last}`, n, l[n].n)) };
  }
  const l = LISTS[list];
  return {
    kind: 'd', title: NAMES[list], intro: NAMES[list], size: l.length,
    at: (n, rep, r) => {
      const d = l[n], v = VERSES[list][n], q = v && quran().s[v[0] - 1][2] - 1;
      const once = [...(d.pre ? words(d.pre, rep) : []), ...(v ? ayat(q + v[1], q + v[2], rep, r) : words(d.text, rep))];
      return dhikrItem(once, d.count, NAMES[list], d.text, () => mark(`az_${list}_${day}`, n, d.count));
    },
  };
}
/** آيات القرآن اللي جوه الأذكار اليومية، عشان تتجهز من غير نت */
export const DAILY: [number, number][] = [[0, 6], [261, 261], [290, 292], [6207, 6212], [6221, 6235]];
