import * as Haptics from 'expo-haptics';
import React, { memo, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, Share, Text, TextInput, View } from 'react-native';
import data from '../data/duas.json';
import { AirplaneTilt, Baby, Bed, BookOpenText, CaretLeft, CaretRight, Check, CloudRain, Cube, DotsThreeCircle, Drop, FirstAid, ForkKnife, HandHeart, HandsPraying, House, MagnifyingGlass, Mosque, ShareNetwork, ShieldCheck, Signpost, Sparkle, Sun, UsersThree, X } from '../icons';
import { arabic, ayahNo, norm, quran, ref, surahName, surahOf } from '../quran';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { Card, Glass, H, IconBtn, num, T } from '../ui';

/** نص، أو آيات [من، إلى]، أو جزء من آية [الآية، من كلمة، إلى كلمة]. الآيات بتتاخد من نص المصحف نفسه. */
type Block = string | number[];
interface Dua { b: Block[]; n: number; s?: string }
interface Cat { id: string; name: string; ch: { t: string; i: Dua[] }[] }
const CATS = data as Cat[];
const ICONS: Record<string, typeof House> = { repent: HandHeart, guide: Signpost, relief: Sun, quran: BookOpenText, jawami: HandsPraying, prayer: Mosque, mosque: Drop, sleep: Bed, home: House, food: ForkKnife, protect: ShieldCheck, sick: FirstAid, travel: AirplaneTilt, rain: CloudRain, family: Baby, people: UsersThree, hajj: Cube, praise: Sparkle, misc: DotsThreeCircle };

const words = (b: number[]) => quran().a[b[0]].split(' ').slice(b[1], b[2]).join(' ');
const plain = (b: Block) => (typeof b === 'string' ? b : b.length === 3 ? `﴿${words(b)}﴾` : `﴿${quran().e.slice(b[0], b[1] + 1).join(' ۝ ')}﴾`);
const place = (b: number[]) => (b.length === 2 && b[1] > b[0] ? `${surahName(surahOf(b[0]))}: ${ayahNo(b[0])}-${ayahNo(b[1])}` : ref(b[0]));
const source = (d: Dua) => [...new Set(d.b.filter((b): b is number[] => typeof b !== 'string').map(place))].concat(d.s ?? []).join('، ');

const Item = memo(function Item({ d, c, onPress }: { d: Dua; c: number; onPress?: () => void }) {
  const t = useTheme(), done = d.n > 1 && c >= d.n, src = source(d);
  return (
    <Card style={done && { opacity: 0.5 }}>
      <Pressable disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} onPress={onPress}>
        <Text style={{ fontFamily: F.amiri, fontSize: 21, lineHeight: 44, color: t.tx, writingDirection: 'rtl' }}>
          {d.b.map((b, i) => (typeof b === 'string' ? `${i ? ' ' : ''}${b}` : (
            <Text key={i} style={{ fontFamily: F.quran }}>
              {i ? ' ' : ''}{b.length === 3 ? words(b) : Array.from({ length: b[1] - b[0] + 1 }, (_, k) => b[0] + k).map((n) => <React.Fragment key={n}>{quran().a[n]}<Text style={{ color: t.gold }}>{`\u00a0\u06dd${arabic(ayahNo(n))} `}</Text></React.Fragment>)}
            </Text>
          )))}
        </Text>
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
        <T mut style={{ flex: 1, fontSize: 12.5, lineHeight: 21 }}>{src}</T>
        {d.n > 1 ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`${c} من ${d.n}`} onPress={onPress} style={{ minWidth: 64, height: 32, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? t.pri : t.soft }}>
            {done ? <Check size={17} color={t.on} weight="bold" /> : <Text style={[{ fontFamily: F.bold, fontSize: 13, color: t.pri }, num]}>{`${c} / ${d.n}`}</Text>}
          </Pressable>
        ) : null}
        <IconBtn icon={ShareNetwork} label="مشاركة" color={t.mut} onPress={() => { Share.share({ message: d.b.map(plain).join(' ') + (src ? `\n[${src}]` : '') }).catch(() => {}); }} />
      </View>
    </Card>
  );
});

let index: { cat: Cat; t: string; d: Dua; key: string; find: string }[] | null = null;
const all = () => (index ??= CATS.flatMap((cat) => cat.ch.flatMap((h, a) => h.i.map((d, b) => ({ cat, t: h.t, d, key: `${cat.id}-${a}-${b}`, find: norm(`${cat.name} ${h.t} ${d.b.map(plain).join(' ')}`) })))));

export default function Duas({ day, active, cat, setCat }: { day: string; active: boolean; cat: string | null; setCat: (c: string | null) => void }) {
  const t = useTheme(), [q, setQ] = useState(''), [, bump] = useState(0);
  const key = `az_d_${day}`, cnt = store.get<Record<string, number>>(key, {}), open = CATS.find((c) => c.id === cat);
  useEffect(() => {
    if (!cat || !active) return;
    const h = BackHandler.addEventListener('hardwareBackPress', () => { setCat(null); return true; });
    return () => h.remove();
  }, [cat, active]);
  const hits = useMemo(() => { const n = norm(q); return n.length < 2 ? null : all().filter((x) => n.split(' ').every((w) => x.find.includes(w))).slice(0, 40); }, [q]);
  const item = (d: Dua, k: string) => <Item key={k} d={d} c={cnt[k] ?? 0} onPress={d.n > 1 ? () => {
    const all = store.get<Record<string, number>>(key, {}), v = all[k] ?? 0;
    if (v >= d.n) return;
    store.set(key, { ...all, [k]: v + 1 }); Haptics.selectionAsync().catch(() => {}); bump((x) => x + 1);
  } : undefined} />;

  if (open) return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
        <IconBtn icon={CaretRight} label="رجوع للأقسام" onPress={() => setCat(null)} />
        <H>{open.name}</H>
      </View>
      {open.ch.map((h, a) => (
        <View key={a}>
          {open.ch.length > 1 ? <H style={{ fontSize: 17, lineHeight: 30, color: t.pri, marginHorizontal: 6, marginTop: a ? 10 : 0, marginBottom: 8 }}>{h.t}</H> : null}
          {h.i.map((d, b) => item(d, `${open.id}-${a}-${b}`))}
        </View>
      ))}
    </>
  );
  return (
    <>
      <Glass radius={99} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, marginBottom: 14 }}>
        <MagnifyingGlass size={19} color={t.mut} />
        <TextInput value={q} onChangeText={setQ} placeholder="ابحث: استخارة، سفر، مريض" placeholderTextColor={t.mut} accessibilityLabel="ابحث في الأدعية" style={{ flex: 1, minHeight: 48, color: t.tx, fontFamily: F.reg, fontSize: 15 }} />
        {q ? <IconBtn icon={X} label="مسح البحث" color={t.mut} onPress={() => setQ('')} /> : null}
      </Glass>
      {hits ? (hits.length ? hits.map((x, i) => (
        <View key={x.key}>
          {i === 0 || hits[i - 1].t !== x.t ? <H style={{ fontSize: 17, lineHeight: 30, color: t.pri, margin: 6 }}>{x.t}</H> : null}
          {item(x.d, x.key)}
        </View>
      )) : <T mut style={{ textAlign: 'center', padding: 20 }}>مفيش نتيجة. جرّب كلمة تانية.</T>) : (
        <Card style={{ paddingVertical: 4 }}>
          {CATS.map((c, i) => {
            const I = ICONS[c.id];
            return (
              <Pressable key={c.id} accessibilityRole="button" onPress={() => setCat(c.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, borderBottomWidth: i < CATS.length - 1 ? 1 : 0, borderColor: t.hair }}>
                <I size={23} color={t.pri} />
                <T style={{ flex: 1, fontFamily: F.semi }}>{c.name}</T>
                <T mut style={num}>{c.ch.reduce((n, h) => n + h.i.length, 0)}</T>
                <CaretLeft size={16} color={t.mut} />
              </Pressable>
            );
          })}
        </Card>
      )}
    </>
  );
}
