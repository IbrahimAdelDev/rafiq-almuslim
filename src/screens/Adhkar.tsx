import * as Haptics from 'expo-haptics';
import React, { memo, useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import data from '../data/adhkar.json';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { Btn, Card, s, T } from '../ui';

interface Dhikr { pre?: string; text: string; count: number; note?: string }
type Mode = 'm' | 'e' | 'r';
const LISTS: Record<Mode, Dhikr[]> = { m: data.morning, e: data.evening, r: [...data.ruqyahQuran, ...data.ruqyahSunnah] };

const Item = memo(function Item({ d, i, c, onPress }: { d: Dhikr; i: number; c: number; onPress: (i: number) => void }) {
  const t = useTheme(), done = c >= d.count;
  return (
    <Pressable accessibilityRole="button" onPress={() => onPress(i)}>
      <Card style={done && { opacity: 0.5 }}>
        <Text style={{ fontFamily: F.amiri, fontSize: 20, lineHeight: 42, color: t.tx, marginBottom: 8, writingDirection: 'rtl' }}>
          {d.pre ? <Text style={{ fontSize: 15, color: t.mut }}>{d.pre + '\n'}</Text> : null}{d.text}
        </Text>
        {d.note ? <T style={{ fontFamily: F.light, fontSize: 12.5, lineHeight: 23, color: t.mut, marginBottom: 8 }}>{d.note}</T> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T mut>اضغط للعدّ</T>
          <View style={{ backgroundColor: done ? t.pri : t.pri2, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 2 }}>
            <Text style={{ fontFamily: F.bold, fontSize: 13, color: done ? t.on : t.pri, writingDirection: 'ltr' }}>{`${c} / ${d.count}`}</Text>
          </View>
        </View>
      </Card>
    </Pressable>
  );
});

function Guide() {
  const t = useTheme(), [open, setOpen] = useState(false);
  return (
    <>
      <T style={{ fontSize: 13.5, lineHeight: 26, color: t.mut, marginHorizontal: 4, marginBottom: 10 }}>{data.guide.intro}</T>
      <Card>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}>
          <T style={{ fontFamily: F.bold, color: t.pri }}>{(open ? '▾ ' : '◂ ') + data.guide.title}</T>
        </Pressable>
        {open ? data.guide.items.map((x, i) => <T key={i} style={{ fontSize: 14, lineHeight: 27, marginTop: 8 }}>{'• ' + x}</T>) : null}
      </Card>
    </>
  );
}

export default function Adhkar({ day }: { day: string }) {
  const t = useTheme();
  const [mode, setMode] = useState<Mode>(() => (new Date().getHours() < 15 ? 'm' : 'e'));
  const [, bump] = useState(0);
  const key = `az_${mode}_${day}`, items = LISTS[mode];
  const cnt = store.get<Record<number, number>>(key, {});
  const press = useCallback((i: number) => {
    const c = store.get<Record<number, number>>(key, {}), v = c[i] ?? 0;
    if (v >= LISTS[mode][i].count) return;
    store.set(key, { ...c, [i]: v + 1 });
    Haptics.selectionAsync().catch(() => {});
    bump((x) => x + 1);
  }, [key, mode]);
  const done = items.filter((d, i) => (cnt[i] ?? 0) >= d.count).length;
  const head = (x: string) => <T style={{ fontFamily: F.bold, fontSize: 16, color: t.pri, marginTop: 12, marginBottom: 8, marginHorizontal: 4 }}>{x}</T>;
  return (
    <>
      <View style={[s.row, { marginBottom: 10 }]}>
        <Btn title="☀️ الصباح" on={mode === 'm'} onPress={() => setMode('m')} />
        <Btn title="🌙 المساء" on={mode === 'e'} onPress={() => setMode('e')} />
        <Btn title="🤲 الرقية" on={mode === 'r'} onPress={() => setMode('r')} />
      </View>
      <View style={{ height: 6, backgroundColor: t.pri2, borderRadius: 9, overflow: 'hidden', marginBottom: 12 }}>
        <View style={{ height: 6, width: `${(done / items.length) * 100}%`, backgroundColor: t.pri }} />
      </View>
      {mode === 'r' ? <Guide /> : null}
      {items.map((d, i) => (
        <React.Fragment key={mode + i}>
          {mode === 'r' && i === 0 ? head('من القرآن الكريم') : null}
          {mode === 'r' && i === data.ruqyahQuran.length ? head('من السنة النبوية') : null}
          <Item d={d} i={i} c={cnt[i] ?? 0} onPress={press} />
        </React.Fragment>
      ))}
      <Btn title="إعادة العدّ" solo onPress={() => { store.set(key, {}); bump((x) => x + 1); }} />
    </>
  );
}
