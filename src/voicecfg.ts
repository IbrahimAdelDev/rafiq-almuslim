import type { ReciterId } from './hifz';
import { native } from './native';
import * as store from './store';

export interface VoiceCfg {
  on: boolean;
  /** الكلام بصيغة المؤنث */
  fem: boolean;
  /** القارئ يقف بعد كل جزء عشان المستمع يقول وراه */
  repeat: boolean;
  /** مدة الوقفة بالثواني، أو auto = قد طول الجزء */
  gap: number | 'auto';
  /** الآية الطويلة تتقسم عند وقفات القارئ */
  split: boolean;
  reciter: ReciterId;
  /** سرعة صوت الموبايل */
  rate: number;
  /** آخر مكان في القرآن: الآية الجاية، ونهاية الجزء المطلوب */
  stop: { i: number; to: number } | null;
  /** تلاوات متجهزة من غير نت، ومش بتتمسح تلقائيًا: husary/036 */
  keep: string[];
  seen: boolean;
}
const NONE: VoiceCfg = { on: false, fem: true, repeat: true, gap: 2, split: true, reciter: 'husary', rate: 0.85, stop: null, keep: [], seen: false };
export const getVoice = (): VoiceCfg => ({ ...NONE, ...store.get<Partial<VoiceCfg>>('voice', {}) });
export function setVoice(p: Partial<VoiceCfg>): VoiceCfg {
  const n = { ...getVoice(), ...p };
  store.set('voice', n);
  if ('on' in p) try { native?.setEasy(n.on); } catch { /* نسخة قديمة */ }
  return n;
}
