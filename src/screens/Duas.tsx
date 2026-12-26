import * as Haptics from 'expo-haptics';
import React, { memo, useMemo, useState } from 'react';
import { Pressable, Share, Text, TextInput, View } from 'react-native';
import data from '../data/duas.json';
import { AirplaneTilt, ArrowCounterClockwise, Baby, Bed, BookOpenText, Briefcase, CalendarStar, CaretLeft, CaretRight, Check, Clock, CloudRain, Cube, DotsThreeCircle, Drop, FirstAid, ForkKnife, GraduationCap, HandHeart, HandsPraying, Heart, House, MagnifyingGlass, Moon, MoonStars, Mosque, Repeat, ShareNetwork, Shield, ShieldCheck, Signpost, Sparkle, Sun, UsersThree, X } from '../icons';
import { NAMES, SALAH, upcoming } from '../prayer';
import { arabic, ayahNo, norm, quran, ref, surahName, surahOf } from '../quran';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { Bar, Btn, Card, Glass, H, IconBtn, num, T } from '../ui';

/** نص، أو آيات [من، إلى]، أو جزء من آية [الآية، من كلمة، إلى كلمة]. الآيات بتتاخد من نص المصحف نفسه. */
type Block = string | number[];
interface Dua { b: Block[]; n: number; s?: string }
interface Cat { id: string; k: string; name: string; note?: string; ch: { t: string; i: Dua[] }[] }
const CATS = data as Cat[];
const ICONS: Record<string, typeof House> = { repent: HandHeart, guide: Signpost, relief: Sun, tasbih: Repeat, work: Briefcase, study: GraduationCap, season: CalendarStar, quran: BookOpenText, jawami: HandsPraying, prayer: Mosque, mosque: Drop, sleep: Bed, home: House, food: ForkKnife, protect: ShieldCheck, sick: FirstAid, travel: AirplaneTilt, rain: CloudRain, family: Baby, people: UsersThree, hajj: Cube, praise: Sparkle, heart: Heart, refuge: Shield, dead: MoonStars, answer: Clock, misc: DotsThreeCircle };

const words = (b: number[]) => quran().a[b[0]].split(' ').slice(b[1], b[2]).join(' ');
const plain = (b: Block) => (typeof b === 'string' ? b : b.length === 3 ? `﴿${words(b)}﴾` : `﴿${quran().e.slice(b[0], b[1] + 1).join(' ۝ ')}﴾`);
const place = (b: number[]) => (b.length === 2 && b[1] > b[0] ? `${surahName(surahOf(b[0]))}: ${ayahNo(b[0])}-${ayahNo(b[1])}` : ref(b[0]));
const source = (d: Dua) => [...new Set(d.b.filter((b): b is number[] => typeof b !== 'string').map(place))].concat(d.s ?? []).join('، ');

const Item = memo(function Item({ d, c, onPress, always }: { d: Dua; c: number; onPress?: () => void; always?: boolean }) {
  const t = useTheme(), count = always || d.n > 1, done = count && c >= d.n, src = source(d);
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
        {count ? (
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

const AFTER = CATS.find((c) => c.id === 'prayer')!.ch.find((h) => h.t === 'الأذكار بعد السلام من الصلاة')!.i;
const lastPrayer = () => SALAH[(SALAH.indexOf(upcoming().key) + 4) % 5];
const afterCount = (day: string): [number, number] => { const c = store.get<Record<number, number>>(`az_p_${day}_${lastPrayer()}`, {}); return [AFTER.filter((d, i) => (c[i] ?? 0) >= d.n).length, AFTER.length]; };
/** أذكار بعد الصلاة. العدّاد بيبدأ من جديد مع كل صلاة. */
export function AfterPrayer({ day }: { day: string }) {
  const last = lastPrayer(), key = `az_p_${day}_${last}`;
  const [, bump] = useState(0), cnt = store.get<Record<number, number>>(key, {});
  const done = AFTER.filter((d, i) => (cnt[i] ?? 0) >= d.n).length;
  const press = (i: number) => {
    const c = store.get<Record<number, number>>(key, {}), v = c[i] ?? 0;
    if (v >= AFTER[i].n) return;
    store.set(key, { ...c, [i]: v + 1 }); Haptics.selectionAsync().catch(() => {}); bump((x) => x + 1);
  };
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14, paddingHorizontal: 4 }}>
        <T style={{ fontFamily: F.semi, fontSize: 14 }}>{`بعد صلاة ${NAMES[last]}`}</T>
        <View style={{ flex: 1 }}><Bar value={done / AFTER.length} /></View>
        <T mut style={num}>{`${done} / ${AFTER.length}`}</T>
      </View>
      {AFTER.map((d, i) => <Item key={i} d={d} c={cnt[i] ?? 0} always onPress={() => press(i)} />)}
      <Btn solo icon={ArrowCounterClockwise} title="إعادة العدّ" onPress={() => { store.set(key, {}); bump((x) => x + 1); }} />
    </>
  );
}

/** بطاقة سريعة لأذكار اليوم */
function Quick({ icon: I, name, count: [n, all], now, onPress }: { icon: typeof House; name: string; count: [number, number]; now: boolean; onPress: () => void }) {
  const t = useTheme(), ink = now ? t.on : t.tx;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}، ${n} من ${all}`} onPress={onPress} style={{ flex: 1, borderRadius: 22, padding: 12, gap: 6, backgroundColor: now ? t.pri : t.soft }}>
      <I size={24} color={now ? t.on : t.pri} weight="fill" />
      <T numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: F.semi, fontSize: 14.5, color: ink }}>{name}</T>
      <Text style={[{ fontFamily: F.reg, fontSize: 12.5, color: ink, opacity: 0.8 }, num]}>{n >= all ? 'تمّت' : `${n} / ${all}`}</Text>
    </Pressable>
  );
}

export default function Duas({ day, part, cat, open: setCat, morning, evening }: { day: string; part: 'z' | 'd'; cat: string | null; open: (c: string | null) => void; morning: [number, number]; evening: [number, number] }) {
  const t = useTheme(), [q, setQ] = useState(''), [, bump] = useState(0), hour = new Date().getHours();
  const key = `az_d_${day}`, cnt = store.get<Record<string, number>>(key, {}), open = CATS.find((c) => c.id === cat), list = CATS.filter((c) => c.k === part);
  const hits = useMemo(() => { const n = norm(q); return n.length < 2 ? null : all().filter((x) => n.split(' ').every((w) => x.find.includes(w))).sort((a, b) => Number(b.cat.k === part) - Number(a.cat.k === part)).slice(0, 40); }, [q, part]);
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
      {open.note ? <T mut style={{ marginHorizontal: 6, marginBottom: 12 }}>{open.note}</T> : null}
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
        <TextInput value={q} onChangeText={setQ} placeholder={part === 'z' ? 'ابحث: سفر، نوم، مسجد' : 'ابحث: رزق، مذاكرة، استخارة'} placeholderTextColor={t.mut} accessibilityLabel="ابحث في الأذكار" style={{ flex: 1, minHeight: 48, color: t.tx, fontFamily: F.reg, fontSize: 15 }} />
        {q ? <IconBtn icon={X} label="مسح البحث" color={t.mut} onPress={() => setQ('')} /> : null}
      </Glass>
      {hits ? (hits.length ? hits.map((x, i) => (
        <View key={x.key}>
          {i === 0 || hits[i - 1].t !== x.t ? <H style={{ fontSize: 17, lineHeight: 30, color: t.pri, margin: 6 }}>{x.t}</H> : null}
          {item(x.d, x.key)}
        </View>
      )) : <T mut style={{ textAlign: 'center', padding: 20 }}>مفيش نتيجة. جرّب كلمة تانية.</T>) : (
        <>
        {part === 'z' ? (
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
            <Quick icon={Sun} name="الصباح" count={morning} now={hour >= 4 && hour < 12} onPress={() => setCat('m')} />
            <Quick icon={Moon} name="المساء" count={evening} now={hour >= 15 && hour < 23} onPress={() => setCat('e')} />
            <Quick icon={Mosque} name="بعد الصلاة" count={afterCount(day)} now={false} onPress={() => setCat('p')} />
          </View>
        ) : null}
        <Card style={{ paddingVertical: 4 }}>
          {list.map((c, i) => {
            const I = ICONS[c.id];
            return (
              <Pressable key={c.id} accessibilityRole="button" onPress={() => setCat(c.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, borderBottomWidth: i < list.length - 1 || part === 'z' ? 1 : 0, borderColor: t.hair }}>
                <I size={23} color={t.pri} />
                <T style={{ flex: 1, fontFamily: F.semi }}>{c.name}</T>
                <T mut style={num}>{c.ch.reduce((n, h) => n + h.i.length, 0)}</T>
                <CaretLeft size={16} color={t.mut} />
              </Pressable>
            );
          })}
          {part === 'z' ? (
            <Pressable accessibilityRole="button" onPress={() => setCat('r')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 }}>
              <HandsPraying size={23} color={t.pri} /><T style={{ flex: 1, fontFamily: F.semi }}>الرقية الشرعية</T><CaretLeft size={16} color={t.mut} />
            </Pressable>
          ) : null}
        </Card>
        </>
      )}
    </>
  );
}
