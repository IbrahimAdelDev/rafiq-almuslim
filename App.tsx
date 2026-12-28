import { reloadAppAsync } from 'expo';
import { useFonts } from 'expo-font';
import { BlurTargetView, BlurView } from 'expo-blur';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { alarmStatus, askAlarms, setupNotifications, stopSound, syncAlarms } from './src/alarms';
import { registerBackground } from './src/background';
import { askMic, canHear } from './src/ear';
import { firstRun, refreshQuietly } from './src/location';
import Adhkar from './src/screens/Adhkar';
import Prayer from './src/screens/Prayer';
import Diwan from './src/screens/Diwan';
import Money from './src/screens/Money';
import Quran from './src/screens/Quran';
import Settings from './src/screens/Settings';
import Tasks from './src/screens/Tasks';
import Voice from './src/screens/Voice';
import VoiceSettings from './src/screens/VoiceSettings';
import { hijri } from './src/hijri';
import { BookOpenText, GearSix, HandsPraying, ListChecks, LockKey, Moon, Mosque, Sun, Wallet } from './src/icons';
import { native } from './src/native';
import { MINI, MiniPlayer } from './src/screens/Player';
import { start as startPlayer, usePlay } from './src/player';
import { deviceTz, getSettings } from './src/prayer';
import { clean as cleanAudio } from './src/recite';
import * as store from './src/store';
import { F, ThemeProvider, useTheme, useToggleTheme } from './src/theme';
import { Backdrop, Glass, IconBtn, LIQUID } from './src/ui';
import { say } from './src/say';
import { getVoice, setVoice } from './src/voicecfg';
import { updateWidget } from './src/widget';

const startTz = deviceTz();
SplashScreen.preventAutoHideAsync().catch(() => {});

type Tab = 'pr' | 'qu' | 'az' | 'mo' | 'td' | 'di';
const TABS = [['pr', Mosque, 'الصلاة', 'رفيق المسلم'], ['qu', BookOpenText, 'المصحف', 'القرآن الكريم'], ['az', HandsPraying, 'الأذكار', 'الأذكار والأدعية'], ['mo', Wallet, 'حساباتي', 'حساباتي'], ['td', ListChecks, 'مهامي', 'مهامي'], ['di', LockKey, 'الديوان', 'ديوان السر']] as const;

function Main() {
  const t = useTheme(), toggle = useToggleTheme(), ins = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('pr');
  const [seen, setSeen] = useState<Set<Tab>>(new Set(['pr']));
  const [day, setDay] = useState(store.dayKey);
  const [rev, setRev] = useState(0);
  const [msg, setMsg] = useState('');
  const [kb, setKb] = useState(false);
  const [settings, setSettings] = useState(false);
  /** وضع الصوت: شاشة واحدة بدل التبويبات */
  const [voice, setVoiceOn] = useState(() => getVoice().on), [voiceSet, setVoiceSet] = useState(false);
  const [reading, setReading] = useState(false);
  /** الجزء المطلوب فتحه بعد الضغط على إشعار تذكير */
  const [jump, setJump] = useState<string | null>(null);
  /** اختصار «وضع الصوت» من الضغطة الطويلة على أيقونة التطبيق */
  const enterVoice = useCallback(async () => { setSettings(false); setVoiceSet(false); setVoice({ on: true }); setVoiceOn(true); if (canHear()) await askMic(); }, []);
  const exitVoice = () => { setVoiceOn(false); setTimeout(() => { say('وضع الصوت اتقفل. عشان ترجّعه: الإعدادات، وضع الصوت.'); }, 400); banner('وضع الصوت اتقفل. عشان ترجّعه: الإعدادات، وضع الصوت', 9000); };
  const audio = usePlay();
  const target = useRef<React.ComponentRef<typeof View>>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ringing = useRef(false);
  const banner = useCallback((m: string, ms = 6000) => {
    setMsg(m); clearTimeout(timer.current); timer.current = setTimeout(() => { ringing.current = false; setMsg(''); }, ms);
  }, []);
  const go = (k: Tab) => { setTab(k); setSeen((x) => (x.has(k) ? x : new Set(x).add(k))); };

  const follow = (d: Record<string, unknown> | undefined) => {
    if (d?.prayer) go('pr');
    if (typeof d?.go !== 'string') return;
    go(({ m: 'az', e: 'az', p: 'az', wird: 'qu', hifz: 'qu', zakat: 'mo' } as Record<string, Tab>)[d.go] ?? 'pr');
    setSettings(false); setJump(d.go);
  };
  const landed = useCallback(() => setJump(null), []);

  useEffect(() => {
    let busy = false;
    const wake = async () => {
      // لو المنطقة الزمنية للجهاز اتغيرت، نعيد تشغيل التطبيق عشان كل الأوقات تتعرض بالتوقيت الجديد
      if (deviceTz() !== startTz) { reloadAppAsync('timezone changed').catch(() => {}); return; }
      setDay(store.dayKey());
      if (busy) return;
      busy = true;
      try {
      if (await firstRun()) setRev((x) => x + 1);
      else if (await refreshQuietly()) setRev((x) => x + 1);
      // أول تشغيل: نطلب إذن الإشعارات عشان الأذان يشتغل من غير خطوات زيادة
      if (!store.get('askedAlarms', false)) {
        await store.set('askedAlarms', true);
        if (!(await alarmStatus()).notifications) await askAlarms();
        setRev((x) => x + 1);
      }
      await syncAlarms();
      await updateWidget();
      } finally { busy = false; }
    };
    startPlayer(); cleanAudio();
    try { native?.setShortcut('voice', 'وضع الصوت', 'rafiqalmuslim://voice'); } catch { /* نسخة قديمة */ }
    const link = (url?: string | null) => { if (url && /^rafiqalmuslim:\/+voice/.test(url)) enterVoice(); };
    Linking.getInitialURL().then(link).catch(() => {});
    const l = Linking.addEventListener('url', (e) => link(e.url));
    store.dropOld(['az_', 'pm_2'], store.dayKey());
    setupNotifications().catch(() => {}).then(wake).then(registerBackground);
    const a = AppState.addEventListener('change', (x) => { if (x === 'active') wake(); });
    const n = Notifications.addNotificationReceivedListener((x) => {
      const d = x.request.content.data;
      if (d?.prayer || d?.test) { ringing.current = true; banner(`${x.request.content.title ?? ''}، اضغط هنا لإيقاف الصوت`, 240000); }
      if (d?.prayer) updateWidget();
    });
    const r = Notifications.addNotificationResponseReceivedListener((x) => {
      follow(x.notification.request.content.data);
    });
    // التطبيق كان مقفول واتفتح من الإشعار
    try { const x = Notifications.getLastNotificationResponse(); if (x) { follow(x.notification.request.content.data); Notifications.clearLastNotificationResponse(); } } catch { /* مفيش */ }
    const midnight = setInterval(() => setDay(store.dayKey()), 30000);
    const k1 = Keyboard.addListener('keyboardDidShow', () => setKb(true)), k2 = Keyboard.addListener('keyboardDidHide', () => setKb(false));
    return () => { l.remove(); a.remove(); n.remove(); r.remove(); k1.remove(); k2.remove(); clearInterval(midnight); };
  }, [banner]);

  const full = reading && tab === 'qu', bottom = ins.bottom + 104 + (audio.on ? MINI : 0), now = new Date();
  const date = `${['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][now.getDay()]} ${hijri(now, getSettings().hijri).text}`;
  const page = (k: Tab, el: React.ReactNode, scroll = true) => !seen.has(k) ? null : (
    <View key={k} style={{ flex: 1, display: tab === k ? 'flex' : 'none' }}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingTop: 6, paddingBottom: bottom, width: '100%', maxWidth: 620, alignSelf: 'center' }}>{el}</ScrollView> : el}
    </View>
  );

  const alert = msg ? (
    <Pressable accessibilityLiveRegion="assertive" onPress={() => { if (ringing.current) stopSound(); ringing.current = false; setMsg(''); }} style={{ position: 'absolute', top: ins.top + 8, left: 16, right: 16, backgroundColor: t.pri, borderRadius: 24, padding: 14 }}>
      <Text style={{ color: t.on, fontFamily: F.semi, fontSize: 15, textAlign: 'center' }}>{msg}</Text>
    </Pressable>
  ) : null;
  const voiceSheet = voiceSet ? <VoiceSettings onClose={() => { setVoiceSet(false); const on = getVoice().on; if (on) setSettings(false); setVoiceOn(on); }} onAll={() => { setVoiceSet(false); setSettings(true); }} /> : null;
  const sheet = settings ? <Settings onClose={() => setSettings(false)} onChange={() => setRev((x) => x + 1)} banner={banner} onVoice={() => setVoiceSet(true)} /> : null;
  if (voice) return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      <Backdrop />
      {settings || voiceSet ? null : <Voice go={jump} onGo={landed} onSettings={() => setVoiceSet(true)} onExit={exitVoice} />}
      {sheet}{voiceSheet}{alert}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      <StatusBar style={t.dark ? 'light' : 'dark'} />
      <BlurTargetView ref={target} style={StyleSheet.absoluteFill}>
        <Backdrop />
        <View style={{ flex: 1, paddingTop: ins.top + 6 }}>
          {full ? null : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingBottom: 8 }}>
              <View style={{ flex: 1 }}>
                <Text accessibilityRole="header" style={{ fontFamily: F.head, fontSize: 25, lineHeight: 38, color: t.tx }}>{TABS.find((x) => x[0] === tab)![3]}</Text>
                <Text style={{ fontFamily: F.reg, fontSize: 13, lineHeight: 20, color: t.mut }}>{date}</Text>
              </View>
              <IconBtn glass icon={t.dark ? Sun : Moon} weight="fill" color={t.dark ? t.gold : t.pri} label={t.dark ? 'الوضع الفاتح' : 'الوضع الداكن'} onPress={toggle} />
              <IconBtn glass icon={GearSix} label="الإعدادات" onPress={() => setSettings(true)} />
            </View>
          )}
          {page('pr', <Prayer active={tab === 'pr'} rev={rev} banner={banner} jump={jump} onJump={landed} onVoice={() => setVoiceSet(true)} />)}
          {page('qu', <Quran onReader={setReading} pad={bottom} hifz={jump === 'hifz'} onHifz={landed} />, false)}
          {page('az', <Adhkar day={day} active={tab === 'az'} pad={bottom} jump={jump} onJump={landed} />, false)}
          {page('mo', <Money day={day} banner={banner} zakat={jump === 'zakat'} onZakat={landed} />)}
          {page('td', <Tasks day={day} banner={banner} />)}
          {page('di', <Diwan active={tab === 'di'} day={day} banner={banner} />)}
        </View>
      </BlurTargetView>
      {full || (kb && Platform.OS === 'android') ? null : (
        <Glass liquid radius={32} tint={LIQUID ? undefined : 'transparent'} style={{ position: 'absolute', left: 14, right: 14, bottom: ins.bottom + 10, maxWidth: 592, alignSelf: 'center', ...(LIQUID ? {} : { elevation: 0 }) }}>
          {LIQUID ? null : <BlurView blurTarget={target} blurMethod="dimezisBlurViewSdk31Plus" intensity={t.dark ? 45 : 55} tint={t.dark ? 'dark' : 'light'} style={[StyleSheet.absoluteFill, { backgroundColor: t.dark ? 'rgba(18,18,19,0.80)' : 'rgba(244,250,245,0.78)' }]} />}
          <View accessibilityRole="tablist" style={{ flexDirection: 'row', paddingVertical: 7, paddingHorizontal: 6 }}>
            {TABS.map(([k, I, name]) => {
              const on = tab === k;
              return (
                <Pressable key={k} accessibilityRole="tab" accessibilityLabel={name} accessibilityState={{ selected: on }} onPress={() => go(k)} style={{ flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 24, backgroundColor: on ? t.soft : 'transparent' }}>
                  <I size={24} color={on ? t.pri : t.mut} weight={on ? 'fill' : 'regular'} />
                  <Text numberOfLines={1} style={{ fontFamily: on ? F.semi : F.reg, fontSize: 11, lineHeight: 19, color: on ? t.pri : t.mut }}>{name}</Text>
                </Pressable>
              );
            })}
          </View>
        </Glass>
      )}
      {full || (kb && Platform.OS === 'android') ? null : <MiniPlayer bottom={ins.bottom + 86} />}
      {sheet}{voiceSheet}{alert}
    </View>
  );
}

/** لو حصل خطأ غير متوقع، يظهر سببه بدل ما التطبيق يقفل من غير تفسير */
class Guard extends React.Component<{ children: React.ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    return <ScrollView contentContainerStyle={{ padding: 28, paddingTop: 80 }}><Text style={{ fontSize: 20, marginBottom: 12, color: '#0B6B45' }}>حصل خطأ. صوّر الشاشة دي وابعتها.</Text><Text selectable style={{ color: '#666', writingDirection: 'ltr' }}>{String(this.state.err.stack ?? this.state.err)}</Text></ScrollView>;
  }
}
export default function App() {
  const [ok, setOk] = useState(false);
  const [fonts, err] = useFonts({
    [F.reg]: require('./assets/fonts/IBMPlexSansArabic_400Regular.ttf'), [F.semi]: require('./assets/fonts/IBMPlexSansArabic_600SemiBold.ttf'), [F.bold]: require('./assets/fonts/IBMPlexSansArabic_700Bold.ttf'),
    [F.head]: require('./assets/fonts/ReemKufi_600SemiBold.ttf'), [F.amiri]: require('./assets/fonts/Amiri_400Regular.ttf'), [F.quran]: require('./assets/fonts/UthmanicHafs.ttf'),
  });
  const ready = ok && (fonts || !!err);
  useEffect(() => { store.hydrate().then(() => setOk(true)); }, []);
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  return ready ? <Guard><SafeAreaProvider><ThemeProvider><Main /></ThemeProvider></SafeAreaProvider></Guard> : null;
}
