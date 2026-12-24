import * as Auth from 'expo-local-authentication';
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';
import * as Secure from 'expo-secure-store';
import * as store from './store';

/**
 * ديوان السر: البيانات متشفّرة على الجهاز (AES-256-GCM)، والمفتاح في الخزنة الآمنة للهاتف
 * (Android Keystore / iOS Keychain). مش بتدخل في النسخة الاحتياطية العادية ومش بتتبعت لأي مكان.
 */
export interface Deed { id: string; kind: string; text: string; date: string }
export interface Secret { id: string; t: string; d: boolean }
export interface Vault { deeds: Deed[]; tasks: Secret[] }
const EMPTY: Vault = { deeds: [], tasks: [] };
const DATA = 'diwan', KEY = 'diwan-key', OPT = { keychainAccessible: Secure.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export const hasLock = async () => (await Auth.getEnrolledLevelAsync()) !== Auth.SecurityLevel.NONE;
/** بصمة أو وجه، ولو مش متاحين يطلب رمز أو نقش الهاتف */
export const askOwner = async () => (await Auth.authenticateAsync({ promptMessage: 'افتح ديوان السر', cancelLabel: 'إلغاء', fallbackLabel: 'رمز الهاتف', disableDeviceFallback: false })).success;

/** JSON بحروف ASCII فقط (\\uXXXX)، فكل حرف بايت واحد */
const toBytes = (v: Vault) => Uint8Array.from(JSON.stringify(v).replace(/[^\x00-\x7f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`), (c) => c.charCodeAt(0));
const fromBytes = (b: Uint8Array): Vault => { let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096)); return JSON.parse(s); };

async function key(create: boolean): Promise<AESEncryptionKey | null> {
  const saved = await Secure.getItemAsync(KEY, OPT);
  if (saved) return AESEncryptionKey.import(saved, 'base64');
  if (!create) return null;
  const k = await AESEncryptionKey.generate();
  await Secure.setItemAsync(KEY, await k.encoded('base64'), OPT);
  return k;
}
/** يرجّع null لو البيانات موجودة ومفتاحها مش على الجهاز ده */
export async function openVault(): Promise<Vault | null> {
  const box = store.get<string | null>(DATA, null);
  if (!box) return { ...EMPTY };
  const k = await key(false);
  if (!k) return null;
  const bytes = await aesDecryptAsync(AESSealedData.fromCombined(box), k);
  return { ...EMPTY, ...fromBytes(bytes) };
}
let queue: Promise<unknown> = Promise.resolve();
export function saveVault(v: Vault): Promise<void> {
  const run = queue.then(async () => {
    const k = await key(!store.get<string | null>(DATA, null));
    if (!k) throw new Error('no key');
    const sealed = await aesEncryptAsync(toBytes(v), k);
    await store.set(DATA, await sealed.combined('base64'));
  });
  queue = run.catch(() => {});
  return run;
}
/** بداية من جديد لما المفتاح القديم مش موجود */
export async function resetVault() { await Secure.deleteItemAsync(KEY, OPT).catch(() => {}); await store.set(DATA, null); }
