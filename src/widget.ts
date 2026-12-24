import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { hijri } from './hijri';
import { addDays, getPlace, getSettings, ORDER, timesFor } from './prayer';
import { dayKey } from './store';

export type WidgetKind = 'Small' | 'Strip' | 'Medium' | 'Large';
const native = Platform.OS === 'android' ? requireOptionalNativeModule<{ setData(json: string): void; pin(kind: string): boolean }>('WidgetRefresh') : null;
export const canPin = !!native;

/** نبعت للودجت مواقيت 60 يوم، فيفضل شغال لوحده بدون فتح التطبيق وبدون إنترنت */
export async function updateWidget() {
  if (!native) return;
  const s = getSettings(), p = getPlace(), now = new Date();
  const days = Array.from({ length: 61 }, (_, i) => {
    const d = addDays(now, i - 1), t = timesFor(d, s, p);
    return { d: dayKey(d), t: ORDER.map((k) => t[k].getTime()), h: hijri(d, s.hijri).text };
  });
  try { native.setData(JSON.stringify({ place: p.name, days })); } catch { /* لا يوجد ودجت */ }
}
export function pinWidget(kind: WidgetKind): boolean { try { return native?.pin(kind) ?? false; } catch { return false; } }
