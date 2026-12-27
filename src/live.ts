import { requireOptionalNativeModule } from 'expo';
import { Directory, Paths, File } from 'expo-file-system';
import { Platform } from 'react-native';
import * as store from './store';

/** التعرف على التلاوة على الجهاز نفسه (modules/live-recite). أندرويد 64 بت بس، وغير كده بيفضل التسميع اليدوي. */
interface Sub { remove(): void }
interface Native {
  size(): number; load(): Promise<boolean>; start(surah: number, from: number, to: number, path: string): Promise<boolean>;
  stop(): Promise<{ ms: number; saved: boolean; events: string[] }>; cancel(): Promise<boolean>; unload(files: boolean): Promise<boolean>;
  addListener(n: 'onProgress', f: (e: { key: string; loaded: number; total: number }) => void): Sub;
  addListener(n: 'onEvent', f: (e: { json: string }) => void): Sub;
  addListener(n: 'onLag', f: (e: { seconds: number; fast: boolean }) => void): Sub;
}
const mod = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('LiveRecite') : null;
export const live = mod;
/** التنزيل: نموذج السمع 25.7 + المراجع 13.7 + نص النطق 2.3 */
export const LIVE_MB = 42;
export const liveKb = () => { try { return mod ? Math.round(mod.size() / 1024) : 0; } catch { return 0; } };
/** مرة واحدة على الأقل اتحمّل كامل ونجح */
export const liveReady = () => !!mod && store.get<string>('liveUsed', '') !== '' && liveKb() > 30000;
let ready = false, timer: ReturnType<typeof setTimeout> | undefined;
export async function loadLive(): Promise<void> {
  clearTimeout(timer);
  if (!mod) throw new Error('unsupported');
  if (!ready) { await mod.load(); ready = true; }
  store.set('liveUsed', store.dayKey());
}
export const isLoaded = () => ready;
/** بعد الخروج بدقيقتين نفضّي الذاكرة */
export function releaseLive() { clearTimeout(timer); if (ready) timer = setTimeout(() => { ready = false; mod?.unload(false).catch(() => {}); }, 120000); }
export async function removeLive() { clearTimeout(timer); ready = false; await mod?.unload(true).catch(() => {}); await store.set('liveUsed', ''); }
/** ملف مؤقت لتسجيل التسميع */
export function tempRec(): { uri: string; path: string } {
  const d = new Directory(Paths.cache, 'tasmee');
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  const f = new File(d, 'live.m4a');
  try { if (f.exists) f.delete(); } catch { /* هيتكتب فوقه */ }
  return { uri: f.uri, path: decodeURIComponent(f.uri.replace(/^file:\/\//, '')) };
}
