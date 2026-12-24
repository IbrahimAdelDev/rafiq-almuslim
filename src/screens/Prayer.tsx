import * as IntentLauncher from 'expo-intent-launcher';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Linking, Platform, Pressable, Switch, Text, View } from 'react-native';
import { alarmStatus, askAlarms, syncAlarms, testAlarm, type AlarmStatus } from '../alarms';
import { locate } from '../location';
import { alarmOn, asrFactor, fmt, getPlace, getSettings, methodId, METHODS, NAMES, ORDER, saveSettings, SALAH, upcoming, type MethodId, type Settings } from '../prayer';
import type { PrayerKey } from '../solar';
import { pad } from '../store';
import { F, useTheme } from '../theme';
import { Btn, Card, s, T } from '../ui';
import { pinWidget, updateWidget } from '../widget';

const PRIVACY = [
  'التطبيق لا يحتوي على إعلانات أو تتبّع أو حسابات، ولا يرسل بياناتك إلى أي خادم تابع لنا.',
  'الموقع: يُستخدم أثناء فتح التطبيق فقط لحساب مواقيت الصلاة، ويُحفظ على جهازك. لعرض اسم مدينتك، يحوّل نظام الهاتف الإحداثيات إلى اسم عن طريق خدمته (مثل خدمات Google).',
  'المهام وعدّاد الأذكار والإعدادات محفوظة على جهازك، وقد يشملها النسخ الاحتياطي للهاتف إذا كنت مفعّله. حذف التطبيق يحذفها من الجهاز.',
];
const ANDROID = Platform.OS === 'android';

export default function Prayer({ active, rev, banner }: { active: boolean; rev: number; banner: (m: string) => void }) {
  const t = useTheme();
  const [now, setNow] = useState(() => new Date());
  const [set, setSet] = useState<Settings>(getSettings);
  const [place, setPlace] = useState(getPlace);
  const [st, setSt] = useState<AlarmStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [open, setOpen] = useState(false);
  const [privacy, setPrivacy] = useState(false);

  const check = useCallback(() => { alarmStatus().then(setSt).catch(() => {}); }, []);
  useEffect(() => { setPlace(getPlace()); }, [rev]);
  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (x) => { if (x === 'active') { setNow(new Date()); check(); } });
    return () => sub.remove();
  }, [check]);
  useEffect(() => {
    if (!active) return;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, [active]);

  const minute = Math.floor(now.getTime() / 1000);
  const u = useMemo(() => upcoming(now, set, place), [minute, set, place]);
  const left = Math.max(0, Math.ceil((u.at.getTime() - now.getTime()) / 1000));

  const change = (p: Partial<Settings>) => {
    const n = { ...set, ...p };
    setSet(n); saveSettings(n); syncAlarms(); updateWidget();
  };
  const offset = (k: PrayerKey, d: number) => {
    const v = Math.max(-30, Math.min(30, (set.offsets[k] ?? 0) + d));
    change({ offsets: { ...set.offsets, [k]: v } });
  };
  const relocate = async () => {
    setBusy(true); setNote('');
    const r = await locate();
    setBusy(false);
    if (!r.ok) { setNote(r.error ?? ''); return; }
    setPlace(getPlace()); syncAlarms(); updateWidget(); banner('📍 تم تحديث موقعك');
  };
  const enable = async () => {
    setNote('');
    if (st && !st.notifications && !st.canAsk) { Linking.openSettings(); return; }
    const r = await askAlarms(); setSt(r);
    if (!r.notifications) setNote('الإشعارات محظورة. افتح إعدادات التطبيق واسمح بها عشان المنبه يشتغل.');
    else if (r.exact) banner('✅ تم تفعيل منبه الصلاة');
  };
  const ready = !!st?.notifications && st.exact;

  return (
    <>
      <Card>
        <T mut>الصلاة القادمة</T>
        <Text style={[s.big, { color: t.tx }]}>{NAMES[u.key]}</Text>
        <Text style={[s.big, { color: t.pri, fontSize: 30, lineHeight: 46, writingDirection: 'ltr' }]}>{`${pad(Math.floor(left / 3600))}:${pad(Math.floor(left / 60) % 60)}:${pad(left % 60)}`}</Text>
      </Card>

      <Card>
        {u.tomorrow ? <T mut style={{ marginBottom: 4 }}>مواقيت الغد</T> : null}
        {ORDER.map((k, i) => {
          const c = k === u.key ? t.pri : t.tx, f = k === u.key ? F.bold : F.reg;
          return (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, paddingHorizontal: 4, borderBottomWidth: i < 5 ? 1 : 0, borderColor: t.bd }}>
              <Text style={{ fontFamily: f, fontSize: 17, color: c }}>{NAMES[k]}</Text>
              <Text style={{ fontFamily: f, fontSize: 17, color: c, fontVariant: ['tabular-nums'] }}>{fmt(u.times[k], set.h12)}</Text>
            </View>
          );
        })}
      </Card>
      <T mut>{`📍 ${place.name} · ${METHODS[methodId(set, place)].name}`}</T>

      <View style={[s.row, { marginTop: 10 }]}>
        <Btn pri={!ready} title={ready ? '✅ المنبه مفعّل' : '🔔 تفعيل المنبه'} onPress={enable} />
        <Btn title={busy ? 'جارٍ التحديد…' : '📍 تحديث موقعي'} disabled={busy} onPress={relocate} />
      </View>
      {ANDROID ? (
        <View style={[s.row, { marginTop: 8 }]}>
          <Btn title="📱 إضافة الودجت" onPress={async () => {
            const ok = await pinWidget().catch(() => false);
            if (!ok) setNote('اضغط ضغطة طويلة على الشاشة الرئيسية ← الأدوات (Widgets) ← رفيق المسلم، واسحبها للشاشة.');
          }} />
          <Btn title="⚙️ الإعدادات" on={open} onPress={() => setOpen(!open)} />
        </View>
      ) : <Btn title="⚙️ الإعدادات" on={open} solo style={{ marginTop: 8 }} onPress={() => setOpen(!open)} />}
      {note ? <T mut style={{ marginTop: 8, color: t.warn }}>{note}</T> : null}

      {open ? (
        <View style={{ marginTop: 12 }}>
          <Card>
            <T style={{ fontFamily: F.bold, color: t.pri }}>المنبه لكل صلاة</T>
            {SALAH.map((k) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }}>
                <T style={{ fontSize: 16 }}>{NAMES[k]}</T>
                <Switch accessibilityLabel={`منبه ${NAMES[k]}`} value={alarmOn(set, k)} trackColor={{ true: t.pri, false: t.bd }} thumbColor="#ffffff" onValueChange={(v) => change({ alarms: { ...set.alarms, [k]: v } })} />
              </View>
            ))}
            <Btn title="🔊 جرّب المنبه (بعد 10 ثواني)" solo style={{ marginTop: 8 }} onPress={async () => {
              if (!st?.notifications) { enable(); return; }
              await testAlarm(); banner('اقفل الشاشة واستنى 10 ثواني…');
            }} />
            {ANDROID ? (
              <>
                <Btn title="🔋 إلغاء توفير البطارية للتطبيق" solo style={{ marginTop: 8 }} onPress={() => {
                  IntentLauncher.startActivityAsync('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() => Linking.openSettings());
                }} />
                <T mut style={{ marginTop: 6 }}>مهم في شاومي وأوبو وريلمي وهواوي وسامسونج: اختار «بدون قيود»، وفعّل «التشغيل التلقائي» من إعدادات التطبيق.</T>
              </>
            ) : null}
          </Card>
          <Card>
            <T style={{ fontFamily: F.bold, color: t.pri }}>تعديل يدوي بالدقائق</T>
            <T style={{ color: t.mut, fontSize: 12.5, marginBottom: 4 }}>لو مسجدك بيأذّن بفرق دقيقة أو اتنين.</T>
            {ORDER.map((k) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
                <T style={{ flex: 1, fontSize: 16 }}>{NAMES[k]}</T>
                <Step label={`تأخير ${NAMES[k]} دقيقة`} x="+" onPress={() => offset(k, 1)} />
                <Text style={{ width: 40, textAlign: 'center', fontFamily: F.bold, color: t.tx, writingDirection: 'ltr' }}>{(set.offsets[k] ?? 0) > 0 ? `+${set.offsets[k]}` : String(set.offsets[k] ?? 0)}</Text>
                <Step label={`تقديم ${NAMES[k]} دقيقة`} x="−" onPress={() => offset(k, -1)} />
              </View>
            ))}
          </Card>
          <Card>
            <T style={{ fontFamily: F.bold, color: t.pri, marginBottom: 6 }}>طريقة الحساب</T>
            <Btn solo title="تلقائي حسب الدولة" on={set.method === 'auto'} style={{ marginBottom: 6 }} onPress={() => change({ method: 'auto' })} />
            {(Object.keys(METHODS) as MethodId[]).map((m) => (
              <Btn key={m} title={METHODS[m].name} on={set.method === m} solo style={{ marginBottom: 6 }} onPress={() => change({ method: m })} />
            ))}
            <T style={{ fontFamily: F.bold, color: t.pri, marginVertical: 6 }}>العصر</T>
            <View style={s.row}>
              <Btn title="الجمهور" on={asrFactor(set, place) === 1} onPress={() => change({ asr: 1 })} />
              <Btn title="الحنفي" on={asrFactor(set, place) === 2} onPress={() => change({ asr: 2 })} />
            </View>
            <T style={{ fontFamily: F.bold, color: t.pri, marginVertical: 6 }}>شكل الوقت</T>
            <View style={s.row}>
              <Btn title="24 ساعة" on={!set.h12} onPress={() => change({ h12: false })} />
              <Btn title="12 ساعة" on={set.h12} onPress={() => change({ h12: true })} />
            </View>
          </Card>
        </View>
      ) : null}

      <Pressable accessibilityRole="button" accessibilityState={{ expanded: privacy }} onPress={() => setPrivacy(!privacy)} style={{ marginTop: 14, paddingVertical: 8 }}>
        <T mut style={{ textDecorationLine: 'underline' }}>سياسة الخصوصية</T>
      </Pressable>
      {privacy ? <Card>{PRIVACY.map((x) => <T key={x} style={{ fontSize: 13.5, lineHeight: 25, marginBottom: 6 }}>{x}</T>)}</Card> : null}

      <View style={{ marginTop: 12, alignItems: 'flex-start' }}>
        <Text style={{ fontFamily: F.reg, fontSize: 11, color: t.mut }}>Project initiated & engineered by</Text>
        <Text accessibilityRole="link" onPress={() => Linking.openURL('https://www.linkedin.com/in/ibrahimadeldev')} style={{ fontFamily: F.semi, fontSize: 13, color: t.tx }}>Ibrahim Adel Elkerdawy</Text>
        <Text style={{ fontFamily: F.reg, fontSize: 11, color: t.mut }}>Project Lead · Backend Developer · Web Developer</Text>
      </View>
    </>
  );
}

function Step({ x, label, onPress }: { x: string; label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: t.bd, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.bold, fontSize: 18, color: t.pri }}>{x}</Text>
    </Pressable>
  );
}
