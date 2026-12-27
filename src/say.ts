import * as IntentLauncher from 'expo-intent-launcher';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import { getVoice } from './voicecfg';

/** صوت الموبايل: للكلام والأذكار بس. القرآن عمره ما بيتقري بيه. */
let voice: string | undefined, ready: Promise<boolean> | null = null, stop: (() => void) | null = null;
/** بيدوّر على صوت عربي متسطّب، والأحسن اللي شغال من غير نت */
export const findVoice = (again = false): Promise<boolean> => {
  if (again) ready = null;
  return (ready ??= (async () => {
    try {
      const all = (await Speech.getAvailableVoicesAsync()).filter((v) => /^ar/i.test(v.language));
      const rank = (v: Speech.Voice) => (/network/i.test(v.identifier) ? 0 : 2) + (v.quality === Speech.VoiceQuality.Enhanced ? 1 : 0);
      all.sort((a, b) => rank(b) - rank(a));
      voice = all[0]?.identifier;
      return all.length > 0;
    } catch { return false; }
  })());
};
/** true = الكلام خلص، false = اتقطع أو ماشتغلش */
export async function say(text: string): Promise<boolean> {
  hush();
  let cancelled = false;
  const early = () => { cancelled = true; };
  stop = early;
  await findVoice();
  if (cancelled) return false;
  const rate = getVoice().rate;
  return new Promise((done) => {
    let over = false;
    const end = (ok: boolean) => { if (over) return; over = true; clearTimeout(guard); if (stop === cancel) stop = null; done(ok); };
    const cancel = () => end(false);
    stop = cancel;
    // محركات كلام كتير بتنسى تبلّغ إنها خلصت
    const guard = setTimeout(() => { Speech.stop().catch(() => {}); end(true); }, 6000 + (text.length * 190) / rate);
    try { Speech.speak(text, { language: 'ar', voice, rate, onDone: () => end(true), onStopped: () => end(false), onError: () => end(false) }); } catch { end(false); }
  });
}
export function hush() { const s = stop; stop = null; s?.(); Speech.stop().catch(() => {}); }
export const openTts = () => { if (Platform.OS === 'android') IntentLauncher.startActivityAsync('com.android.settings.TTS_SETTINGS').catch(() => {}); };
