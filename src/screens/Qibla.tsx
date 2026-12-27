import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import React, { useEffect, useRef, useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { getPlace } from '../prayer';
import { qibla, sunAt, toMakkah } from '../solar';
import { F, useTheme } from '../theme';
import { Btn, num, Sheet, T } from '../ui';

const norm = (d: number) => ((d + 540) % 360) - 180;
const degrees = (n: number) => `${n}\u00b0`;

export default function Qibla({ onClose }: { onClose: () => void }) {
  const t = useTheme(), size = Math.min(useWindowDimensions().width - 60, 320), c = size / 2, r = c - 22;
  const place = getPlace(), q = qibla(place.lat, place.lng);
  const [h, setH] = useState<number | null>(null);
  const [acc, setAcc] = useState(3);
  const [mag, setMag] = useState(false);
  const [state, setState] = useState<'wait' | 'ok' | 'denied' | 'none'>('wait');
  const [again, setAgain] = useState(0);
  const smooth = useRef<number | null>(null), was = useRef(false);

  useEffect(() => {
    let sub: Location.LocationSubscription | null = null, dead = false, timer: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      try {
        if (!(await Location.requestForegroundPermissionsAsync()).granted) { if (!dead) setState('denied'); return; }
        // موبايل من غير حساس بوصلة: مفيش أي قراءة بتوصل
        timer = setTimeout(() => { if (!dead && smooth.current === null) setState('none'); }, 5000);
        const s = await Location.watchHeadingAsync((x) => {
          if (dead) return;
          const v = x.trueHeading >= 0 ? x.trueHeading : x.magHeading;
          if (!Number.isFinite(v) || v < 0) return;
          smooth.current = smooth.current === null ? v : (smooth.current + norm(v - smooth.current) * 0.45 + 360) % 360;
          setMag(x.trueHeading < 0); setAcc(x.accuracy); setH(smooth.current); setState('ok');
        });
        if (dead) s.remove(); else sub = s;
      } catch { if (!dead) setState('none'); }
    })();
    return () => { dead = true; clearTimeout(timer); sub?.remove(); };
  }, [again]);

  const live = state === 'ok' && h !== null, diff = live ? norm(q - h!) : 0, on = live && Math.abs(diff) <= 4;
  useEffect(() => { if (on && !was.current) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); was.current = on; }, [on]);
  const ring = live ? -h! : 0, ink = on ? t.pri : t.mut;
  const now = Date.now(), sun = sunAt(now, place.lat, place.lng), bySun = Math.round(norm(q - sun.az));
  return (
    <Sheet title="القبلة" onClose={onClose}>
      <View style={{ alignItems: 'center' }}>
        <Text style={[{ fontFamily: F.bold, fontSize: 40, lineHeight: 54, color: on ? t.pri : t.tx }, num]}>{degrees(Math.round(q))}</Text>
        <T accessibilityLiveRegion="polite" style={{ fontFamily: F.semi, color: on ? t.pri : t.tx, marginBottom: 8 }}>
          {on ? 'إنت على القبلة' : live ? `لف ${diff > 0 ? 'يمين' : 'شمال'} ${Math.abs(Math.round(diff))} درجة` : state === 'wait' ? 'بنقرا البوصلة' : 'الاتجاه من الشمال مع عقارب الساعة'}
        </T>
        <Svg width={size} height={size}>
          <Circle cx={c} cy={c} r={r} fill={on ? t.soft : 'none'} stroke={on ? t.pri : t.hair} strokeWidth={on ? 3 : 2} />
          <G rotation={ring} origin={`${c}, ${c}`}>
            {Array.from({ length: 72 }, (_, i) => { const big = i % 18 === 0, mid = i % 6 === 0; return <Line key={i} x1={c} x2={c} y1={c - r + 5} y2={c - r + (big ? 17 : mid ? 13 : 9)} stroke={t.mut} strokeOpacity={big || mid ? 0.9 : 0.35} strokeWidth={big ? 2.4 : 1.4} rotation={i * 5} origin={`${c}, ${c}`} />; })}
            {(['ش', 'ق', 'ج', 'غ'] as const).map((x, i) => <SvgText key={x} x={c} y={c - r + 38} rotation={i * 90} origin={`${c}, ${c}`} textAnchor="middle" fontSize={17} fontWeight="bold" fill={i ? t.mut : t.warn}>{x}</SvgText>)}
            <G rotation={q} origin={`${c}, ${c}`}>
              <Path d={`M${c} ${c - r * 0.52} L${c + 15} ${c + 16} L${c} ${c + 6} L${c - 15} ${c + 16} Z`} fill={on ? t.pri : t.gold} />
              <Circle cx={c} cy={c - r} r={19} fill={t.solid} stroke={on ? t.pri : t.gold} strokeWidth={2} />
              <Rect x={c - 9} y={c - r - 9} width={18} height={18} rx={2} fill={t.dark ? '#2B2B2D' : '#17201B'} />
              <Rect x={c - 9} y={c - r - 5} width={18} height={3.4} fill={t.gold} />
            </G>
          </G>
          {live ? <Path d={`M${c} 2 L${c + 8} 16 L${c - 8} 16 Z`} fill={ink} /> : null}
        </Svg>
        <T mut style={{ textAlign: 'center', marginTop: 8 }}>{`المسافة إلى الكعبة ${toMakkah(place.lat, place.lng).toLocaleString('en-US')} كم، من ${place.name}${place.auto ? '' : ' (مكان تقريبي)'}.`}</T>
      </View>
      {live ? <T mut style={{ marginTop: 12 }}>حُط الموبايل نايم على إيدك، وبعيد عن أي معدن أو مغناطيس أو جراب بمغناطيس. لف لحد ما السهم يبص لفوق.</T> : null}
      {live && acc < 2 ? <T style={{ marginTop: 10, color: t.amber }}>البوصلة محتاجة ظبط: حرّك الموبايل في الهوا على شكل رقم 8 كام مرة.</T> : null}
      {live && mag ? <T style={{ marginTop: 10, color: t.amber }}>افتح الموقع (GPS) عشان الاتجاه يبقى أدق ببضع درجات.</T> : null}
      {state === 'denied' ? <><T style={{ marginTop: 12 }}>البوصلة محتاجة إذن الموقع عشان تظبط الشمال الحقيقي.</T><Btn solo pri title="السماح" style={{ marginTop: 10 }} onPress={() => { setState('wait'); setAgain((n) => n + 1); }} /></> : null}
      {state === 'none' ? <T style={{ marginTop: 12 }}>موبايلك مفيهوش حساس بوصلة، أو مش بيرد. استخدم الشمس بدلها، أو أي بوصلة على نفس الدرجة.</T> : null}
      {sun.alt > 3 && sun.alt < 80 ? (
        <View style={{ marginTop: 14, padding: 14, borderRadius: 18, backgroundColor: t.soft }}>
          <T style={{ fontFamily: F.semi }}>اتأكد بالشمس</T>
          <T>{Math.abs(bySun) < 3 ? 'الشمس دلوقتي في اتجاه القبلة بالظبط تقريبًا.' : Math.abs(bySun) > 177 ? 'الشمس دلوقتي ورا القبلة بالظبط: خلّيها في ضهرك.' : `اقف ووشّك ناحية الشمس، وبعدها لف ${bySun > 0 ? 'يمين' : 'شمال'} ${Math.abs(bySun)} درجة.`}</T>
          <T mut>ماتبصش للشمس مباشرة.</T>
        </View>
      ) : null}
    </Sheet>
  );
}
