import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Linking, Pressable, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { alarmStatus, askAlarms, syncAlarms, type AlarmStatus } from '../alarms';
import { hijri } from '../hijri';
import { Bell, BellSlash, CloudSun, MapPin, Microphone, Moon, MoonStars, SquaresFour, Sun, SunDim, SunHorizon, X } from '../icons';
import { locate } from '../location';
import { alarmOn, fmt, getPlace, getSettings, METHODS, methodId, NAMES, ORDER, saveSettings, timesFor, upcoming } from '../prayer';
import type { DayTimes, PrayerKey } from '../solar';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { Btn, Card, IconBtn, num, Sheet, T } from '../ui';
import { canPin, pinWidget, updateWidget, type WidgetKind } from '../widget';
import Worship, { RamadanTop } from './Worship';

const ICONS = { Fajr: MoonStars, Sunrise: SunHorizon, Dhuhr: Sun, Asr: CloudSun, Maghrib: SunDim, Isha: Moon };

/** قوس اليوم: مكان الشمس الآن بين الفجر (يمين) والعشاء (شمال) */
function Arc({ times, now, next, children }: { times: DayTimes; now: number; next: PrayerKey; children: React.ReactNode }) {
  const t = useTheme(), sw = useWindowDimensions().width, w = Math.min(sw - 64, 420), h = w * 0.52, r = w / 2 - 16, cx = w / 2, cy = h - 8;
  const a = times.Fajr.getTime(), b = times.Isha.getTime();
  const at = (ms: number) => { const f = Math.max(0, Math.min(1, (ms - a) / (b - a))) * Math.PI; return { x: cx + r * Math.cos(f), y: cy - r * Math.sin(f) * 0.92 }; };
  const path = (from: number, to: number) => Array.from({ length: 41 }, (_, i) => at(from + ((to - from) * i) / 40)).map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const day = now >= a && now <= b, s = at(now);
  return (
    <View style={{ width: w, height: h, alignSelf: 'center' }}>
      <Svg width={w} height={h} style={{ position: 'absolute' }}>
        <Path d={path(a, b)} stroke={t.dark ? 'rgba(255,255,255,0.18)' : 'rgba(18,35,26,0.16)'} strokeWidth={2} fill="none" strokeDasharray="2 6" strokeLinecap="round" />
        {day ? <Path d={path(a, now)} stroke={t.pri} strokeWidth={3} fill="none" strokeLinecap="round" /> : null}
        <Line x1={4} x2={w - 4} y1={cy} y2={cy} stroke={t.hair} strokeWidth={1.5} />
        {ORDER.map((k) => { const p = at(times[k].getTime()), on = k === next; return <Circle key={k} cx={p.x} cy={p.y} r={on ? 6 : 4} fill={on ? t.bg : times[k].getTime() <= now ? t.pri : t.mut} stroke={on ? t.pri : 'none'} strokeWidth={on ? 3 : 0} />; })}
        {day ? <><Circle cx={s.x} cy={s.y} r={13} fill={t.gold} fillOpacity={0.22} /><Circle cx={s.x} cy={s.y} r={6.5} fill={t.gold} /></> : null}
      </Svg>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 12, alignItems: 'center' }}>{children}</View>
    </View>
  );
}

/** بيتحدّث كل دقيقة، مش كل ثانية زي العدّاد */
const WorshipM = memo(Worship);

export default function Prayer({ active, rev, banner, jump, onJump, onVoice }: { active: boolean; rev: number; banner: (m: string) => void; jump?: string | null; onJump?: () => void; onVoice?: () => void }) {
  const t = useTheme();
  const [now, setNow] = useState(() => new Date());
  const [set, setSet] = useState(getSettings);
  const [place, setPlace] = useState(getPlace);
  const [st, setSt] = useState<AlarmStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [widgets, setWidgets] = useState(false);
  const [ram, setRam] = useState(false);
  const openRam = useCallback(() => setRam(true), []), landed = useCallback(() => { setRam(false); onJump?.(); }, [onJump]);

  const check = useCallback(() => { alarmStatus().then(setSt).catch(() => {}); }, []);
  useEffect(() => { setPlace(getPlace()); setSet(getSettings()); check(); }, [rev, check]);
  useEffect(() => { const sub = AppState.addEventListener('change', (x) => { if (x === 'active') { setNow(new Date()); check(); } }); return () => sub.remove(); }, [check]);
  useEffect(() => {
    if (!active) return;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, [active]);

  const sec = Math.floor(now.getTime() / 1000), dayId = now.toDateString();
  const u = useMemo(() => upcoming(now, set, place), [sec, set, place]);
  const today = useMemo(() => timesFor(now, set, place), [dayId, set, place]);
  const left = Math.max(0, Math.ceil((u.at.getTime() - now.getTime()) / 1000)), ready = !!st?.notifications && st.exact;

  const bell = async (k: PrayerKey) => {
    if (!ready) { enable(); return; }
    const n = { ...set, alarms: { ...set.alarms, [k]: !alarmOn(set, k) } };
    setSet(n); saveSettings(n); syncAlarms();
    banner(n.alarms[k] ? `منبه ${NAMES[k]} شغال` : `منبه ${NAMES[k]} مقفول`);
  };
  const enable = async () => {
    setNote('');
    if (st && !st.notifications && !st.canAsk) { Linking.openSettings(); return; }
    const r = await askAlarms(); setSt(r);
    if (!r.notifications) setNote('الإشعارات مقفولة. افتح إعدادات التطبيق واسمح بها عشان المنبه يشتغل.'); else if (r.exact) banner('منبه الصلاة شغال');
  };
  const relocate = async () => {
    setBusy(true); setNote('');
    const r = await locate(); setBusy(false);
    if (!r.ok) { setNote(r.error ?? ''); return; }
    setPlace(getPlace()); syncAlarms(); updateWidget(); banner('تم تحديث موقعك');
  };

  const [tip, setTip] = useState(() => !store.get('voiceTip', false));
  const seenTip = () => { store.set('voiceTip', true); setTip(false); };
  return (
    <>
      {tip && onVoice ? (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Microphone size={28} color={t.pri} weight="fill" />
            <View style={{ flex: 1 }}><T style={{ fontFamily: F.semi }}>وضع الصوت لضعاف البصر</T><T mut>التطبيق كله بالكلام والسمع: القرآن والأذكار والمواقيت.</T></View>
            <IconBtn icon={X} color={t.mut} label="إخفاء" onPress={seenTip} />
          </View>
          <Btn small solo style={{ marginTop: 10 }} title="إزاي أشغّله وأقفله" onPress={() => { seenTip(); onVoice(); }} />
        </Card>
      ) : null}
      <RamadanTop minute={Math.floor(sec / 60)} rev={rev} onPress={openRam} />
      <Card style={{ paddingTop: 20, paddingBottom: 14 }}>
        <Arc times={today} now={now.getTime()} next={u.tomorrow ? 'Fajr' : u.key}>
          <T mut style={{ fontSize: 13, lineHeight: 20 }}>{u.tomorrow ? 'الصلاة القادمة غدًا' : 'الصلاة القادمة'}</T>
          <Text style={{ fontFamily: F.head, fontSize: 32, lineHeight: 48, color: t.tx }}>{NAMES[u.key]}</Text>
          <Text accessibilityLabel={`باقي ${Math.floor(left / 3600)} ساعة و${Math.floor(left / 60) % 60} دقيقة`} style={[{ fontFamily: F.bold, fontSize: 30, lineHeight: 42, color: t.pri }, num]}>{`${Math.floor(left / 3600)}:${store.pad(Math.floor(left / 60) % 60)}:${store.pad(left % 60)}`}</Text>
        </Arc>
      </Card>

      <Card style={{ paddingVertical: 6 }}>
        {u.tomorrow ? <T mut style={{ paddingTop: 8 }}>مواقيت الغد</T> : null}
        {ORDER.map((k, i) => {
          const on = k === u.key, I = ICONS[k], active = k !== 'Sunrise' && ready && alarmOn(set, k);
          return (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54, borderBottomWidth: i < 5 ? 1 : 0, borderColor: t.hair }}>
              <I size={22} color={on ? t.pri : t.mut} weight={on ? 'fill' : 'regular'} />
              <Text style={{ flex: 1, fontFamily: on ? F.bold : F.reg, fontSize: 17, lineHeight: 28, color: on ? t.pri : t.tx }}>{NAMES[k]}</Text>
              <Text style={{ fontFamily: on ? F.bold : F.semi, fontSize: 17, lineHeight: 28, color: on ? t.pri : t.tx, fontVariant: ['tabular-nums'] }}>{fmt(u.times[k], set.h24)}</Text>
              {k === 'Sunrise' ? <View style={{ width: 44 }} /> : <IconBtn icon={active ? Bell : BellSlash} weight={active ? 'fill' : 'regular'} color={active ? t.pri : t.mut} label={`منبه ${NAMES[k]}`} on={active} onPress={() => bell(k)} />}
            </View>
          );
        })}
      </Card>

      <WorshipM minute={Math.floor(sec / 60)} rev={rev} banner={banner} jump={ram ? 'ramadan' : jump} onJump={landed} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center', marginBottom: 12 }}>
        <MapPin size={16} color={t.pri} weight="fill" />
        <T mut>{`${place.name}${place.auto ? '' : ' (تقريبي)'}، ${METHODS[methodId(set, place)].name}`}</T>
      </View>
      {ready ? null : <Btn solo pri icon={Bell} title="تفعيل منبه الصلاة" style={{ marginBottom: 8 }} onPress={enable} />}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn icon={MapPin} title={busy ? 'جارٍ التحديد' : 'تحديث موقعي'} disabled={busy} onPress={relocate} />
        <Btn icon={SquaresFour} title="ودجت الشاشة" onPress={() => setWidgets(true)} />
      </View>
      {note ? <T style={{ marginTop: 10, color: t.warn, textAlign: 'center' }}>{note}</T> : null}
      {widgets ? <Widgets u={u.key} time={fmt(u.at)} onClose={() => setWidgets(false)} /> : null}
    </>
  );
}

function Widgets({ u, time, onClose }: { u: PrayerKey; time: string; onClose: () => void }) {
  const t = useTheme(), [help, setHelp] = useState(!canPin);
  const kinds: [WidgetKind, string, number, number][] = [['Small', 'مربع صغير', 62, 62], ['Strip', 'شريط', 124, 34], ['Medium', 'مستطيل', 124, 62], ['Large', 'مربع كبير', 100, 100]];
  const day = hijri(new Date(), getSettings().hijri).text;
  return (
    <Sheet title="ودجت الشاشة الرئيسية" onClose={onClose}>
      <T mut style={{ marginBottom: 14 }}>فيها الصلاة القادمة وعد تنازلي والتاريخ الهجري واسم محافظتك، وتقدر تكبّرها وتصغّرها.</T>
      {help ? <T style={{ marginBottom: 14 }}>اضغط ضغطة طويلة على الشاشة الرئيسية، وافتح الأدوات (Widgets)، وابحث عن «رفيق المسلم» واختار المقاس.</T> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {kinds.map(([k, label, w, h]) => (
          <Pressable key={k} accessibilityRole="button" onPress={() => { if (canPin && pinWidget(k)) onClose(); else setHelp(true); }} style={{ width: '47%', flexGrow: 1, alignItems: 'center', gap: 10, padding: 14, borderRadius: 20, backgroundColor: t.soft }}>
            <View style={{ height: 100, justifyContent: 'center' }}>
              <View style={{ width: w, height: h, borderRadius: 14, backgroundColor: t.solid, borderWidth: 1, borderColor: t.hair, alignItems: 'center', justifyContent: 'center' }}>
                <Text numberOfLines={1} style={{ fontFamily: F.bold, fontSize: 11, lineHeight: 15, color: t.pri }}>{NAMES[u]}</Text>
                <Text numberOfLines={1} style={{ fontFamily: F.reg, fontSize: 9, lineHeight: 13, color: t.mut }}>{k === 'Large' ? day : time}</Text>
              </View>
            </View>
            <T style={{ fontFamily: F.semi }}>{label}</T>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}
