import * as IntentLauncher from 'expo-intent-launcher';
import React, { useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { alarmStatus, askAlarms, stopSound, syncAlarms, testAlarm } from '../alarms';
import { exportBackup, importBackup } from '../backup';
import { hijri } from '../hijri';
import { DownloadSimple, Minus, Plus, UploadSimple, Bell } from '../icons';
import { asrFactor, getPlace, getSettings, METHODS, methodId, NAMES, ORDER, saveSettings, type MethodId, type Settings as S } from '../prayer';
import { F, useTheme } from '../theme';
import { Btn, H, IconBtn, num, Seg, Sheet, T } from '../ui';
import { updateWidget } from '../widget';

const PRIVACY = [
  'التطبيق لا يحتوي على إعلانات أو تتبّع أو حسابات، ولا يرسل بياناتك إلى أي خادم تابع لنا.',
  'الموقع: يُستخدم أثناء فتح التطبيق فقط لحساب مواقيت الصلاة، ويُحفظ على جهازك. لعرض اسم محافظتك أو مدينتك، يحوّل نظام الهاتف الإحداثيات إلى اسم عن طريق خدمته (مثل خدمات Google أو Apple).',
  'الحسابات المالية والمهام والأذكار ومكان وقوفك في المصحف محفوظة على جهازك فقط، وقد يشملها النسخ الاحتياطي للهاتف إذا كنت مفعّله. حذف التطبيق يحذفها من الجهاز.',
];

function Step({ label, value, onChange }: { label: string; value: number; onChange: (d: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <T style={{ flex: 1 }}>{label}</T>
      <IconBtn icon={Plus} label={`زيادة ${label}`} onPress={() => onChange(1)} />
      <T style={[{ width: 36, textAlign: 'center', fontFamily: F.semi }, num]}>{value > 0 ? `+${value}` : String(value)}</T>
      <IconBtn icon={Minus} label={`إنقاص ${label}`} onPress={() => onChange(-1)} />
    </View>
  );
}

export default function Settings({ onClose, onChange, banner }: { onClose: () => void; onChange: () => void; banner: (m: string) => void }) {
  const t = useTheme(), place = getPlace();
  const [set, setSet] = useState(getSettings);
  const [methods, setMethods] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [msg, setMsg] = useState('');
  const change = (p: Partial<S>) => { const n = { ...set, ...p }; setSet(n); saveSettings(n); syncAlarms(); updateWidget(); onChange(); };
  const tryIt = async (k: 'Dhuhr' | 'Fajr') => {
    let s = await alarmStatus(); if (!s.notifications) s = await askAlarms();
    if (!s.notifications) { setMsg('اسمح بالإشعارات الأول من إعدادات الهاتف.'); return; }
    await stopSound(); await testAlarm(k); onClose(); banner('اقفل الشاشة واستنى 10 ثواني');
  };
  const h = { marginTop: 22, marginBottom: 8 };
  return (
    <Sheet title="الإعدادات" onClose={onClose}>
      <H style={{ marginBottom: 8 }}>صوت وقت الصلاة</H>
      <Seg value={set.sound} onChange={(k) => change({ sound: k })} items={[['adhan', 'الأذان'], ['bell', 'نغمة منبه']]} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn icon={Bell} title={set.sound === 'adhan' ? 'جرّب الأذان' : 'جرّب النغمة'} onPress={() => tryIt('Dhuhr')} />
        {set.sound === 'adhan' ? <Btn icon={Bell} title="جرّب أذان الفجر" onPress={() => tryIt('Fajr')} /> : null}
      </View>
      <T mut style={{ marginTop: 8 }}>هيشتغل بعد 10 ثواني حتى والشاشة مقفولة.</T>
      {msg ? <T style={{ color: t.warn, marginTop: 8 }}>{msg}</T> : null}
      {Platform.OS === 'android' ? (
        <>
          <Btn solo title="إلغاء توفير البطارية للتطبيق" style={{ marginTop: 8 }} onPress={() => { IntentLauncher.startActivityAsync('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() => Linking.openSettings()); }} />
          <T mut style={{ marginTop: 8 }}>مهم في شاومي وأوبو وريلمي وهواوي وسامسونج: اختار «بدون قيود»، وفعّل «التشغيل التلقائي».</T>
        </>
      ) : <T mut style={{ marginTop: 8 }}>على iPhone بيشتغل أول الأذان بس، لأن آبل بتسمح بـ 30 ثانية، وبيتأثر بالوضع الصامت.</T>}

      <H style={h}>شكل الوقت</H>
      <Seg value={set.h24 ? '24' : '12'} onChange={(k) => change({ h24: k === '24' })} items={[['12', '12 ساعة'], ['24', '24 ساعة']]} />
      <H style={h}>طريقة الحساب</H>
      <Btn solo title={`${set.method === 'auto' ? 'تلقائي: ' : ''}${METHODS[methodId(set, place)].name}`} onPress={() => setMethods(!methods)} />
      {methods ? (
        <View style={{ gap: 6, marginTop: 8 }}>
          <Btn solo small on={set.method === 'auto'} title="تلقائي حسب الدولة" onPress={() => change({ method: 'auto' })} />
          {(Object.keys(METHODS) as MethodId[]).map((m) => <Btn key={m} solo small on={set.method === m} title={METHODS[m].name} onPress={() => change({ method: m })} />)}
        </View>
      ) : null}
      <H style={h}>العصر</H>
      <Seg value={String(asrFactor(set, place)) as '1' | '2'} onChange={(k) => change({ asr: Number(k) as 1 | 2 })} items={[['1', 'الجمهور'], ['2', 'الحنفي']]} />
      <H style={h}>تعديل بالدقائق</H>
      <T mut>لو مسجدك بيأذّن بفرق دقيقة أو اتنين.</T>
      {ORDER.map((k) => <Step key={k} label={NAMES[k]} value={set.offsets[k] ?? 0} onChange={(d) => change({ offsets: { ...set.offsets, [k]: Math.max(-30, Math.min(30, (set.offsets[k] ?? 0) + d)) } })} />)}
      <H style={h}>التاريخ الهجري</H>
      <T mut>{`اليوم ${hijri(new Date(), set.hijri).text}. عدّله لو رؤية الهلال في بلدك مختلفة.`}</T>
      <Step label="تعديل بالأيام" value={set.hijri} onChange={(d) => change({ hijri: Math.max(-2, Math.min(2, set.hijri + d)) })} />

      <H style={h}>نسخة احتياطية</H>
      <T mut style={{ marginBottom: 8 }}>كل بياناتك على الجهاز ده بس. احفظ نسخة قبل ما تغيّر الموبايل أو تحذف التطبيق.</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn icon={UploadSimple} title="حفظ نسخة" onPress={() => { exportBackup().catch(() => banner('تعذّر حفظ النسخة')); }} />
        <Btn icon={DownloadSimple} title="استرجاع" onPress={() => { importBackup().catch(() => banner('الملف ده مش نسخة احتياطية سليمة')); }} />
      </View>

      <H style={h}>المصحف</H>
      <T mut>النص والخط من مجمع الملك فهد لطباعة المصحف الشريف، برواية حفص عن عاصم. لو لاحظت أي ملاحظة في العرض، بلّغنا فورًا.</T>
      <T mut style={{ marginTop: 8 }}>الأذان: تسجيل Adam-synagda (CC0). أذان الفجر: Besim Azemi، المركز الإسلامي في مالمو (CC BY 3.0)، مع ضبط الصوت. المصدر Wikimedia Commons.</T>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: privacy }} onPress={() => setPrivacy(!privacy)} style={{ minHeight: 48, justifyContent: 'center', marginTop: 14 }}><T style={{ color: t.pri, fontFamily: F.semi }}>سياسة الخصوصية</T></Pressable>
      {privacy ? PRIVACY.map((x) => <T key={x} mut style={{ marginBottom: 8 }}>{x}</T>) : null}
      <View style={{ marginTop: 14, borderTopWidth: 1, borderColor: t.hair, paddingTop: 14, alignItems: 'flex-start' }}>
        <Text style={{ fontFamily: F.reg, fontSize: 11.5, color: t.mut }}>Project initiated & engineered by</Text>
        <Text accessibilityRole="link" onPress={() => Linking.openURL('https://www.linkedin.com/in/ibrahimadeldev')} style={{ fontFamily: F.semi, fontSize: 14, lineHeight: 26, color: t.tx }}>Ibrahim Adel Elkerdawy</Text>
        <Text style={{ fontFamily: F.reg, fontSize: 11.5, color: t.mut }}>Project Lead · Backend Developer · Web Developer</Text>
      </View>
    </Sheet>
  );
}
