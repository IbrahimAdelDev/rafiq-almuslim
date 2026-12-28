/** فهم الأوامر الصوتية: دوال صافية من غير أي اعتماد على الموبايل، ومتجربة في scripts/test.ts */
import type { PrayerKey } from './solar.ts';

export type Cmd =
  | { k: 'stop' | 'help' | 'resume' | 'again' | 'next' | 'prev' | 'time' | 'date' | 'times' | 'nextPrayer' | 'qibla' | 'slower' | 'faster' | 'settings' | 'where' }
  /** bg = يفضل شغال بعد الخروج وقفل الشاشة */
  | { k: 'quran'; from: number; to: number; name: string; bg?: boolean }
  | { k: 'bg' }
  /** قفل وضع الصوت نفسه، أو الخروج من التطبيق كله */
  | { k: 'exit' | 'quit' }
  | { k: 'repeat'; on: boolean }
  | { k: 'gap'; sec: number | 'auto' | 'more' | 'less' }
  | { k: 'reciter'; id: 'husary' | 'minshawi' | 'mishary' }
  | { k: 'when'; p: PrayerKey }
  | { k: 'prayed'; p: PrayerKey | null }
  | { k: 'count'; text: string; n: number }
  | { k: 'dhikr'; list: 'm' | 'e' | 'p' | 'r' | 'now' }
  | { k: 'dua'; cat: string; ch: number | null; name: string };

export interface Book { /** [الاسم، ؟، أول آية، عدد الآيات] */ s: [string, string, number, number][]; j: number[]; cats: { id: string; name: string; ch: { t: string }[] }[] }

export const plain = (s: string) => s.replace(/[\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '')
  .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[^\u0621-\u064a0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

const lev = (a: string, b: string) => {
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
  return p[b.length];
};
/** نفس الكلمة، أو فرق حرف واحد في الكلمات الطويلة */
const same = (a: string, b: string) => a === b || (Math.min(a.length, b.length) >= 5 && lev(a, b) <= 1);
const bare = (w: string) => (/^(ال|لل|ل)?والد/.test(w) ? 'والدين' : w.replace(/^(وال(?=...)|بال(?=...)|لل(?=..)|ال(?=..))/, ''));

const UNITS: Record<string, number> = {
  واحد: 1, واحده: 1, الاول: 1, الاولي: 1, اول: 1, اثنين: 2, اتنين: 2, اثنان: 2, تانيه: 2, ثانيه: 2, تاني: 2, ثاني: 2, ثلاثه: 3, تلاته: 3, ثلاث: 3, تالته: 3, ثالثه: 3, تالت: 3, ثالث: 3, اربعه: 4, اربع: 4, رابعه: 4, رابع: 4, خمسه: 5, خمس: 5, خامسه: 5, خامس: 5,
  سته: 6, ست: 6, سادسه: 6, سادس: 6, سبعه: 7, سبع: 7, سابعه: 7, سابع: 7, ثمانيه: 8, تمانيه: 8, تمنيه: 8, ثامنه: 8, تامنه: 8, ثامن: 8, تامن: 8, تسعه: 9, تسع: 9, تاسعه: 9, تاسع: 9, عشره: 10, عشر: 10, عاشره: 10, عاشر: 10,
  حداشر: 11, احداشر: 11, اتناشر: 12, اطناشر: 12, تلتاشر: 13, تلاتاشر: 13, اربعتاشر: 14, خمستاشر: 15, خمسطاشر: 15, ستاشر: 16, سبعتاشر: 17, تمنتاشر: 18, تمانتاشر: 18, تسعتاشر: 19,
  عشرين: 20, عشرون: 20, ثلاثين: 30, تلاتين: 30, ثلاثون: 30, اربعين: 40, اربعون: 40, خمسين: 50, خمسون: 50, ستين: 60, ستون: 60, سبعين: 70, سبعون: 70, ثمانين: 80, تمانين: 80, ثمانون: 80, تسعين: 90, تسعون: 90, ميه: 100, مايه: 100, مييه: 100, ميتين: 200, مايتين: 200,
};
const val = (w: string): number | null => { if (/^\d+$/.test(w)) return Number(w); for (const x of [w, w.replace(/^و/, ''), bare(w), bare(w.replace(/^و/, ''))]) if (UNITS[x]) return UNITS[x]; return null; };
/** أول رقم في الكلمات، بالأرقام أو بالحروف: «مية خمسة وعشرين» = 125 */
export function number(words: string[]): number | null {
  let sum = 0, seen = false;
  for (const w of words) { const v = val(w); if (v === null) { if (seen) break; continue; } sum += v; seen = true; if (/^\d+$/.test(w)) break; }
  return seen ? sum : null;
}

/** أسماء تانية للسور، رقم السورة من 1 */
const ALIAS: [string, number][] = [['ياسين', 36], ['يس', 36], ['تبارك', 67], ['عم', 78], ['عم يتساءلون', 78], ['النبا', 78], ['براءه', 9], ['قل هو الله احد', 112], ['الصمد', 112], ['المعوذات', 113], ['الم نشرح', 94], ['الانشراح', 94], ['حم السجده', 41], ['المومن', 40], ['بني اسراييل', 17], ['الدهر', 76], ['تبت', 111], ['اللهب', 111], ['ال عمران', 3], ['عمران', 3], ['صاد', 38], ['قاف', 50], ['نون', 68], ['طاها', 20], ['الزلزال', 99], ['اذا زلزلت', 99], ['المنافقين', 63], ['المومنين', 23], ['الكافرين', 109], ['المطففين', 83], ['الانبيا', 21], ['الشعرا', 26], ['النسا', 4], ['الاسرا', 17], ['ايلاف قريش', 106], ['قل اعوذ برب الفلق', 113], ['قل اعوذ برب الناس', 114], ['الحمد', 1], ['فاتحه الكتاب', 1], ['محمد', 47]];
/** كلمات عادية ممكن تتلخبط مع اسم سورة: لازم معاها كلمة «سورة» */
const NEED = new Set(['ص', 'ق', 'محمد', 'عم', 'نون', 'الناس', 'النور', 'الحمد', 'الليل', 'الشمس', 'القمر', 'الحج', 'الجمعه', 'الفجر', 'العصر', 'الصمد', 'الضحي', 'النسا', 'الطلاق', 'الدهر', 'الفتح', 'القلم', 'صاد', 'قاف', 'الانسان', 'النجم', 'الروم', 'القدر', 'الحديد']);

function surahIn(t: string, b: Book, strict: boolean): { s: number; rest: string[] } | null {
  const w = t.split(' '), names: [string, number][] = [...b.s.map((x, i): [string, number] => [plain(x[0]), i + 1]), ...ALIAS];
  let best: { s: number; score: number; end: number } | null = null;
  const at = w.findIndex((x) => /^(ب|ل|و)?(ال)?(سوره|صوره|سورت)$/.test(x));
  for (const [name, s] of names) {
    if (at < 0 && (NEED.has(name) || name.length < 2) && !strict) continue;
    const n = name.split(' ');
    for (let i = at >= 0 ? at + 1 : 0; i + n.length <= w.length; i++) {
      if (at >= 0 && i > at + 1) break;
      const got = w.slice(i, i + n.length);
      let d = 0;
      for (let j = 0; j < n.length; j++) {
        const a = got[j], c = n[j], e = Math.min(lev(a, c), bare(a) === bare(c) && c.length > 2 ? 0.2 : 9);
        d += e;
      }
      // من غير كلمة «سورة» مانقبلش أي فرق غير «ال». ومعاها نقبل فرق حرف في الأسماء الطويلة
      const room = at >= 0 ? (name.length >= 6 ? 2 : name.length >= 4 ? 1 : 0.2) : 0.2;
      if (d <= room) { const score = name.length - d * 3; if (!best || score > best.score) best = { s, score, end: i + n.length }; }
    }
  }
  return best && { s: best.s, rest: w.slice(best.end) };
}

const PRAYERS: [RegExp, PrayerKey][] = [[/^(ال|لل|و)?فجر$|^(ال)?صبح$/, 'Fajr'], [/^(ال|لل|و)?(شروق)$/, 'Sunrise'], [/^(ال|لل|و)?(ظهر|ضهر)$/, 'Dhuhr'], [/^(ال|لل|و)?عصر$/, 'Asr'], [/^(ال|لل|و)?مغرب$/, 'Maghrib'], [/^(ال|لل|و)?(عشا|عشاي|عشه)$/, 'Isha']];
const prayerIn = (w: string[]): PrayerKey | null => { for (const x of w) for (const [r, k] of PRAYERS) if (r.test(x)) return k; return null; };

/** ألفاظ التسبيح اللي بيتعدّ باللمس */
const COUNTS: [RegExp, string, number][] = [
  [/استغفر|استغفار/, 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ', 100],
  [/صل[يى]? عل[يى] النبي|الصلاه عل[يى] النبي|صلاه عل[يى] النبي/, 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ', 100],
  [/لا حول/, 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', 33],
  [/الحمد لله/, 'الْحَمْدُ لِلَّهِ', 33], [/الله اكبر/, 'اللَّهُ أَكْبَرُ', 34], [/لا اله الا الله/, 'لَا إِلَهَ إِلَّا اللَّهُ', 100],
  [/سبح|تسبيح|عداد|سبحان/, 'سُبْحَانَ اللَّهِ', 33],
];

/** كلام زيادة مش بيغيّر المطلوب */
const NOISE = new Set('عايز عايزه عاوز عاوزه ممكن لو سمحت سمحتي شغل شغلي شغللي شغلى افتح افتحي افتحلي قول قولي قوللي قوليلي سمعني سمعيني اسمع اسمعي هات هاتي هاتلي من في علي ال يا رفيق المسلم دعا دعاء ادعيه الادعيه الدعا اذكار الاذكار ذكر الذكر بتاع بتاعه بتاعت الخاص ما يقول لما انا دلوقتي طيب اه نعم اقرا اقري اقرالي اقريلي ليا لي كل كله يقال عند اذا'.split(' '));
const stem = (w: string) => { if (bare(w) === 'والدين') return 'والدين'; const x = bare(w).replace(/^و(?=...)/, ''); return bare(x).replace(/(ين|ات|ون|ه|ي)$/, (m) => (x.length - m.length >= 3 ? '' : m)); };
/** كلمات قريبة من عناوين حصن المسلم */
const LIKE: Record<string, string> = { فلوس: 'رزق', امي: 'والدين', ابويا: 'والدين', ابوي: 'والدين', اهلي: 'والدين', عيالي: 'اولاد', ابني: 'اولاد', ولادي: 'اولاد', اولادي: 'اولاد', بنتي: 'اولاد', احفادي: 'اولاد', تعبان: 'مريض', تعبانه: 'مريض', العيا: 'مريض', زعلان: 'حزن', زعلانه: 'حزن', مضايقه: 'كرب', ضيق: 'كرب', قلق: 'هم', قلقانه: 'هم', خايفه: 'خوف', خايف: 'خوف', اكل: 'طعام', الاكل: 'طعام', فطار: 'افطار', متوفي: 'ميت', المتوفي: 'ميت', الاموات: 'ميت', المطره: 'مطر', توبه: 'توبه', شفا: 'شفا' };

function duaIn(t: string, b: Book, loose: boolean): Cmd | null {
  const q = t.split(' ').filter((w) => !NOISE.has(w)).map((w) => stem(plain(LIKE[w] ?? LIKE[bare(w)] ?? LIKE[w.replace(/^ل/, '')] ?? LIKE[bare(w).replace(/^ل/, '')] ?? w))).filter((w) => w.length > 1);
  if (!q.length) return null;
  let best: { c: number; h: number | null; v: number } | null = null;
  const score = (title: string) => {
    const n = plain(title).split(' ').filter((w) => !NOISE.has(w)).map(stem);
    const hit = q.filter((w) => n.some((x) => x === w || (loose && w.length >= 4 && x.length >= 4 && lev(x, w) <= 1))).length;
    return hit ? hit / q.length + hit / Math.max(1, n.length) / 2 : 0;
  };
  b.cats.forEach((c, i) => {
    const v = score(c.name);
    if (v && (!best || v > best.v)) best = { c: i, h: null, v };
    c.ch.forEach((h, j) => { const s = score(h.t), x = s && s + 0.02; if (x && (!best || x > best.v)) best = { c: i, h: j, v: x }; });
  });
  const r = best as { c: number; h: number | null; v: number } | null;
  return r && r.v >= 0.6 ? { k: 'dua', cat: b.cats[r.c].id, ch: r.h, name: r.h === null ? b.cats[r.c].name : b.cats[r.c].ch[r.h].t } : null;
}

/** معنى جملة واحدة، أو null لو مش مفهومة */
export function parse(said: string, b: Book): Cmd | null {
  const t = plain(said).replace(/ان شا الله|لو سمحتي?|من فضلك/g, ' ').replace(/\s+/g, ' ').trim(), w = t.split(' ');
  if (!t) return null;
  const has = (r: RegExp) => r.test(t), one = (...l: string[]) => w.some((x) => l.includes(x));
  const surah = one('سوره', 'السوره', 'صوره', 'بسوره', 'لسوره', 'سورت');
  const play = (from: number, to: number, name: string): Cmd => ({ k: 'quran', from, to, name });
  const at = (s: number, n: number) => b.s[s - 1][2] + n - 1;

  if (has(/(قفل|طفي|لغ|خرج|وقف|بطل|نهي|شيل)\S* (من )?(ال)?(وضع|نظام|اوامر|خاصيه|تشغيل|مود) (ال)?(صوت|صوتي|صوتيه|اوامر|تشغيل|تحكم)|(ل|ال|لل|علي ال)?(وضع|شكل|تطبيق|نظام) (ال)?(عادي|طبيعي)( |$)/)) return { k: 'exit' };
  if (has(/(قفل|خرج|طلع)\S* (من )?(ال)?(تطبيق|برنامج|ابلكيشن)|^(اخرجي?|خروج)$/)) return { k: 'quit' };
  const BG = /(و?تفضل |و?يفضل |خلي\S* |سيب\S* |و )?(شغال\S* )?(في|ف|ب)? ?(ال)?خلفيه|(خلي|سيب)\S* (شغال\S*|يشتغل)( .*)?$|(و?(ال)?شاشه|والموبايل|والتليفون) مقفول\S*|زي (ال)?موسيقي/;
  if (BG.test(t)) { const r = parse(t.replace(BG, ' '), b); return r?.k === 'quran' ? { ...r, bg: true } : { k: 'bg' }; }

  // مدة الوقفة: «اقف خمس ثواني»، «وقفة أطول»، «قد الآية»
  const secs = has(/ثانيتين/) ? 2 : !surah && has(/(^| )(ثانيه|ثواني)( |$)/) ? number(w.filter((x) => !/^ثاني|^ثواني/.test(x))) ?? 1 : null;
  if (secs !== null && secs <= 60) return { k: 'gap', sec: secs };
  if (has(/(من غير|بدون) (سكوت|سكته|وقفه|فواصل)/)) return { k: 'gap', sec: 0 };
  if (has(/قد (طول )?(ال)?(ايه|جزي?)$/)) return { k: 'gap', sec: 'auto' };
  if (has(/(وقفه|سكوت|سكته|استنا|استني).*(اطول|اكتر|زياده)|(طولي?|زودي?) (ال)?(وقفه|سكوت|سكته)/)) return { k: 'gap', sec: 'more' };
  if (has(/(وقفه|سكوت|سكته).*(اقصر|اقل)|(قصري?|قللي?) (ال)?(وقفه|سكوت|سكته)|بتسكتي? كتير/)) return { k: 'gap', sec: 'less' };
  if (has(/(من غير|بدون|بلاش|مش عايزه?|وقفي?|الغي|الغاء) (ال)?(ترديد|تكرار|وقفات|وقوف)|علي طول|اسمع بس|استماع بس|ورا بعض/)) return { k: 'repeat', on: false };
  if (has(/(^| )(ال)?(ترديد|تلقين|رددي?|هردد|اردد)( |$)|(اقول|هقول|اقرا|اكرر|اردد) وراه?|ورا الشيخ|وراه|حفظيني|حفظني|بالراحه مع وقف/)) { if (!surah) return { k: 'repeat', on: true }; }
  if (has(/حصري/)) return { k: 'reciter', id: 'husary' };
  if (has(/منشاوي/)) return { k: 'reciter', id: 'minshawi' };
  if (has(/مشاري|عفاسي/)) return { k: 'reciter', id: 'mishary' };
  if (has(/كرسي/)) return play(at(2, 255), at(2, 255), 'آية الكرسي');
  if (has(/(خواتيم|خاتمه|اواخر|اخر ايتين) (ال)?(سوره )?(ال)?بقره|امن الرسول/)) return play(at(2, 285), at(2, 286), 'خواتيم البقرة');
  if (has(/معوذتين/)) return play(at(113, 1), at(114, 6), 'المعوذتين');

  if (!surah) {
    if (has(/^(ال)?(صليت|انا صليت)|(^| )صليت( |$)/) && !has(/النبي/)) return { k: 'prayed', p: prayerIn(w) };
    if (has(/بعد (ال)?صلاه|ختم (ال)?صلاه|ختام (ال)?صلاه/)) return { k: 'dhikr', list: 'p' };
    if (has(/(اذكار|ورد|ذكر|ادعيه) (ال)?(صباح|صبح)|^(ال)?صباح$/)) return { k: 'dhikr', list: 'm' };
    if (has(/(اذكار|ورد|ذكر|ادعيه) (ال)?(مسا|مساي|ليل)|^(ال)?مسا$/)) return { k: 'dhikr', list: 'e' };
    if (has(/(اذكار|ادعيه|دعا) (ال|قبل ال)?(نوم)|هنام|انام/)) return { k: 'dua', cat: 'sleep', ch: 0, name: 'أذكار النوم' };
    if (has(/رقيه|ارقي/)) return { k: 'dhikr', list: 'r' };
    if (has(/قبله/) && !has(/اللي قبله/)) return { k: 'qibla' };
    if (has(/النهارده (ايه|كام)|تاريخ|يوم كام|في الشهر|النهارده$|هجري|احنا يوم/)) return { k: 'date' };
    if (has(/مواقيت|مواعيد (ال)?(صلاه|اذان)|اوقات (ال)?صلاه/)) return { k: 'times' };
    const p = prayerIn(w);
    if (p && !has(/دعا|اذكار|ادعيه/) && (w.length <= 2 || has(/امتي|كام|فاضل|باقي|معاد|ميعاد|موعد|وقت|اذان|ياذن|هياذن|الساعه|متي/))) return { k: 'when', p };
    if (has(/الساعه كام|كام الساعه|الوقت كام|الساعه$|الساعه دلوقتي/)) return { k: 'time' };
    if (has(/(صلاه|اذان) (الجايه|اللي جايه|القادمه|الجاي)|(فاضل|باقي) (قد ايه|كام)|امتي (ال)?(اذان|صلاه)|(ال)?(اذان|صلاه) (امتي|الجاي|كام)|هياذن امتي/)) return { k: 'nextPrayer' };
    for (const [r, text, n] of COUNTS) if (r.test(t) && !has(/سيد (ال)?استغفار|فضل|توبه|بحمده/)) { const m = number(w); return { k: 'count', text, n: m && m <= 1000 ? m : n }; }
    if (has(/^(وقفي?|اقف|قف|اسكتي?|اسكوت|كفايه|خلاص|بس|ستوب|ايقاف|اقفلي?|اخرسي?|توقفي?)( |$)/) && w.length <= 3) return { k: 'stop' };
    if (has(/مساعده|ساعدني|ساعديني|اقول ايه|اعمل ايه|بتعملي? ايه|الاوامر|ايه الاوامر|تعليمات/)) return { k: 'help' };
    if (has(/اعدادات|ضبط/)) return { k: 'settings' };
    if (has(/انا فين|احنا فين|وقفت فين|دي سوره ايه|ايه ده|ايه دي/)) return { k: 'where' };
    if (has(/^(ال)?(ايه |ذكر |دعا )?(اللي|الي) (بعد|بعده|بعدها|جاي|جايه)|^(ال)?(تاليه?|بعده|بعدها|نكست)( |$)|^عدي|^(ال)?ايه التاليه/)) return { k: 'next' };
    if (has(/(اللي|الي) (قبل|قبله|قبلها|فات|فاتت)|^(ال)?(سابقه?|قبله|قبلها)( |$)|^ارجعي?( |$)|ايه السابقه/)) return { k: 'prev' };
    if (has(/^(كرري?|عيدي?|اعيدي?|اعد|تاني|كمان مره|مره تانيه|قولي? تاني)( |$)|تاني$/)) return { k: 'again' };
    if (has(/ابطا|ابطي|بالراحه|براحه|بطيي?|علي مهلك/)) return { k: 'slower' };
    if (has(/اسرع|بسرعه|سرعي?/)) return { k: 'faster' };
    if (has(/^(كملي?|اكملي?|استمري?|واصلي?|تابعي?|يلا)( |$)/) && w.length <= 3) return { k: 'resume' };
  }
  // الأجزاء: جزء عم، جزء تبارك، الجزء الخامس
  const juz = w.findIndex((x) => /^(ال)?جزي?$|^(ال)?جزو$/.test(x));
  if (juz >= 0) {
    const r = w.slice(juz + 1), n = r.some((x) => /^عم/.test(x)) ? 30 : r.includes('تبارك') ? 29 : r.some((x) => x === 'قد') ? 28 : number(r);
    if (n && n >= 1 && n <= 30) return play(b.j[n - 1], (b.j[n] ?? b.s[113][2] + b.s[113][3]) - 1, n === 30 ? 'جزء عم' : n === 29 ? 'جزء تبارك' : `الجزء ${n}`);
  }
  const wantsDhikr = has(/(^| )(ال)?(دعا|ادعيه|اذكار|ذكر)( |$)/) && !surah;
  if (!wantsDhikr) {
    const s = surahIn(t, b, false);
    if (s) {
      const [name, , first, len] = b.s[s.s - 1], cue = s.rest.findIndex((x) => /^(من|ايه|الايه|رقم|ايات|عند|لحد|الي)$/.test(x)), n = cue >= 0 || s.rest.some((x) => /^\d+$/.test(x)) ? number(s.rest) : null;
      const from = n && n <= len ? first + n - 1 : first;
      return play(from, first + len - 1, `سورة ${name}`);
    }
    if (has(/قران|مصحف|ختمه/)) return { k: 'resume' };
  }
  if (/^(ال)?اذكار$/.test(w.filter((x) => !NOISE.has(x) || /اذكار/.test(x)).join(' '))) return { k: 'dhikr', list: 'now' };
  if (!wantsDhikr && w.length > 4) return null;
  return duaIn(t, b, wantsDhikr) ?? (wantsDhikr && w.every((x) => NOISE.has(x)) ? { k: 'dua', cat: 'jawami', ch: null, name: 'جوامع الدعاء' } : null);
}
/** المايك بيرجّع كذا احتمال للجملة: ناخد أول واحد مفهوم */
export function understand(alts: string[], b: Book): Cmd | null {
  for (const a of alts) { const c = parse(a, b); if (c) return c; }
  return null;
}

/** رد على سؤال التأكيد: أيوه أو لأ، أو null لو حاجة تانية */
export function yesNo(alts: string[]): boolean | null {
  for (const a of alts) {
    const w = plain(a).split(' ');
    if (w.some((x) => /^(لا|لاا|لأ|بلاش|مش|لسه|الغي)$/.test(x))) return false;
    if (w.some((x) => /^(ايوه|ايوا|اه|اها|نعم|تمام|ماشي|اكيد|متاكده?|موافقه?|اقفلي?|يلا|حاضر|اوكي|صح)$/.test(x))) return true;
  }
  return null;
}

/* ---- الكلام اللي بيتقال ---- */
const HOURS = ['', 'واحدة', 'اتنين', 'تلاتة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'تمانية', 'تسعة', 'عشرة', 'حداشر', 'اتناشر'];
const MIN: Record<number, string> = { 0: '', 5: ' وخمسة', 10: ' وعشرة', 15: ' وربع', 20: ' وتلت', 25: ' ونص إلا خمسة', 30: ' ونص', 35: ' ونص وخمسة', 40: ' إلا تلت', 45: ' إلا ربع', 50: ' إلا عشرة', 55: ' إلا خمسة' };
/** part = مع «الصبح» أو «بالليل» */
export function clockWords(d: Date, withPart = true): string {
  const h = d.getHours(), m = d.getMinutes(), part = !withPart ? '' : h < 4 ? 'بالليل' : h < 12 ? 'الصبح' : h < 15 ? 'الضهر' : h < 18 ? 'العصر' : h < 20 ? 'المغرب' : 'بالليل', H = (x: number) => HOURS[x % 12 || 12];
  if (m in MIN) return `${H(m >= 40 ? h + 1 : h)}${MIN[m]} ${part}`.trim();
  return `${H(h)} و${m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتين' : `${m} ${m <= 10 ? 'دقايق' : 'دقيقة'}`} ${part}`.trim();
}
export function spanWords(ms: number): string {
  const n = Math.max(1, Math.round(ms / 60000)), h = Math.floor(n / 60), m = n % 60;
  const H = h === 0 ? '' : h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h <= 10 ? `${h} ساعات` : `${h} ساعة`;
  const M = m === 0 ? '' : m === 15 && h ? 'ربع' : m === 30 ? (h ? 'نص' : 'نص ساعة') : m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتين' : m <= 10 ? `${m} دقايق` : `${m} دقيقة`;
  return H && M ? `${H} و${M}` : H || M;
}
export const timesWords = (n: number) => (n === 2 ? 'مرتين' : n <= 10 ? `${n} مرات` : `${n} مرة`);

/** تنضيف نص الذكر قبل ما يتقري: من غير أرقام المراجع والأقواس والتطويل */
export const speakable = (s: string) => s.replace(/\[[^\]]*(\d|البقرة|الكافرون|الإخلاص|الفلق|الناس)[^\]]*\]/g, ' ').replace(/﴿\d+﴾/g, ' ').replace(/ﷺ/g, ' صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ ').replace(/ﷻ/g, ' جَلَّ جَلَالُهُ ').replace(/\u0640/g, '').replace(/ٱ/g, 'ا').replace(/[«»"()[\]{}﴿﴾*]/g, ' ').replace(/\.{2,}|…/g, '،').replace(/\s+([،.؛:])/g, '$1').replace(/\s+/g, ' ').trim();
/**
 * تقطيع الذكر لجمل قصيرة تتقال ورا بعض. القطع عند الفواصل بس، عشان المعنى ما يتكسرش.
 * short = وقت الترديد، وغير كده قطع كبيرة عشان محرك الكلام
 */
export function phrases(text: string, short: boolean): string[] {
  const s = speakable(text), max = short ? 48 : 420, letters = (x: string) => plain(x).length, out: string[] = [];
  for (const p of s.split(/(?<=[،.؛:؟!])\s+/)) {
    const last = out[out.length - 1];
    if (last !== undefined && letters(last) + letters(p) <= max) out[out.length - 1] = `${last} ${p}`; else if (plain(p)) out.push(p);
  }
  return out;
}

/** أذكار نصها قرآن: بتتسمع بصوت القارئ، مش بصوت الموبايل. [السورة، من آية، إلى آية] */
export const VERSES: Record<'m' | 'e' | 'r', Record<number, [number, number, number]>> = {
  m: { 0: [2, 255, 255], 1: [112, 1, 4], 2: [113, 1, 5], 3: [114, 1, 6] },
  e: { 0: [2, 255, 255], 1: [2, 285, 286], 2: [112, 1, 4], 3: [113, 1, 5], 4: [114, 1, 6] },
  r: { 0: [1, 1, 7], 1: [2, 1, 5], 2: [2, 255, 255], 3: [2, 284, 286], 4: [109, 1, 6], 5: [112, 1, 4], 6: [113, 1, 5], 7: [114, 1, 6] },
};

/** جزء من التشغيل: آية أو قطعة منها بالثواني، أو كلام */
export type Seg = { i: number; a?: number; b?: number } | { say: string; /** من غير وقفة ترديد بعده */ flat?: boolean };
/** أماكن وقف القارئ نفسه جوه الآية الطويلة، بعُشر الثانية */
export const cut = (i: number, stops: number[] | undefined): Seg[] => {
  if (!stops?.length) return [{ i }];
  const p = stops.map((x) => x / 10);
  return [...p, undefined].map((b, n) => ({ i, a: n ? p[n - 1] : undefined, b }));
};
/** مدد الوقفة اللي بتظهر في الإعدادات */
export const GAPS: (number | 'auto')[] = [0, 1, 2, 3, 5, 10, 'auto'];
export const gapWords = (s: number | 'auto') => (s === 'auto' ? 'قد طول الجزء' : s === 0 ? 'من غير وقوف' : s === 1 ? 'ثانية' : s === 2 ? 'ثانيتين' : s <= 10 ? `${s} ثواني` : `${s} ثانية`);
/** وقت السكوت بالمللي ثانية. ms = طول الجزء اللي اتسمع، head = سكوت موجود أصلًا في أول الملف اللي جاي فبيتخصم */
export const gapFor = (gap: number | 'auto', ms: number, head = 0) => (gap === 'auto' ? Math.round(Math.min(45000, Math.max(2200, ms * 1.2 + 900))) : Math.max(0, Math.round(gap * 1000 - head)));
/** المدة اللي بعدها أو قبلها */
export const nextGap = (now: number, up: boolean) => { const l = GAPS.filter((x) => typeof x === 'number'); return (up ? l.find((x) => x > now) : [...l].reverse().find((x) => x < now)) ?? now; };
