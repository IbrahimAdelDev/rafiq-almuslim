import AsyncStorage from '@react-native-async-storage/async-storage';

/** تخزين محلي بنسخة في الذاكرة عشان القراءة تبقى فورية زي localStorage */
const cache = new Map<string, unknown>();
let ready: Promise<void> | null = null;

export function hydrate(): Promise<void> {
  ready ??= (async () => {
    try {
      const keys = await AsyncStorage.getAllKeys();
      for (const [k, v] of await AsyncStorage.multiGet(keys)) {
        if (v == null || cache.has(k)) continue;
        try { cache.set(k, JSON.parse(v)); } catch { /* قيمة تالفة: نتجاهلها */ }
      }
    } catch { /* نكمل بالقيم الافتراضية */ }
  })();
  return ready;
}
export const get = <T,>(k: string, d: T): T => (cache.has(k) ? (cache.get(k) as T) : d);
export function set(k: string, v: unknown): Promise<void> {
  cache.set(k, v);
  return AsyncStorage.setItem(k, JSON.stringify(v)).catch(() => {});
}
/** حذف عدّادات الأيام القديمة */
export function dropOld(prefixes: string[], keepSuffix: string) {
  const old = [...cache.keys()].filter((k) => prefixes.some((p) => k.startsWith(p)) && !k.endsWith(keepSuffix));
  if (!old.length) return;
  old.forEach((k) => cache.delete(k));
  AsyncStorage.multiRemove(old).catch(() => {});
}
export const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
