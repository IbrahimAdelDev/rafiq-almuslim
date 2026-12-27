import * as Haptics from 'expo-haptics';
import React, { memo, useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, Text, View } from 'react-native';
import data from '../data/adhkar.json';
import { ArrowCounterClockwise, CaretDown, CaretRight, CaretUp, Check, HandsPraying, Sun } from '../icons';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { Bar, Btn, Card, H, IconBtn, num, Seg, T } from '../ui';
import Duas, { AfterPrayer } from './Duas';

interface Dhikr { pre?: string; text: string; count: number; note?: string }
type Mode = 'm' | 'e' | 'r';
const LISTS: Record<Mode, Dhikr[]> = { m: data.morning, e: data.evening, r: [...data.ruqyahQuran, ...data.ruqyahSunnah] };

const Item = memo(function Item({ d, i, c, onPress }: { d: Dhikr; i: number; c: number; onPress: (i: number) => void }) {
  const t = useTheme(), done = c >= d.count;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${c} من ${d.count}`} onPress={() => onPress(i)}>
      <Card style={done && { opacity: 0.5 }}>
        <Text style={{ fontFamily: F.amiri, fontSize: 21, lineHeight: 44, color: t.tx, writingDirection: 'rtl' }}>
          {d.pre ? <Text style={{ fontSize: 16, color: t.gold }}>{d.pre + '\n'}</Text> : null}{d.text}
        </Text>
        {d.note ? <T mut style={{ marginTop: 6, lineHeight: 23 }}>{d.note}</T> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 }}>
          <View style={{ flex: 1 }}><Bar value={c / d.count} /></View>
          <View style={{ minWidth: 62, height: 30, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? t.pri : t.soft }}>
            {done ? <Check size={17} color={t.on} weight="bold" /> : <Text style={[{ fontFamily: F.bold, fontSize: 13, color: t.pri }, num]}>{`${c} / ${d.count}`}</Text>}
          </View>
        </View>
      </Card>
    </Pressable>
  );
});

function Guide() {
  const t = useTheme(), [open, setOpen] = useState(false), I = open ? CaretUp : CaretDown;
  return (
    <Card>
      <T style={{ fontSize: 14, marginBottom: 10 }}>{data.guide.intro}</T>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
        <T style={{ flex: 1, fontFamily: F.semi, color: t.pri }}>{data.guide.title}</T><I size={18} color={t.pri} weight="bold" />
      </Pressable>
      {open ? data.guide.items.map((x, i) => <T key={i} style={{ fontSize: 14, lineHeight: 27, marginTop: 8 }}>{`${i + 1}. ${x}`}</T>) : null}
    </Card>
  );
}

/** المتبقي من قائمة لها عدّاد في اليوم الحالي */
export const progress = (mode: Mode, day: string): [number, number] => {
  const cnt = store.get<Record<number, number>>(`az_${mode}_${day}`, {});
  return [LISTS[mode].filter((d, i) => (cnt[i] ?? 0) >= d.count).length, LISTS[mode].length];
};
const TITLES: Record<Mode | 'p', string> = { m: 'أذكار الصباح', e: 'أذكار المساء', p: 'أذكار بعد الصلاة', r: 'الرقية الشرعية' };

export default function Adhkar({ day, active, pad, jump, onJump }: { day: string; active: boolean; pad: number; jump?: string | null; onJump?: () => void }) {
  /** z = الأذكار، d = الأدعية */
  const [part, setPart] = useState<'z' | 'd'>('z');
  const [view, setView] = useState<string | null>(null);
  useEffect(() => {
    if (!view || !active) return;
    const h = BackHandler.addEventListener('hardwareBackPress', () => { setView(null); return true; });
    return () => h.remove();
  }, [view, active]);
  // من إشعار التذكير: نفتح القائمة المطلوبة على طول
  useEffect(() => { if (jump === 'm' || jump === 'e' || jump === 'p') { setPart('z'); setView(jump); onJump?.(); } }, [jump]);
  const quick = view === 'm' || view === 'e' || view === 'p' || view === 'r' ? view : null;
  return (
    <ScrollView key={part + (view ?? '')} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingTop: 6, paddingBottom: pad, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
      {view ? null : <Seg value={part} onChange={setPart} items={[['z', 'الأذكار', Sun], ['d', 'الأدعية', HandsPraying]]} />}
      {quick ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
            <IconBtn icon={CaretRight} label="رجوع للأقسام" onPress={() => setView(null)} />
            <H>{TITLES[quick]}</H>
          </View>
          {quick === 'p' ? <AfterPrayer day={day} /> : <List mode={quick} day={day} />}
        </>
      ) : <Duas day={day} part={part} cat={view} open={setView} morning={progress('m', day)} evening={progress('e', day)} />}
    </ScrollView>
  );
}

function List({ mode, day }: { mode: Mode; day: string }) {
  const [, bump] = useState(0);
  const key = `az_${mode}_${day}`, items = LISTS[mode], cnt = store.get<Record<number, number>>(key, {});
  const press = useCallback((i: number) => {
    const c = store.get<Record<number, number>>(key, {}), v = c[i] ?? 0;
    if (v >= LISTS[mode][i].count) return;
    store.set(key, { ...c, [i]: v + 1 });
    Haptics.selectionAsync().catch(() => {});
    bump((x) => x + 1);
  }, [key, mode]);
  const done = items.filter((d, i) => (cnt[i] ?? 0) >= d.count).length;
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14, paddingHorizontal: 4 }}>
        <View style={{ flex: 1 }}><Bar value={done / items.length} /></View>
        <T mut style={num}>{`${done} / ${items.length}`}</T>
      </View>
      {mode === 'r' ? <Guide /> : null}
      {items.map((d, i) => (
        <React.Fragment key={mode + i}>
          {mode === 'r' && i === 0 ? <H style={{ margin: 6 }}>من القرآن الكريم</H> : null}
          {mode === 'r' && i === data.ruqyahQuran.length ? <H style={{ margin: 6 }}>من السنة النبوية</H> : null}
          <Item d={d} i={i} c={cnt[i] ?? 0} onPress={press} />
        </React.Fragment>
      ))}
      <Btn solo icon={ArrowCounterClockwise} title="إعادة العدّ" onPress={() => { store.set(key, {}); bump((x) => x + 1); }} />
    </>
  );
}
