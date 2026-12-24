import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, FlatList, PanResponder, Pressable, ScrollView, Share, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookmarkSimple, BookOpenText, CaretLeft, CaretRight, MagnifyingGlass, Minus, Plus, ShareNetwork, Trash, X, Check } from '../icons';
import { arabic, ayahNo, getLast, getMarks, getStop, hizbLabel, juzOf, norm, pageOf, pageRange, PAGES, quran, ref, search, setLast, setMarks, setStop, surahName, surahOf, type Stop } from '../quran';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { Bar, Btn, Card, Glass, H, IconBtn, num, Ornament, row, Seg, T } from '../ui';

type Tab = 's' | 'j' | 'm';

export default function Quran({ onReader, pad }: { onReader: (open: boolean) => void; pad: number }) {
  const t = useTheme();
  const [tab, setTab] = useState<Tab>('s');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<{ page: number; i: number | null; track: boolean } | null>(null);
  const stop = getStop(), last = getLast(), marks = getMarks(), Q = quran();
  const found = useMemo(() => search(q), [q]);
  /** track: قراءة الختمة، فمكان الوقوف يتحرك مع الصفحات */
  const go = (i: number, hl = true, track = false) => { setOpen({ page: pageOf(i), i: hl ? i : null, track }); onReader(true); };
  const [, bump] = useState(0);
  if (open) return <Reader page={open.page} focus={open.i} track={open.track} onClose={() => { setOpen(null); onReader(false); }} />;

  const header = (
    <>
      {stop ? (
        <Pressable accessibilityRole="button" onPress={() => go(stop.i, true, true)}>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <BookmarkSimple size={30} color={t.pri} weight="fill" />
              <View style={{ flex: 1 }}>
                <T mut>وقفت عند</T>
                <H style={{ fontSize: 19 }}>{`سورة ${ref(stop.i)}`}</H>
                <T mut>{`صفحة ${stop.page} من ${PAGES}، الجزء ${juzOf(stop.i)}`}</T>
              </View>
              <CaretLeft size={20} color={t.pri} weight="bold" />
            </View>
            <View style={{ marginTop: 12 }}><Bar value={stop.page / PAGES} /></View>
          </Card>
        </Pressable>
      ) : (
        <Card>
          <H>ابدأ ختمتك</H>
          <T mut style={{ marginBottom: 12 }}>المصحف كامل برواية حفص، والتطبيق هيفتكر مكان وقوفك لوحده.</T>
          <Btn pri solo icon={BookOpenText} title="افتح المصحف" onPress={() => go(0, false, true)} />
        </Card>
      )}
      {last && last.page !== stop?.page ? (
        <Pressable accessibilityRole="button" onPress={() => go(last.i, false)} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, marginBottom: 8 }}>
          <BookOpenText size={18} color={t.mut} /><T mut style={{ flex: 1 }}>{`آخر صفحة فتحتها: سورة ${surahName(surahOf(last.i))}، صفحة ${last.page}`}</T><CaretLeft size={14} color={t.mut} weight="bold" />
        </Pressable>
      ) : null}
      <Glass radius={99} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginBottom: 12, gap: 10 }}>
        <MagnifyingGlass size={19} color={t.mut} weight="bold" />
        <TextInput value={q} onChangeText={setQ} placeholder="ابحث في الآيات أو اكتب اسم سورة" placeholderTextColor={t.mut} style={{ flex: 1, minHeight: 48, color: t.tx, fontFamily: F.reg, fontSize: 15 }} />
        {q ? <IconBtn icon={X} label="مسح البحث" onPress={() => setQ('')} /> : null}
      </Glass>
      {q ? null : <Seg value={tab} onChange={setTab} items={[['s', 'السور'], ['j', 'الأجزاء'], ['m', 'العلامات']]} />}
    </>
  );
  type Item = { key: string; n: string; title: string; sub: string; i: number; quran?: boolean; del?: boolean };
  let items: Item[];
  if (q) {
    const clean = norm(q).replace(/^سوره\s*/, '');
    const names = clean.length > 1 ? Q.s.map((s, n) => ({ s, n })).filter(({ s }) => norm(s[0]).includes(clean)) : [];
    items = [...names.map(({ s, n }) => ({ key: 's' + n, n: String(n + 1), title: `سورة ${s[0]}`, sub: `${s[1]}، ${s[3]} آية`, i: s[2] })), ...found.map((i) => ({ key: 'a' + i, n: String(ayahNo(i)), title: Q.a[i], sub: `${surahName(surahOf(i))}، صفحة ${pageOf(i)}`, i, quran: true }))];
  } else if (tab === 's') items = Q.s.map((s, n) => ({ key: 's' + n, n: String(n + 1), title: s[0], sub: `${s[1]}، ${s[3]} آية، صفحة ${pageOf(s[2])}`, i: s[2] }));
  else if (tab === 'j') items = Q.j.map((i, n) => ({ key: 'j' + n, n: String(n + 1), title: `الجزء ${n + 1}`, sub: `يبدأ من ${ref(i)}، صفحة ${pageOf(i)}`, i }));
  else items = marks.map((i) => ({ key: 'm' + i, n: String(ayahNo(i)), title: Q.a[i], sub: `${surahName(surahOf(i))}، صفحة ${pageOf(i)}`, i, quran: true, del: true }));
  return (
    <FlatList
      data={items} keyExtractor={(x) => x.key} keyboardShouldPersistTaps="handled" ListHeaderComponent={header} initialNumToRender={14}
      contentContainerStyle={{ padding: 16, paddingBottom: pad, width: '100%', maxWidth: 620, alignSelf: 'center' }}
      ListEmptyComponent={<Card><T mut style={{ textAlign: 'center' }}>{q ? 'مفيش نتيجة. جرّب كلمة أقصر.' : 'لسه مفيش علامات. اضغط على أي آية وانت بتقرا واختار «علامة».'}</T></Card>}
      renderItem={({ item: x }) => (
        <Pressable accessibilityRole="button" onPress={() => go(x.i, x.quran ?? false)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, paddingHorizontal: 6, borderBottomWidth: 1, borderColor: t.hair, opacity: pressed ? 0.6 : 1 })}>
          <View style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
            {[0, 45].map((r) => <View key={r} style={{ position: 'absolute', width: 27, height: 27, borderWidth: 1.3, borderColor: t.pri, borderRadius: 4, opacity: 0.6, transform: [{ rotate: `${r}deg` }] }} />)}
            <Text style={[{ fontFamily: F.semi, fontSize: 12, color: t.tx }, num]}>{x.n}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={x.quran ? 2 : 1} style={x.quran ? { fontFamily: F.quran, fontSize: 21, lineHeight: 42, color: t.tx, writingDirection: 'rtl' } : { fontFamily: F.head, fontSize: 18, lineHeight: 30, color: t.tx }}>{x.title}</Text>
            <T mut>{x.sub}</T>
          </View>
          {x.del ? <IconBtn icon={Trash} label="حذف العلامة" color={t.warn} onPress={() => { setMarks(marks.filter((m) => m !== x.i)); bump((n) => n + 1); }} /> : null}
        </Pressable>
      )}
    />
  );
}

function Reader({ page: first, focus, track, onClose }: { page: number; focus: number | null; track: boolean; onClose: () => void }) {
  const t = useTheme(), ins = useSafeAreaInsets(), { width } = useWindowDimensions();
  const [page, setPage] = useState(first);
  const [sel, setSel] = useState<number | null>(focus);
  const [size, setSize] = useState(() => store.get('quranSize', 25));
  const [marks, setM] = useState(getMarks);
  const [saved, setSaved] = useState(false);
  const x = useRef(new Animated.Value(0)).current, scroll = useRef<React.ComponentRef<typeof ScrollView>>(null), cur = useRef(page);
  cur.current = page;
  const Q = quran(), [a, b] = pageRange(page), w = Math.min(width, 620) - 36;

  const remember = (s: Stop) => { setLast(s); if (track) setStop(s); };
  const turn = (d: number) => {
    const n = cur.current + d;
    if (n < 1 || n > PAGES) return;
    setPage(n); setSel(null); setSaved(false); remember({ page: n, i: pageRange(n)[0] });
    scroll.current?.scrollTo({ y: 0, animated: false });
    // المصحف يُقلب من اليمين لليسار: الصفحة التالية تدخل من الشمال
    x.setValue(d > 0 ? -60 : 60);
    Animated.spring(x, { toValue: 0, useNativeDriver: true, speed: 22, bounciness: 0 }).start();
  };
  const turnRef = useRef(turn); turnRef.current = turn;
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) > 45) turnRef.current(g.dx > 0 ? 1 : -1); },
  })).current;
  useEffect(() => { remember({ page: first, i: focus ?? pageRange(first)[0] }); }, []);

  useEffect(() => { const h = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; }); return () => h.remove(); }, [onClose]);

  const blocks: { s: number | null; ids: number[] }[] = [];
  for (let i = a; i < b; i++) {
    const s = surahOf(i);
    if (Q.s[s][2] === i) blocks.push({ s, ids: [i] }); else if (!blocks.length) blocks.push({ s: null, ids: [i] }); else blocks[blocks.length - 1].ids.push(i);
  }
  const zoom = (d: number) => { const n = Math.max(19, Math.min(40, size + d)); setSize(n); store.set('quranSize', n); };
  const toggleMark = (i: number) => { const n = marks.includes(i) ? marks.filter((m) => m !== i) : [i, ...marks]; setM(n); setMarks(n); };
  const ink = { fontFamily: F.quran, fontSize: size, lineHeight: size * 2.05, color: t.tx, writingDirection: 'rtl' as const };

  return (
    <View style={{ flex: 1 }} {...pan.panHandlers}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 4 }}>
        <IconBtn glass icon={CaretRight} label="رجوع للفهرس" onPress={onClose} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <H style={{ fontSize: 17, lineHeight: 26 }}>{`سورة ${surahName(surahOf(a))}`}</H>
          <T mut style={{ fontSize: 12, lineHeight: 18 }}>{`الجزء ${juzOf(a)}، ${hizbLabel(page)}`}</T>
        </View>
        <IconBtn icon={Minus} label="تصغير الخط" onPress={() => zoom(-2)} />
        <IconBtn icon={Plus} label="تكبير الخط" onPress={() => zoom(2)} />
      </View>
      <Animated.View style={{ flex: 1, transform: [{ translateX: x }] }}>
        <ScrollView ref={scroll} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 110, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
          {blocks.map((bl) => (
            <View key={bl.ids[0]}>
              {bl.s !== null ? (
                <View style={{ height: 54, justifyContent: 'center', marginTop: 10, marginBottom: 6 }}>
                  <Ornament width={w} height={54} color={t.gold} />
                  <Text accessibilityRole="header" style={{ fontFamily: F.quran, fontSize: 25, lineHeight: 50, textAlign: 'center', color: t.tx }}>{`سُورَةُ ${surahName(bl.s)}`}</Text>
                </View>
              ) : null}
              {bl.s !== null && bl.s !== 0 && bl.s !== 8 ? <Text style={[ink, { textAlign: 'center' }]}>{Q.a[0]}</Text> : null}
              <Text style={[ink, { textAlign: page < 3 ? 'center' : 'justify' }]}>
                {bl.ids.map((i) => (
                  <Text key={i} suppressHighlighting onPress={() => { setSel(sel === i ? null : i); setSaved(false); }} style={{ backgroundColor: sel === i ? t.soft : 'transparent' }}>
                    {Q.a[i]}<Text style={{ color: marks.includes(i) ? t.pri : t.gold }}>{`\u00a0\u06dd${arabic(ayahNo(i))}`}</Text>{' '}
                  </Text>
                ))}
              </Text>
            </View>
          ))}
        </ScrollView>
      </Animated.View>
      <View style={{ position: 'absolute', left: 14, right: 14, bottom: ins.bottom + 10, maxWidth: 592, alignSelf: 'center' }}>
        <Glass liquid radius={30} style={[{ minHeight: 58, paddingHorizontal: 8, justifyContent: 'space-between', backgroundColor: t.solid }, row]}>
          {sel === null ? (
            <>
              <IconBtn icon={CaretRight} label="الصفحة السابقة" onPress={() => turn(-1)} />
              <T style={[{ fontFamily: F.semi }, num]}>{`${page} / ${PAGES}`}</T>
              <IconBtn icon={CaretLeft} label="الصفحة التالية" onPress={() => turn(1)} />
            </>
          ) : (
            <>
              <Btn small pri icon={saved ? Check : BookmarkSimple} title={saved ? 'اتحفظ' : `وقفت عند آية ${ayahNo(sel)}`} onPress={() => { setStop({ page, i: sel }); setSaved(true); }} />
              <Btn small on={marks.includes(sel)} solo title="علامة" onPress={() => toggleMark(sel)} />
              <IconBtn icon={ShareNetwork} label="مشاركة الآية" onPress={() => { Share.share({ message: `﴿${Q.e[sel]}﴾ [${ref(sel)}]` }).catch(() => {}); }} />
              <IconBtn icon={X} label="إلغاء التحديد" onPress={() => setSel(null)} />
            </>
          )}
        </Glass>
      </View>
    </View>
  );
}
