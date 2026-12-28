import { Directory, File, Paths } from 'expo-file-system';
import { fileOf, isFixed, NO_HIFZ, oldAudio, oldRecs, reciter, urlsOf, type Hifz, type Rec, type ReciterId } from './hifz';
import { removeLive } from './live';
import { daysTo } from './plan';
import { quran } from './quran';
import * as store from './store';

/**
 * تلاوات آية آية: بتنزل للمقطع المطلوب بس، وكل ملف بيتراجع ببصمته (MD5) قبل ما يتشغّل.
 * الملفات في مجلد الكاش: مش بتدخل في النسخ الاحتياطي للموبايل، والنظام يقدر يفضّيها لو المساحة خلصت.
 */
interface Sums { h: string; k: number[] }
let sums: Record<ReciterId, Sums> | null = null;
const sum = (id: ReciterId) => (sums ??= require('./data/recite.json') as Record<ReciterId, Sums>)[id];
let starts: number[] | null = null;
export const ayahFile = (i: number) => fileOf(i, (starts ??= quran().s.map((x) => x[2])));

const root = () => new Directory(Paths.cache, 'tilawa');
const recDir = () => new Directory(Paths.cache, 'tasmee');
const audio = (id: ReciterId, i: number) => { const f = ayahFile(i); return new File(root(), id, f.slice(0, 3), isFixed(id, f) ? `fixed-${f}` : f); };
const make = (d: Directory) => { if (!d.exists) d.create({ intermediates: true, idempotent: true }); };

/** سكوت أول وآخر ملفات القارئ: e = مكان نهاية التلاوة لو بعدها سكوت طويل، h = سكوت البداية. كله بعُشر الثانية */
let edges: Record<ReciterId, { e: number[]; h: string }> | null = null;
export const edge = (r: ReciterId) => (edges ??= require('./data/edges.json') as Record<ReciterId, { e: number[]; h: string }>)[r];
/** كل اللي خدمة التشغيل على أندرويد محتاجاه عن القارئ (modules/quran-player) */
export function libraryOf(id: ReciterId): string {
  const s = sum(id), base = (f: string) => urlsOf(id, f).map((u) => u.slice(0, -f.length)), odd = ['010049.mp3', '010050.mp3', '016106.mp3', '016107.mp3'].filter((f) => isFixed(id, f));
  return JSON.stringify({ id, name: reciter(id).name, root: root().uri, urls: base('002001.mp3'), fixedUrls: odd.length ? base(odd[0]) : [], fixed: odd, h: s.h, k: s.k, e: edge(id).e, msPerKb: id === 'minshawi' ? 64 : 128, s: quran().s.map((x) => [x[0], x[2], x[3]]) });
}

export const getHifz = (): Hifz => ({ ...NO_HIFZ, ...store.get<Partial<Hifz>>('hifz', {}) });
export const setHifz = (h: Hifz) => store.set('hifz', h);

export const has = (id: ReciterId, i: number) => { try { return audio(id, i).exists; } catch { return false; } };
export const uriOf = (id: ReciterId, i: number) => audio(id, i).uri;
/** حجم اللي لسه مانزلش من المقطع بالكيلوبايت */
export function missingKb(id: ReciterId, from: number, to: number): number {
  let n = 0;
  for (let i = from; i <= to; i++) if (!has(id, i)) n += sum(id).k[i];
  return n;
}
export const sizeText = (kb: number) => (kb < 1000 ? `${Math.max(1, Math.round(kb))} ك.ب` : `${(kb / 1024).toFixed(kb < 10240 ? 1 : 0)} م.ب`);

async function fetchOne(id: ReciterId, i: number): Promise<void> {
  const to = audio(id, i), want = sum(id).h.slice(i * 8, i * 8 + 8);
  if (to.exists) return;
  make(to.parentDirectory);
  let err: unknown;
  for (const url of urlsOf(id, ayahFile(i))) {
    const tmp = new File(to.parentDirectory, `${to.name}.part`);
    try {
      await File.downloadFileAsync(url, tmp, { idempotent: true });
      if (tmp.info({ md5: true }).md5?.toLowerCase().slice(0, 8) !== want) throw new Error('md5');
      if (!to.exists) await tmp.move(to);
      return;
    } catch (e) { err = e; try { if (tmp.exists) tmp.delete(); } catch { /* مفيش ملف ناقص */ } }
  }
  throw err;
}
/** تنزيل المقطع: 4 ملفات في نفس الوقت. stop() بترجع true لو المستخدم خرج. */
export async function download(id: ReciterId, from: number, to: number, onProgress: (done: number, all: number) => void, stop: () => boolean): Promise<boolean> {
  const list: number[] = [];
  for (let i = from; i <= to; i++) if (!has(id, i)) list.push(i);
  let next = 0, done = 0, failed = false;
  const work = async () => {
    while (next < list.length && !failed && !stop()) {
      const i = list[next++];
      try { await fetchOne(id, i); } catch { try { await fetchOne(id, i); } catch { failed = true; return; } }
      onProgress(++done, list.length);
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  return !failed && !stop();
}
/** تسجيل إن التلاوة اتستخدمت النهارده، عشان المسح التلقائي ما يشيلهاش */
export function touch(id: ReciterId, from: number, to: number) {
  const h = getHifz(), day = store.dayKey(), used = { ...h.used };
  for (let i = from; i <= to; i++) used[`${id}/${ayahFile(i).slice(0, 3)}`] = day;
  setHifz({ ...h, used });
}

export function saveRec(uri: string, r: Omit<Rec, 'file' | 'kb'>): Rec {
  make(recDir());
  const f = new File(uri), to = new File(recDir(), `${r.id}.m4a`);
  f.moveSync(to);
  const rec: Rec = { ...r, file: to.name, kb: Math.round((to.info().size ?? 0) / 1024) }, h = getHifz();
  // نسخة واحدة لكل مقطع: الجديد بيشيل القديم
  h.recs.filter((x) => x.part === r.part).forEach(drop);
  setHifz({ ...h, recs: [...h.recs.filter((x) => x.part !== r.part), rec] });
  return rec;
}
const drop = (r: Rec) => { try { const f = new File(recDir(), r.file); if (f.exists) f.delete(); } catch { /* اتمسح قبل كده */ } };
export const recUri = (r: Rec) => new File(recDir(), r.file).uri;
export const recExists = (r: Rec) => { try { return new File(recDir(), r.file).exists; } catch { return false; } };
export function deleteRecs(list: Rec[]) { list.forEach(drop); const h = getHifz(), ids = new Set(list.map((r) => r.id)); setHifz({ ...h, recs: h.recs.filter((r) => !ids.has(r.id)) }); }
function deleteAudio(keys: string[]) {
  const h = getHifz(), used = { ...h.used };
  for (const k of keys) { const [id, s] = k.split('/'); try { const d = new Directory(root(), id, s); if (d.exists) d.delete(); } catch { /* مش موجود */ } delete used[k]; }
  setHifz({ ...h, used });
}
export function clearAudio() { deleteAudio(Object.keys(getHifz().used)); try { if (root().exists) root().delete(); } catch { /* فاضي */ } }
/** المسح التلقائي: عند فتح التطبيق وفي الخلفية */
export function clean(day = store.dayKey()) {
  try {
    const h = getHifz(), r = oldRecs(h, day), gone = h.recs.filter((x) => !r.includes(x) && !recExists(x)), keep = store.get<{ keep?: string[] }>('voice', {}).keep ?? [], a = oldAudio(h, day).filter((k) => !keep.includes(k));
    if (r.length || gone.length) deleteRecs([...r, ...gone]);
    if (a.length) deleteAudio(a);
    const used = store.get<string>('liveUsed', '');
    if (h.keepAudio && used && daysTo(used, day) >= h.keepAudio) removeLive();
  } catch { /* نجرّب المرة الجاية */ }
}
const dirKb = (d: Directory) => { try { return d.exists ? Math.round((d.size ?? 0) / 1024) : 0; } catch { return 0; } };
export const spaceUsed = () => ({ audio: dirKb(root()), recs: dirKb(recDir()) });
