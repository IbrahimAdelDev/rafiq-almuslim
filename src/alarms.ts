import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { addDays, alarmOn, asrFactor, fmt, getPlace, getSettings, methodId, NAMES, SALAH, timesFor } from './prayer';
import type { PrayerKey } from './solar';
import * as store from './store';

// قناة أندرويد لا يتغير صوتها بعد إنشائها: لو غيّرت ملف الصوت غيّر رقم النسخة هنا
const CH_BELL = 'prayer-alarm-v1';
const CH_ADHAN = 'adhan-v1';
const CH_FAJR = 'adhan-fajr-v1';
const CH_TIMER = 'timer-v1';
const IOS = Platform.OS === 'ios';
/** أذان الفجر له تسجيل خاص فيه «الصلاة خير من النوم». iPhone لا يقبل صوت إشعار أطول من 30 ثانية. */
function voice(k: PrayerKey, sound: 'adhan' | 'bell') {
  if (sound === 'bell') return { ch: CH_BELL, file: 'prayer_alarm.wav' };
  if (k === 'Fajr') return { ch: CH_FAJR, file: IOS ? 'adhan_fajr_ios.wav' : 'adhan_fajr.ogg' };
  return { ch: CH_ADHAN, file: IOS ? 'adhan_ios.wav' : 'adhan.ogg' };
}
const PREFIX = 'pr-';
const HINT = Platform.OS === 'android' ? '\nاسحب الإشعار لإيقاف الصوت' : '';
/** iOS لا يقبل أكثر من 64 إشعارًا مجدولًا */
const DAYS = Platform.OS === 'ios' ? 12 : 30;

export async function setupNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  if (Platform.OS !== 'android') return;
  for (const [id, name, sound] of [[CH_ADHAN, 'الأذان', 'adhan.ogg'], [CH_FAJR, 'أذان الفجر', 'adhan_fajr.ogg'], [CH_BELL, 'منبه الصلاة', 'prayer_alarm.wav']] as const) {
    await Notifications.setNotificationChannelAsync(id, {
      name,
      importance: Notifications.AndroidImportance.MAX,
      sound,
      // صوت "منبه" وليس "إشعار": يشتغل بمستوى صوت المنبه حتى لو الهاتف صامت
      audioAttributes: { usage: Notifications.AndroidAudioUsage.ALARM, contentType: Notifications.AndroidAudioContentType.SONIFICATION },
      vibrationPattern: [0, 600, 300, 600, 300, 600],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }
  await Notifications.setNotificationChannelAsync(CH_TIMER, { name: 'مؤقت بومودورو', importance: Notifications.AndroidImportance.HIGH, sound: 'default', vibrationPattern: [0, 400, 150, 400] });
}

export interface AlarmStatus { notifications: boolean; exact: boolean; canAsk: boolean }
export async function alarmStatus(): Promise<AlarmStatus> {
  const p = await Notifications.getPermissionsAsync();
  let exact = true;
  if (Platform.OS === 'android') { try { exact = (await Notifications.getExactAlarmPermissionsAsync()).granted; } catch { exact = false; } }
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
/** يجدول منبهات الأيام القادمة. لا يعيد جدولة الموجود إلا لو الإعدادات أو المكان اتغيروا. */
export function syncAlarms(force = false): Promise<void> {
  const run = queue.then(() => doSync(force));
  queue = run.catch(() => {});
  return run.catch(() => {});
}
async function doSync(force: boolean) {
  const st = await alarmStatus();
  if (!st.notifications) return;
  const s = getSettings(), p = getPlace();
  const sig = JSON.stringify([s.sound, CH_ADHAN, CH_FAJR, CH_BELL, p.lat, p.lng, methodId(s, p), asrFactor(s, p), s.offsets, s.alarms, s.h24, st.exact]);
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
      const v = voice(k, s.sound);
      await Notifications.scheduleNotificationAsync({
        identifier: id,
        content: {
          title: `حان الآن موعد صلاة ${NAMES[k]}`,
          body: `${fmt(times[k], s.h24)}، حيّ على الصلاة${HINT}`,
          sound: v.file, priority: Notifications.AndroidNotificationPriority.MAX, interruptionLevel: 'timeSensitive', data: { prayer: k },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: times[k], channelId: v.ch, delivery: 'alarmClock' },
      });
    }
  }
  await store.set('alarmSig', sig);
}

/** تجربة بعد 10 ثواني بنفس الصوت المختار */
export function testAlarm(k: PrayerKey = 'Dhuhr') {
  const v = voice(k, getSettings().sound);
  return Notifications.scheduleNotificationAsync({
    identifier: 'test-alarm',
    content: { title: `تجربة ${k === 'Fajr' ? 'أذان الفجر' : 'صوت الصلاة'}`, body: `لو سمعت الصوت يبقى المنبه شغال${HINT}`, sound: v.file, priority: Notifications.AndroidNotificationPriority.MAX, data: { test: true } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(Date.now() + 10000), channelId: v.ch, delivery: 'alarmClock' },
  });
}
/** إلغاء الإشعار يوقف الأذان فورًا */
export const stopSound = () => Notifications.dismissAllNotificationsAsync().catch(() => {});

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
