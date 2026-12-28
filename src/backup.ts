import { reloadAppAsync } from 'expo';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Alert } from 'react-native';
import { dayKey, get, set } from './store';

const KEYS = ['fin', 'gold', 'todos', 'settings', 'quranStop', 'quranLast', 'quranMarks', 'quranZoom', 'tafsirTab', 'pm_cfg', 'theme', 'remind', 'salah', 'wird', 'hifz', 'zakat', 'voice', 'listen'];
export async function exportBackup() {
  const data = Object.fromEntries(KEYS.map((k) => [k, get<unknown>(k, null)]).filter(([, v]) => v !== null));
  const f = new File(Paths.cache, `rafiq-almuslim-${dayKey()}.json`);
  if (f.exists) f.delete();
  f.create(); f.write(JSON.stringify({ app: 'rafiq-almuslim', v: 1, data }));
  await Sharing.shareAsync(f.uri, { mimeType: 'application/json', UTI: 'public.json' });
}
export async function importBackup() {
  const r = await File.pickFileAsync({});
  if (r.canceled || !r.result) return;
  const j = JSON.parse(await r.result.text());
  if (j?.app !== 'rafiq-almuslim' || typeof j.data !== 'object' || (j.data.fin && !Array.isArray(j.data.fin.tx))) throw new Error('bad file');
  Alert.alert('استرجاع النسخة؟', 'هتستبدل كل البيانات الحالية بالبيانات اللي في الملف.', [
    { text: 'إلغاء', style: 'cancel' },
    { text: 'استرجاع', style: 'destructive', onPress: async () => { for (const k of KEYS) if (k in j.data) await set(k, j.data[k]); await reloadAppAsync('backup restored'); } },
  ]);
}
