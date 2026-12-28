import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { native } from './native';
import { addDays, alarmOn, asrFactor, fmt, getPlace, getSettings, methodId, NAMES, SALAH, timesFor, volumeOf, type Settings } from './prayer';
import type { PrayerKey } from './solar';
import * as store from './store';
import { VOICES } from './voices';
import { comingAlarms, comingNotes } from './worship';

/**
 * أندرويد: الأذان بيشتغل من خدمة خاصة بالتطبيق (AdhanService) بصوت المنبه وبشاشة إيقاف.
 * iPhone: إشعار بصوت لحد 30 ثانية، وده أقصى اللي آبل بتسمح بيه للإشعارات.
 */
const ANDROID = Platform.OS === 'android';
const CH_TIMER = 'timer-v1';
const PREFIX = 'pr-';
const CH_NOTE = 'reminders-v1';
const NOTE = 'rm-';
/** iOS لا يقبل أكثر من 64 إشعارًا مجدولًا: 8 أيام أذان، والباقي لأقرب التذكيرات */
const DAYS = ANDROID ? 30 : 8;
const NOTES = ANDROID ? 90 : 19;

/** أذان الفجر له تسجيل خاص فيه «الصلاة خير من النوم» */
export function soundFor(k: PrayerKey, s: Settings): string {
  if (s.sound === 'bell') return 'bell';
  if (k === 'Fajr') return ANDROID && s.ownFajr ? s.ownFajr.uri : 'fajr';
  if (s.voice === 'custom') return ANDROID && s.own ? s.own.uri : 'qatami';
  return VOICES.some((v) => v.id === s.voice) ? s.voice : 'qatami';
}
const item = (k: PrayerKey, at: number, s: Settings, title = `حان الآن موعد صلاة ${NAMES[k]}`, body = `${fmt(new Date(at), s.h24)}، حيّ على الصلاة`) => ({ at, name: NAMES[k], title, body, sound: soundFor(k, s), volume: s.loud ? volumeOf(s, k) : 0 });

const EXTRA = {
  qiyam: { name: 'قيام الليل', title: 'قيام الليل', body: 'قم ولو بركعتين' },
  suhoor: { name: 'السحور', title: 'وقت السحور', body: 'تسحّروا فإن في السحور بركة' },
};
/** منبهات بنغمة المنبه، وبنفس شاشة الإيقاف */
const extras = (s: Settings) => comingAlarms(DAYS).map((a) => ({ at: a.at, k: a.k, ...EXTRA[a.k], sound: 'bell', volume: s.loud ? s.volume : 0 }));

export async function setupNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  if (!ANDROID) return;
  await Notifications.setNotificationChannelAsync(CH_TIMER, { name: 'مؤقت بومودورو', importance: Notifications.AndroidImportance.HIGH, sound: 'default', vibrationPattern: [0, 400, 150, 400] });
  // هادية: بتظهر من غير صوت ولا اهتزاز
  await Notifications.setNotificationChannelAsync(CH_NOTE, { name: 'التذكيرات (أذكار وورد وصيام)', importance: Notifications.AndroidImportance.DEFAULT, sound: null, enableVibrate: false });
  // منبهات وقنوات النسخة القديمة: لازم تتلغي عشان الأذان ما يشتغلش مرتين
  if (!store.get('oldAlarmsGone', false)) {
    for (const n of await Notifications.getAllScheduledNotificationsAsync()) if (n.identifier.startsWith(PREFIX)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
    for (const c of ['prayer-alarm-v1', 'adhan-v1', 'adhan-fajr-v1']) await Notifications.deleteNotificationChannelAsync(c).catch(() => {});
    await store.set('oldAlarmsGone', true);
  }
}

export interface AlarmStatus { notifications: boolean; exact: boolean; canAsk: boolean }
export async function alarmStatus(): Promise<AlarmStatus> {
  const p = await Notifications.getPermissionsAsync();
  let exact = true;
  if (ANDROID) { try { exact = (await Notifications.getExactAlarmPermissionsAsync()).granted; } catch { exact = false; } }
  return { notifications: p.granted, exact, canAsk: p.canAskAgain };
}
export async function askAlarms(): Promise<AlarmStatus> {
  await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  const s = await alarmStatus();
  if (s.notifications && !s.exact) { try { await Notifications.requestExactAlarmPermissionsAsync(); } catch { /* المستخدم رجع من غير ما يوافق */ } }
  const after = await alarmStatus();
  await syncAlarms(true);
  return after;
}

let queue: Promise<unknown> = Promise.resolve();
/** يجدول منبهات الأيام القادمة */
export function syncAlarms(force = false): Promise<void> {
  const run = queue.then(async () => { await (ANDROID ? syncAndroid() : syncIos(force)); await syncNotes(); });
  queue = run.catch(() => {});
  return run.catch(() => {});
}
async function syncAndroid() {
  if (!native) return;
  const s = getSettings(), p = getPlace(), now = Date.now(), items = [];
  for (let n = 0; n < DAYS; n++) {
    const t = timesFor(addDays(new Date(now), n), s, p);
    for (const k of SALAH) if (alarmOn(s, k) && t[k].getTime() > now + 1000) items.push(item(k, t[k].getTime(), s));
  }
  for (const { k: _, ...x } of extras(s)) items.push(x);
  native.setAlarms(JSON.stringify({ items }));
}
/** التذكيرات الهادية: نشيل اللي اتغيّر ونضيف الناقص بس */
async function syncNotes() {
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  const sum = (x: string) => { let h = 0; for (let i = 0; i < x.length; i++) h = (h * 31 + x.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const want = new Map(comingNotes(ANDROID ? 10 : 8).slice(0, NOTES).map((n) => [`${NOTE}${n.id}-${sum(n.title + n.body)}`, n]));
  const have = new Set((await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier).filter((i) => i.startsWith(NOTE)));
  for (const i of have) if (!want.has(i)) await Notifications.cancelScheduledNotificationAsync(i);
  for (const [i, n] of want) {
    if (have.has(i)) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: i, content: { title: n.title, body: n.body, data: { go: n.go } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(n.at), channelId: CH_NOTE },
    });
  }
}
async function syncIos(force: boolean) {
  if (!(await alarmStatus()).notifications) return;
  const s = getSettings(), p = getPlace();
  const sig = JSON.stringify(['v4', DAYS, s.sound, s.voice, p.lat, p.lng, methodId(s, p), asrFactor(s, p), s.offsets, s.alarms, s.h24]);
  let have = new Set((await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier).filter((i) => i.startsWith(PREFIX)));
  if (force || store.get('alarmSig', '') !== sig) {
    await Promise.all([...have].map((i) => Notifications.cancelScheduledNotificationAsync(i)));
    have = new Set();
  }
  const now = new Date();
  for (let n = 0; n < DAYS; n++) {
    const day = addDays(now, n), times = timesFor(day, s, p);
    for (const k of SALAH) {
      const id = `${PREFIX}${store.dayKey(day)}-${k}`;
      if (!alarmOn(s, k) || have.has(id) || times[k].getTime() < now.getTime() + 3000) continue;
      const x = item(k, times[k].getTime(), s);
      await Notifications.scheduleNotificationAsync({
        identifier: id,
        content: { title: x.title, body: x.body, sound: `ios_${x.sound}.caf`, interruptionLevel: 'timeSensitive', data: { prayer: k } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: times[k] },
      });
    }
  }
  const want = extras(s).filter((x) => x.at > now.getTime() + 3000).slice(0, 3), id = (x: { k: string; at: number }) => `ex-${x.k}-${x.at}`, ids = want.map(id);
  for (const n of await Notifications.getAllScheduledNotificationsAsync()) if (n.identifier.startsWith('ex-') && !ids.includes(n.identifier)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  for (const x of want) await Notifications.scheduleNotificationAsync({ identifier: id(x), content: { title: x.title, body: x.body, sound: 'ios_bell.caf', interruptionLevel: 'timeSensitive', data: { test: true } }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(x.at) } });
  await store.set('alarmSig', sig);
}

/** تجربة بنفس الصوت والمستوى المختار، بعد 10 ثواني أو حسب المطلوب */
export async function testAlarm(k: PrayerKey = 'Dhuhr', delay = 10000) {
  const s = getSettings(), at = Date.now() + delay, x = item(k, at, s, `تجربة ${k === 'Fajr' ? 'أذان الفجر' : 'صوت الصلاة'}`, 'لو سمعت الصوت يبقى المنبه شغال');
  if (ANDROID) { native?.testAlarm(JSON.stringify(x)); return; }
  await Notifications.scheduleNotificationAsync({
    identifier: 'test-alarm', content: { title: x.title, body: x.body, sound: `ios_${x.sound}.caf`, data: { test: true } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at) },
  });
}
export function stopSound(): Promise<void> {
  if (ANDROID) { try { native?.stopAdhan(); } catch { /* مفيش أذان شغال */ } return Promise.resolve(); }
  return Notifications.dismissAllNotificationsAsync().catch(() => {});
}
/** سماع التسجيل قبل اختياره، بمستوى صوت الوسائط */
export async function preview(sound: string): Promise<boolean> {
  if (ANDROID) return native?.preview(sound) ?? false;
  await stopPreview();
  await Notifications.scheduleNotificationAsync({ identifier: 'preview', content: { title: 'معاينة الأذان', sound: `ios_${sound}.caf` }, trigger: null });
  return true;
}
export async function stopPreview() {
  if (ANDROID) native?.stopPreview(); else await Notifications.dismissNotificationAsync('preview').catch(() => {});
}

export async function scheduleTimer(at: number, title: string) {
  try {
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    await Notifications.scheduleNotificationAsync({
      identifier: 'pomodoro', content: { title, sound: 'default', data: { timer: true } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: CH_TIMER },
    });
  } catch { /* العداد داخل التطبيق شغال في كل الأحوال */ }
}
export const cancelTimer = () => Notifications.cancelScheduledNotificationAsync('pomodoro').catch(() => {});
