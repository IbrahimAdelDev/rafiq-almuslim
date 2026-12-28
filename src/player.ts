import { requireOptionalNativeModule } from 'expo';
import { createAudioPlaylist, setAudioModeAsync, type AudioPlaylist } from 'expo-audio';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { reciter, type ReciterId } from './hifz';
import { quran, surahName, surahOf } from './quran';
import { ayahFile, download, has, libraryOf, touch, uriOf } from './recite';
import * as store from './store';

/**
 * مشغّل القرآن المتواصل: بيكمل بعد الخروج من التطبيق وبيظهر في شاشة القفل.
 * أندرويد: خدمة مستقلة (modules/quran-player) بتكمل حتى لو التطبيق اتقفل. iPhone: قايمة expo-audio، بتكمل في الخلفية طول ما التطبيق ما اتقفلش بالسحب.
 */
export interface Play { on: boolean; playing: boolean; loading: boolean; error: boolean; ayah: number; reciter: ReciterId; repeat: boolean }
interface Native {
  play(library: string, ayah: number, start: boolean, repeat: boolean): void; toggle(on: boolean): void; step(by: number): void; jump(by: number): void; repeat(on: boolean): void; stop(): void; sync(): void; clearUsed(): void;
  last(): { ayah: number; reciter: ReciterId; at: number; used: string[] } | null;
  addListener(name: 'onState', f: (s: Play) => void): { remove(): void };
}
const droid = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('QuranPlayer') : null;

let state: Play = { on: false, playing: false, loading: false, error: false, ayah: 0, reciter: 'husary', repeat: false };
const subs = new Set<() => void>();
const emit = (p: Partial<Play>) => { const n = { ...state, ...p }; if ((Object.keys(n) as (keyof Play)[]).every((k) => n[k] === state[k])) return; state = n; subs.forEach((f) => f()); };
export const now = () => state;
export const watch = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const usePlay = () => useSyncExternalStore(watch, now, now);

interface Prefs { reciter: ReciterId; repeat: boolean; ayah: number | null; at: number }
export const prefs = (): Prefs => ({ reciter: 'husary', repeat: false, ayah: null, at: 0, ...store.get<Partial<Prefs>>('listen', {}) });
const save = (p: Partial<Prefs>) => store.set('listen', { ...prefs(), ...p });
/** آخر مكان في الاستماع، حتى لو التشغيل كمّل والتطبيق مقفول */
export function last(): { ayah: number; at: number } | null {
  const p = prefs(), n = droid?.last();
  if (n && n.at > p.at) return { ayah: n.ayah, at: n.at };
  return p.ayah === null ? null : { ayah: p.ayah, at: p.at };
}

let touched = '';
const seen = (s: Play) => {
  if (!s.on) return;
  const key = `${s.reciter}/${ayahFile(s.ayah).slice(0, 3)}/${store.dayKey()}`;
  if (key !== touched) { touched = key; touch(s.reciter, s.ayah, s.ayah); }
  if (prefs().ayah !== s.ayah) save({ ayah: s.ayah, at: Date.now() });
};
droid?.addListener('onState', (s) => { emit(s.on ? s : { on: false, playing: false, loading: false, error: false }); seen(s); });
/** عند فتح التطبيق: نعرف اللي شغال من قبل كده، ونسجّل السور اللي اتشغلت والتطبيق مقفول */
export function start() {
  if (!droid) return;
  try {
    const n = droid.last();
    n?.used.forEach((k) => { const [id, s] = k.split('/'), i = quran().s[Number(s) - 1]?.[2]; if (i !== undefined) touch(id as ReciterId, i, i); });
    droid.clearUsed(); droid.sync();
  } catch { /* نسخة قديمة */ }
}

export function playFrom(ayah: number, who?: ReciterId) {
  const p = prefs(), id = who ?? p.reciter;
  save({ reciter: id, ayah, at: Date.now() });
  emit({ on: true, playing: true, loading: true, error: false, ayah, reciter: id, repeat: p.repeat });
  if (droid) { droid.play(libraryOf(id), ayah, true, p.repeat); touch(id, ayah, ayah); } else apple.load(ayah, id);
}
export const setPlaying = (on: boolean) => { if (!state.on) return; if (droid) droid.toggle(on); else apple.toggle(on); };
export const pause = () => { if (state.on && state.playing) setPlaying(false); };
/** الآية اللي بعدها أو قبلها */
export const step = (by: 1 | -1) => { if (droid) droid.step(by); else apple.step(by); };
/** السورة اللي بعدها أو قبلها */
export const jump = (by: 1 | -1) => { if (droid) droid.jump(by); else { const s = surahOf(state.ayah) + by; if (s >= 0 && s < 114) playFrom(quran().s[s][2], state.reciter); } };
export const setRepeat = (on: boolean) => { save({ repeat: on }); emit({ repeat: on }); droid?.repeat(on); };
export const setReciter = (id: ReciterId) => { save({ reciter: id }); if (state.on) playFrom(state.ayah, id); };
export const stop = () => { if (droid) droid.stop(); else apple.stop(); emit({ on: false, playing: false, loading: false, error: false }); };
export const resume = () => playFrom(last()?.ayah ?? 0);

/* ---- iPhone ---- */
const apple = {
  list: null as AudioPlaylist | null, ayat: [] as number[], run: 0,
  async load(ayah: number, id: ReciterId) {
    const run = ++this.run, s = surahOf(ayah), x = quran().s[s], first = ayah === x[2] && s !== 0 && s !== 8;
    // القايمة: من الآية المطلوبة لآخر السورة، والبسملة قبلها لو من الأول
    const want = [...(first ? [0] : []), ...Array.from({ length: x[2] + x[3] - ayah }, (_, n) => ayah + n)];
    this.list?.destroy(); this.list = null; this.ayat = [];
    try {
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, interruptionMode: 'doNotMix', shouldPlayInBackground: true });
      let l: AudioPlaylist | null = null;
      for (let n = 0; n < want.length; n++) {
        if (!has(id, want[n]) && !(await download(id, want[n], want[Math.min(n + 7, want.length - 1)], () => {}, () => run !== this.run))) { if (run === this.run) emit({ error: true, loading: false, playing: !!l }); return; }
        if (run !== this.run) return;
        const source = { uri: uriOf(id, want[n]) };
        this.ayat.push(want[n]);
        if (l) { l.add(source); continue; }
        l = createAudioPlaylist({ sources: [source], updateInterval: 300 });
        this.list = l;
        l.addListener('playlistStatusUpdate', (st) => {
          if (run !== this.run) return;
          const a = this.ayat[st.currentIndex] ?? ayah;
          emit({ playing: st.playing || st.isBuffering, loading: st.isBuffering, error: false, ayah: a === 0 && s ? x[2] : a }); seen(state);
          if (st.didJustFinish && st.currentIndex >= want.length - 1) { if (state.repeat) this.load(x[2], id); else if (s < 113) playFrom(quran().s[s + 1][2], id); else stop(); }
        });
        l.setActiveForLockScreen(true, { title: `سورة ${surahName(s)}`, artist: reciter(id).name, albumTitle: 'القرآن الكريم' }, { showNextTrack: true, showPreviousTrack: true });
        l.play();
      }
    } catch { if (run === this.run) emit({ error: true, loading: false, playing: false }); }
  },
  toggle(on: boolean) { if (!this.list) { if (on) this.load(state.ayah, state.reciter); return; } if (on) this.list.play(); else this.list.pause(); emit({ playing: on }); },
  step(by: number) { const a = state.ayah + by; if (by > 0 && this.list && this.list.currentIndex < this.ayat.length - 1) this.list.next(); else if (a >= 0 && a < 6236) playFrom(a, state.reciter); },
  stop() { this.run++; this.list?.clearLockScreenControls(); this.list?.destroy(); this.list = null; },
};
