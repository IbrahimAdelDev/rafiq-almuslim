import { reloadAppAsync } from 'expo';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Keyboard, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { setupNotifications, syncAlarms } from './src/alarms';
import { registerBackground } from './src/background';
import { firstRun, refreshQuietly } from './src/location';
import Adhkar from './src/screens/Adhkar';
import Pomodoro from './src/screens/Pomodoro';
import Prayer from './src/screens/Prayer';
import Todos from './src/screens/Todos';
import { deviceTz } from './src/prayer';
import * as store from './src/store';
import { F, useTheme } from './src/theme';
import { updateWidget } from './src/widget';

const startTz = deviceTz();
SplashScreen.preventAutoHideAsync().catch(() => {});

type Tab = 'az' | 'pr' | 'td' | 'pm';
const TABS: [Tab, string, string][] = [['az', '📿', 'الأذكار'], ['pr', '🕋', 'الصلاة'], ['td', '✅', 'المهام'], ['pm', '🍅', 'بومودورو']];

function Main() {
  const t = useTheme(), ins = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('az');
  const [seen, setSeen] = useState<Set<Tab>>(new Set(['az']));
  const [day, setDay] = useState(store.dayKey);
  const [rev, setRev] = useState(0);
  const [msg, setMsg] = useState('');
  const [kb, setKb] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const banner = useCallback((m: string) => {
    setMsg(m); clearTimeout(timer.current); timer.current = setTimeout(() => setMsg(''), 12000);
  }, []);
  const go = (k: Tab) => { setTab(k); setSeen((x) => (x.has(k) ? x : new Set(x).add(k))); };

  useEffect(() => {
    const wake = async () => {
      // لو المنطقة الزمنية للجهاز اتغيرت، نعيد تشغيل التطبيق عشان كل الأوقات تتعرض بالتوقيت الجديد
      if (deviceTz() !== startTz) { reloadAppAsync('timezone changed').catch(() => {}); return; }
      setDay(store.dayKey());
      if (await firstRun()) setRev((x) => x + 1);
      else if (await refreshQuietly()) setRev((x) => x + 1);
      await syncAlarms();
      await updateWidget();
    };
    store.dropOld(['az_', 'pm_2'], store.dayKey());
    setupNotifications().catch(() => {}).then(wake).then(registerBackground);
    const a = AppState.addEventListener('change', (x) => { if (x === 'active') wake(); });
    const n = Notifications.addNotificationReceivedListener((x) => {
      if (x.request.content.data?.prayer) { banner(x.request.content.title ?? ''); updateWidget(); }
    });
    const r = Notifications.addNotificationResponseReceivedListener((x) => {
      if (x.notification.request.content.data?.prayer) go('pr');
    });
    const midnight = setInterval(() => setDay(store.dayKey()), 30000);
    const k1 = Keyboard.addListener('keyboardDidShow', () => setKb(true)), k2 = Keyboard.addListener('keyboardDidHide', () => setKb(false));
    return () => { a.remove(); n.remove(); r.remove(); k1.remove(); k2.remove(); clearInterval(midnight); };
  }, [banner]);

  const page = (k: Tab, el: React.ReactNode) => seen.has(k) ? (
    <ScrollView key={k} keyboardShouldPersistTaps="handled" style={{ flex: 1, display: tab === k ? 'flex' : 'none' }} contentContainerStyle={{ padding: 14, paddingBottom: 28, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
      <Text accessibilityRole="header" style={{ fontFamily: F.bold, fontSize: 20, color: t.pri, textAlign: 'center', marginBottom: 12 }}>🕌 رفيق المسلم</Text>
      {el}
    </ScrollView>
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: ins.top }}>
      <StatusBar style="auto" />
      {page('az', <Adhkar day={day} />)}
      {page('pr', <Prayer active={tab === 'pr'} rev={rev} banner={banner} />)}
      {page('td', <Todos />)}
      {page('pm', <Pomodoro day={day} banner={banner} />)}
      {kb && Platform.OS === 'android' ? null : (
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: t.card, borderTopWidth: 1, borderColor: t.bd, paddingBottom: ins.bottom }}>
          {TABS.map(([k, icon, name]) => (
            <Pressable key={k} accessibilityRole="tab" accessibilityLabel={name} accessibilityState={{ selected: tab === k }} onPress={() => go(k)} style={{ flex: 1, alignItems: 'center', paddingVertical: 8 }}>
              <Text style={{ fontSize: 20, opacity: tab === k ? 1 : 0.55 }}>{icon}</Text>
              <Text style={{ fontFamily: F.semi, fontSize: 12, color: tab === k ? t.pri : t.mut }}>{name}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {msg ? (
        <Pressable accessibilityLiveRegion="assertive" onPress={() => setMsg('')} style={{ position: 'absolute', top: ins.top + 8, left: 12, right: 12, backgroundColor: t.pri, borderRadius: 14, padding: 14, elevation: 8 }}>
          <Text style={{ color: t.on, fontFamily: F.bold, textAlign: 'center' }}>{msg}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function App() {
  const [ok, setOk] = useState(false);
  const [fonts, err] = useFonts({
    [F.light]: require('./assets/fonts/Cairo_300Light.ttf'), [F.reg]: require('./assets/fonts/Cairo_400Regular.ttf'), [F.semi]: require('./assets/fonts/Cairo_600SemiBold.ttf'),
    [F.bold]: require('./assets/fonts/Cairo_700Bold.ttf'), [F.amiri]: require('./assets/fonts/Amiri_400Regular.ttf'),
  });
  const ready = ok && (fonts || !!err);
  useEffect(() => { store.hydrate().then(() => setOk(true)); }, []);
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  return ready ? <SafeAreaProvider><Main /></SafeAreaProvider> : null;
}
