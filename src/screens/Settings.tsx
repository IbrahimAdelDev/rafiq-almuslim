import * as IntentLauncher from 'expo-intent-launcher';
import { Directory, File, Paths } from 'expo-file-system';
import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { alarmStatus, askAlarms, preview, stopPreview, stopSound, syncAlarms, testAlarm } from '../alarms';
import { exportBackup, importBackup } from '../backup';
import { hijri } from '../hijri';
import { Bell, CaretLeft, DownloadSimple, FolderOpen, Microphone, Minus, Play, Plus, SpeakerHigh, Stop, UploadSimple, X } from '../icons';
import { native } from '../native';
import { asrFactor, getPlace, getSettings, METHODS, methodId, NAMES, ORDER, SALAH, saveSettings, volumeOf, type MethodId, type Settings as S } from '../prayer';
import type { PrayerKey } from '../solar';
import { F, useTheme } from '../theme';
import { Bar, Btn, H, IconBtn, num, Seg, Sheet, T } from '../ui';
import { VOICES } from '../voices';
import { updateWidget } from '../widget';

const ANDROID = Platform.OS === 'android', PKG = 'com.ibrahimadel.rafiqalmuslim';
const VERSION: string = require('../../app.json').expo.version;
const is64 = () => { try { return native?.is64Bit() ?? true; } catch { return true; } };
const perms = () => ({ over: native?.canOverlay() ?? true, full: native?.canFullScreen() ?? true });

const PRIVACY = [
  'التطبيق لا يحتوي على إعلانات أو تتبّع أو حسابات، ولا يرسل بياناتك إلى أي خادم تابع لنا.',
  'الموقع: يُستخدم أثناء فتح التطبيق فقط لحساب مواقيت الصلاة، ويُحفظ على جهازك. لعرض اسم محافظتك أو مدينتك، يحوّل نظام الهاتف الإحداثيات إلى اسم عن طريق خدمته (مثل خدمات Google أو Apple).',
  'سعر الذهب: لما تفتح الحسابات والنت شغال، التطبيق بيطلب سعر الذهب وسعر الدولار من gold-api.com وopen.er-api.com. الطلب مفيهوش أي بيانات عنك أو عن حساباتك، بس الموقعين بيشوفوا عنوان IP زي أي موقع.',
  'ديوان السر: متشفّر على جهازك، وبيتفتح ببصمتك أو رمز الهاتف. أي حد يعرف رمز موبايلك يقدر يفتحه. مش بيدخل في النسخة الاحتياطية من التطبيق.',
  'الحفظ: المايك بيشتغل وقت التسميع بس، وتسجيلك بيفضل على جهازك، ومش بيطلع منه إلا لو إنت ضغطت «ابعت التسجيل». وبيتمسح تلقائيًا حسب المدة اللي تختارها.',
  'التسميع المباشر: التعرف على الكلمات بيحصل على موبايلك نفسه، وصوتك مش بيتبعت لأي حد. أول مرة بس بينزّل ملف السمع من tilawa.dev، وإحصائيات الاستخدام بتاعته مقفولة.',
  'تنزيل التلاوات: لما تشغّل سورة أو تطلب تلاوة مقطع، التطبيق بينزّل ملفات آياته من everyayah.com، ولو مش متاح فمن huggingface.co. الطلب مفيهوش بيانات عنك، بس الموقع بيشوف عنوان IP زي أي موقع.',
  'وضع الصوت: لما تلمس الشاشة وتقول أمر، خدمة التعرف على الكلام اللي في موبايلك (غالبًا من Google أو Samsung) هي اللي بتحوّل كلامك لنص، وممكن تبعت صوت الأمر لسيرفراتها. المايك بيشتغل وقت الأمر بس، والتطبيق مش بيسجّله ولا بيحفظه. وترديدك ورا القارئ مش بيتسمع ولا بيتسجل. وصوت قراية الأذكار من محرك الكلام اللي في الموبايل.',
  'القبلة: البوصلة بتقرا حساس الموبايل نفسه وموقعك المحفوظ على جهازك، ومفيش أي حاجة منهم بتتبعت.',
  'الحسابات المالية والزكاة والمهام والأذكار ومتابعة الصلوات والورد ومكان وقوفك في المصحف محفوظة على جهازك فقط، وقد يشملها النسخ الاحتياطي للهاتف إذا كنت مفعّله. حذف التطبيق يحذفها من الجهاز.',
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

/** سطر مستوى الصوت: ناقص، شريط، زائد، وسماع */
function Level({ label, value, own, onChange, onReset, onTest }: { label: string; value: number; own?: boolean; onChange: (v: number) => void; onReset?: () => void; onTest?: () => void }) {
  const t = useTheme(), set = (d: number) => { const v = Math.max(10, Math.min(100, value + d)); if (v !== value) onChange(v); };
  return (
    <View style={{ borderBottomWidth: 1, borderColor: t.hair, paddingVertical: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 30 }}>
        <T style={{ flex: 1, fontFamily: F.semi }}>{label}</T>
        {own ? <Pressable accessibilityRole="button" accessibilityLabel={`رجوع ${label} للمستوى العام`} hitSlop={10} onPress={onReset} style={{ paddingHorizontal: 10 }}><T style={{ color: t.pri, fontSize: 13 }}>رجوع للعام</T></Pressable> : null}
        <T style={[{ minWidth: 46, textAlign: 'left', fontFamily: F.semi, color: onReset && !own ? t.mut : t.tx }, num]}>{`${value}%`}</T>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <IconBtn icon={Plus} label={`رفع صوت ${label}`} onPress={() => set(10)} />
        <View style={{ flex: 1 }}><Bar value={value / 100} color={onReset && !own ? t.mut : undefined} /></View>
        <IconBtn icon={Minus} label={`خفض صوت ${label}`} onPress={() => set(-10)} />
        {onTest ? <IconBtn icon={Play} weight="fill" color={t.pri} label={`اسمع أذان ${label}`} onPress={onTest} /> : null}
      </View>
    </View>
  );
}

export default function Settings({ onClose, onChange, banner, onVoice }: { onClose: () => void; onChange: () => void; banner: (m: string) => void; onVoice: () => void }) {
  const t = useTheme(), place = getPlace();
  const [set, setSet] = useState(getSettings);
  const [methods, setMethods] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [msg, setMsg] = useState('');
  const [hear, setHear] = useState('');
  const [allowed, setAllowed] = useState(perms);
  const fajr = ANDROID && set.ownFajr ? set.ownFajr.uri : 'fajr';
  const hush = () => { setHear(''); stopPreview().catch(() => {}); };
  const listen = async (sound: string) => { if (hear === sound) { hush(); return; } setHear(sound); if (!(await preview(sound).catch(() => false))) { setHear(''); setMsg('الملف ده مش بيشتغل. اختار ملف تاني.'); } };
  useEffect(() => () => { stopPreview().catch(() => {}); }, []);
  const pickFile = async (k: 'own' | 'ownFajr') => {
    try {
      const r = await File.pickFileAsync({ mimeTypes: 'audio/*' });
      if (r.canceled || !r.result) return;
      const dir = new Directory(Paths.document, 'adhan');
      if (!dir.exists) dir.create();
      // اسم جديد كل مرة عشان المنبهات المجدولة ما تشاورش على ملف اتمسح
      const old = set[k], ext = (r.result.name.match(/\.[a-z0-9]{2,5}$/i) ?? ['.mp3'])[0], to = new File(dir, `${k}-${Date.now()}${ext}`);
      await r.result.copy(to);
      if (!(await preview(to.uri))) { to.delete(); setMsg('الملف ده مش بيشتغل. اختار ملف صوت تاني.'); return; }
      setMsg(''); setHear(to.uri); change({ [k]: { uri: to.uri, name: r.result.name }, ...(k === 'own' ? { voice: 'custom' } : {}) });
      if (old) { try { new File(old.uri).delete(); } catch { /* اتحذف قبل كده */ } }
    } catch { setMsg('تعذّر فتح الملف.'); }
  };
  const change = (p: Partial<S>) => { const n = { ...set, ...p }; setSet(n); saveSettings(n); syncAlarms(); updateWidget(); onChange(); };
  /** سماع الأذان فورًا بالمستوى المختار لصلاة معيّنة */
  const tryLevel = async (k: PrayerKey) => { hush(); await stopSound(); await testAlarm(k, 1200); };
  const tryIt = async (k: 'Dhuhr' | 'Fajr') => {
    let s = await alarmStatus(); if (!s.notifications) s = await askAlarms();
    if (!s.notifications) { setMsg('اسمح بالإشعارات الأول من إعدادات الهاتف.'); return; }
    hush(); await stopSound(); await testAlarm(k); onClose(); banner('اقفل الشاشة واستنى 10 ثواني');
  };
  const h = { marginTop: 22, marginBottom: 8 };
  return (
    <Sheet title="الإعدادات" onClose={onClose}>
      <Pressable accessibilityRole="button" onPress={() => { hush(); onVoice(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, marginBottom: 16, paddingHorizontal: 16, borderRadius: 22, backgroundColor: t.soft }}>
        <Microphone size={26} color={t.pri} weight="fill" />
        <View style={{ flex: 1 }}><T style={{ fontFamily: F.semi }}>وضع الصوت</T><T mut>التطبيق كله بالكلام والسمع، لضعاف البصر</T></View>
        <CaretLeft size={18} color={t.mut} />
      </Pressable>
      <H style={{ marginBottom: 8 }}>صوت وقت الصلاة</H>
      <Seg value={set.sound} onChange={(k) => { hush(); change({ sound: k }); }} items={[['adhan', 'الأذان'], ['bell', 'نغمة منبه']]} />
      {set.sound === 'adhan' ? (
        <View style={{ marginBottom: 12 }}>
          {[...VOICES.map((v) => ({ id: v.id as string, name: v.name, sub: v.sub, sound: v.id as string })), ...(ANDROID && set.own ? [{ id: 'custom', name: 'ملف من موبايلك', sub: set.own.name, sound: set.own.uri }] : [])].map((v) => {
            const on = set.voice === v.id;
            return (
              <View key={v.id} style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: t.hair }}>
                <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => change({ voice: v.id })} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? t.pri : t.mut, alignItems: 'center', justifyContent: 'center' }}>{on ? <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: t.pri }} /> : null}</View>
                  <View style={{ flex: 1 }}><T style={{ fontFamily: F.semi }}>{v.name}</T><T mut numberOfLines={1}>{v.sub}</T></View>
                </Pressable>
                <IconBtn icon={hear === v.sound ? Stop : Play} weight="fill" color={t.pri} label={hear === v.sound ? 'إيقاف المعاينة' : `اسمع ${v.name}`} onPress={() => listen(v.sound)} />
              </View>
            );
          })}
          <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 58 }}>
            <View style={{ flex: 1 }}><T style={{ fontFamily: F.semi }}>أذان الفجر</T><T mut numberOfLines={1}>{ANDROID && set.ownFajr ? set.ownFajr.name : 'فيه «الصلاة خير من النوم»، مسجد مالمو'}</T></View>
            {ANDROID && set.ownFajr ? <IconBtn icon={X} color={t.mut} label="رجوع لأذان الفجر الأصلي" onPress={() => { hush(); change({ ownFajr: null }); }} /> : null}
            <IconBtn icon={hear === fajr ? Stop : Play} weight="fill" color={t.pri} label={hear === fajr ? 'إيقاف المعاينة' : 'اسمع أذان الفجر'} onPress={() => listen(fajr)} />
          </View>
          {ANDROID ? (
            <>
              <T mut style={{ marginBottom: 8 }}>عايز مؤذن تاني؟ اختار ملف صوت من موبايلك.</T>
              <View style={{ flexDirection: 'row', gap: 8 }}><Btn small icon={FolderOpen} title="للصلوات" onPress={() => pickFile('own')} /><Btn small icon={FolderOpen} title="للفجر" onPress={() => pickFile('ownFajr')} /></View>
            </>
          ) : null}
        </View>
      ) : null}
      {ANDROID ? (
        <>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: set.loud }} onPress={() => change({ loud: !set.loud })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58 }}>
            <SpeakerHigh size={24} color={set.loud ? t.pri : t.mut} weight="fill" />
            <View style={{ flex: 1 }}><T style={{ fontFamily: F.semi }}>التحكم في مستوى الصوت</T><T mut>{set.loud ? 'التطبيق بيظبط صوت الأذان، ويرجّع صوت المنبه زي ما كان بعده.' : 'مقفول: الأذان بيمشي على صوت المنبه في موبايلك.'}</T></View>
            <View style={{ width: 46, height: 28, borderRadius: 14, padding: 3, backgroundColor: set.loud ? t.pri : t.soft, alignItems: set.loud ? 'flex-end' : 'flex-start' }}><View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: set.loud ? t.on : t.mut }} /></View>
          </Pressable>
          {set.loud ? (
            <View style={{ marginBottom: 10 }}>
              <Level label="كل الصلوات" value={set.volume} onChange={(v) => change({ volume: v })} />
              {SALAH.map((k) => (
                <Level key={k} label={NAMES[k]} value={volumeOf(set, k)} own={set.volumes[k] !== undefined} onChange={(v) => change({ volumes: { ...set.volumes, [k]: v } })}
                  onReset={() => { const { [k]: _, ...rest } = set.volumes; change({ volumes: rest }); }} onTest={() => tryLevel(k)} />
              ))}
              <T mut style={{ marginTop: 6 }}>اللي ماتغيّرش بيمشي على مستوى «كل الصلوات». والسماعة في ودنك، الصوت مش بيعلى عن مستوى موبايلك.</T>
            </View>
          ) : null}
          {!allowed.over ? <Btn solo title="إظهار زر الإيقاف فوق أي تطبيق" style={{ marginVertical: 8 }} onPress={() => { IntentLauncher.startActivityAsync('android.settings.action.MANAGE_OVERLAY_PERMISSION', { data: `package:${PKG}` }).catch(() => Linking.openSettings()).then(() => setAllowed(perms())); }} /> : null}
          {!allowed.full ? <Btn solo title="السماح بشاشة الأذان فوق القفل" style={{ marginBottom: 8 }} onPress={() => { IntentLauncher.startActivityAsync('android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT', { data: `package:${PKG}` }).catch(() => Linking.openSettings()).then(() => setAllowed(perms())); }} /> : null}
        </>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn icon={Bell} title={set.sound === 'adhan' ? 'جرّب الأذان' : 'جرّب النغمة'} onPress={() => tryIt('Dhuhr')} />
        {set.sound === 'adhan' ? <Btn icon={Bell} title="جرّب أذان الفجر" onPress={() => tryIt('Fajr')} /> : null}
      </View>
      <T mut style={{ marginTop: 8 }}>{`هيشتغل بعد 10 ثواني حتى والشاشة مقفولة.${ANDROID ? ' وبيقف من زر الصوت أو زر «إيقاف» على الشاشة.' : ''}`}</T>
      {msg ? <T style={{ color: t.warn, marginTop: 8 }}>{msg}</T> : null}
      {ANDROID ? (
        <>
          <Btn solo title="إلغاء توفير البطارية للتطبيق" style={{ marginTop: 8 }} onPress={() => { IntentLauncher.startActivityAsync('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() => Linking.openSettings()); }} />
          <T mut style={{ marginTop: 8 }}>مهم في شاومي وأوبو وريلمي وهواوي وسامسونج: اختار «بدون قيود»، وفعّل «التشغيل التلقائي».</T>
        </>
      ) : <T mut style={{ marginTop: 8 }}>على iPhone بيشتغل أول الأذان بس، لأن آبل بتسمح بـ 30 ثانية، وبيتأثر بالوضع الصامت. ومستوى الصوت بيمشي على صوت الرنين في الموبايل، لأن آبل مش بتسمح للتطبيق يغيّره.</T>}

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
      <T mut style={{ marginBottom: 8 }}>كل بياناتك على الجهاز ده بس. احفظ نسخة قبل ما تغيّر الموبايل أو تحذف التطبيق. ديوان السر مش بيدخل فيها.</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn icon={UploadSimple} title="حفظ نسخة" onPress={() => { exportBackup().catch(() => banner('تعذّر حفظ النسخة')); }} />
        <Btn icon={DownloadSimple} title="استرجاع" onPress={() => { importBackup().catch(() => banner('الملف ده مش نسخة احتياطية سليمة')); }} />
      </View>

      <H style={h}>المصحف</H>
      <T mut>النص والخط من مجمع الملك فهد لطباعة المصحف الشريف، برواية حفص عن عاصم، والكلمات متوزعة على نفس صفحات وسطور مصحف المدينة. لو لاحظت أي ملاحظة في العرض، بلّغنا فورًا.</T>
      <T mut style={{ marginTop: 8 }}>الأذكار والأدعية: من كتاب «حصن المسلم» للشيخ سعيد بن علي بن وهف القحطاني، و«جوامع الدعاء» من صحيح مسلم والترمذي وابن ماجه. الآيات من نص المصحف نفسه.</T>
      <T mut style={{ marginTop: 8 }}>التعرف على التلاوة: مشروع Tilawa المفتوح (رخصة MIT)، ومرجعه نص مصحف تنزيل tanzil.net (رخصة CC BY 3.0).</T>
      <T mut style={{ marginTop: 8 }}>تلاوات الحفظ: المشايخ محمود خليل الحصري ومحمد صديق المنشاوي ومشاري راشد العفاسي، من مشروع everyayah.com، وحقوقها لأصحابها. وبصمات الملفات من مشروع Maqra (رخصة MIT).</T>
      <T mut style={{ marginTop: 8 }}>الأذان الأساسي بصوت الشيخ ناصر القطامي، وحقوقه لأصحابه. صورة المسجد الحرام في شاشة الأذان: Izuddin Helmi Adnan من Unsplash.</T>
      <T mut style={{ marginTop: 8 }}>باقي تسجيلات الأذان من Wikimedia Commons: Adam-synagda (CC0)، ejaz215 وBesim Azemi من المركز الإسلامي في مالمو (CC BY 3.0)، وAndrewler وEsetok وAtcovi وIsaacayodele32 (CC BY-SA 4.0)، مع ضبط وتعلية الصوت.</T>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: privacy }} onPress={() => setPrivacy(!privacy)} style={{ minHeight: 48, justifyContent: 'center', marginTop: 14 }}><T style={{ color: t.pri, fontFamily: F.semi }}>سياسة الخصوصية</T></Pressable>
      {privacy ? PRIVACY.map((x) => <T key={x} mut style={{ marginBottom: 8 }}>{x}</T>) : null}
      <Text style={{ fontFamily: F.head, fontSize: 19, lineHeight: 34, color: t.pri, textAlign: 'center', marginTop: 14, borderTopWidth: 1, borderColor: t.hair, paddingTop: 18 }}>خالصًا لوجه الله لعله يتقبل منا</Text>
      <T mut style={{ textAlign: 'center' }}>{`الإصدار ${VERSION}${ANDROID ? (is64() ? '، نسخة 64 بت' : '، نسخة 32 بت للموبايلات القديمة') : ''}`}</T>
    </Sheet>
  );
}
