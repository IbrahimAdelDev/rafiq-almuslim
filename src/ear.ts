import { requireOptionalNativeModule } from 'expo';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { Platform } from 'react-native';

/** سماع أمر واحد بخدمة التعرف على الكلام اللي في الموبايل (modules/voice-command)، أندرويد بس */
interface Native { available(): boolean; listen(language: string, offline: boolean): Promise<{ words: string[]; error: number }>; cancel(): void }
const ear = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('VoiceCommand') : null;

export const canHear = () => { try { return ear?.available() ?? false; } catch { return false; } };
export const askMic = async () => { try { return (await requestRecordingPermissionsAsync()).granted; } catch { return false; } };
/** net = مفيش نت أو اللغة مش متاحة، quiet = ماتقالش حاجة، mic = مفيش إذن، off = اتلغى */
export type Heard = { words: string[] } | { fail: 'net' | 'quiet' | 'mic' | 'off' | 'busy' };
let offlineUntil = 0;
export async function hear(): Promise<Heard> {
  if (!ear) return { fail: 'busy' };
  const offline = Date.now() < offlineUntil;
  try {
    const r = await ear.listen('ar-EG', offline);
    if (r.words.length) return { words: r.words };
    if (r.error === 9) return { fail: 'mic' };
    if (r.error === 6 || r.error === 7) return { fail: 'quiet' };
    if (r.error === 5) return { fail: 'off' };
    if ([1, 2, 4, 11, 12, 13, 14].includes(r.error)) {
      // من غير نت نجرّب التعرف اللي على الموبايل نفسه، ولو مش متاح نرجع للنت المرة اللي بعدها
      offlineUntil = offline ? 0 : Date.now() + 5 * 60000;
      return { fail: offline ? 'net' : 'busy' };
    }
    return { fail: 'busy' };
  } catch { return { fail: 'busy' }; }
}
export const deaf = () => { try { ear?.cancel(); } catch { /* مش شغال */ } };
