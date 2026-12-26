import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, PanResponder, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookOpenText, BookmarkSimple, CaretLeft, CaretRight, Check, MagnifyingGlassMinus, MagnifyingGlassPlus, ShareNetwork, X } from '../icons';
import { arabic, ayahNo, getMarks, hizbLabel, juzOf, pageLines, pageRange, PAGES, quran, ref, setLast, setMarks, setStop, surahName, surahOf, tafsir, TAFSIR, type Stop, type Tafsir } from '../quran';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { Btn, Glass, IconBtn, num, Ornament, Seg, Sheet, T } from '../ui';

/**
 * صفحة بنفس كلمات سطور مصحف المدينة المطبوع. خط واحد خفيف للمصحف كله،
 * والسطر بيتفرد على عرض الصفحة بالمسافات بين الكلمات مع ضبط بسيط في عرض الحروف.
 */
const GAP = 0.15;
const MushafPage = memo(function MushafPage({ page, width, height, sel, marks, onAyah }: { page: number; width: number; height: number; sel: number | null; marks: number[]; onAyah: (i: number) => void }) {
  const t = useTheme(), Q = quran(), lines = useMemo(() => pageLines(page), [page]), short = lines.length < 15;
  const inner = width - 24, H = short ? Math.min(height / lines.length, (height / 15) * 1.5) : height / 15;
  const size = Math.min(inner / (short ? 12.2 : 15.4), H / 1.72), wide = Math.min(inner, size * 17);
  const word = { fontFamily: F.quran, fontSize: size, lineHeight: size * 1.9, writingDirection: 'rtl' as const, includeFontPadding: false };
  return (
    <View accessible accessibilityLabel={Q.e.slice(...pageRange(page)).join(' ')} style={{ width, height, justifyContent: 'center' }}>
      {lines.map((x, n) => {
        if (x.t === 'b') return <View key={n} style={{ height: H, alignItems: 'center', justifyContent: 'center' }}><Text allowFontScaling={false} style={[word, { color: t.tx }]}>{Q.a[0]}</Text></View>;
        if (x.t === 's') return (
          <View key={n} style={{ height: H, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: wide, height: Math.min(H - 4, size * 1.9), alignItems: 'center', justifyContent: 'center' }}>
              <Ornament width={wide} height={Math.min(H - 4, size * 1.9)} color={t.gold} />
              <Text allowFontScaling={false} style={[word, { color: t.tx }]}>{`سُورَةُ ${surahName(x.s)}`}</Text>
            </View>
          </View>
        );
        const need = size * (x.em + (x.count - 1) * GAP), k = Math.min(x.center ? 1 : 1.12, wide / need), items: React.ReactNode[] = [];
        x.parts.forEach(({ i, words, end }, a) => {
          const on = sel === i, bg = on ? t.soft : 'transparent', color = marks.includes(i) ? t.pri : t.tx;
          const all = end ? [...words, `\u06dd${arabic(ayahNo(i))}`] : words;
          all.forEach((w, b) => {
            // المسافة جوه الآية المختارة بتتلوّن معاها عشان التحديد يبان متصل
            if (a || b) items.push(<View key={`g${a}-${b}`} style={{ flexGrow: x.center ? 0 : 1, width: size * GAP, height: word.lineHeight, backgroundColor: b ? bg : 'transparent' }} />);
            items.push(<Text key={`${a}-${b}`} allowFontScaling={false} suppressHighlighting onPress={() => onAyah(i)} style={[word, { color: end && b === all.length - 1 ? (marks.includes(i) ? t.pri : t.gold) : color, backgroundColor: bg }]}>{w}</Text>);
          });
        });
        return <View key={n} style={{ height: H, alignItems: 'center', justifyContent: 'center' }}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', width: wide / k, transform: [{ scaleX: k }] }}>{items}</View></View>;
      })}
    </View>
  );
});

/** ورقة واحدة بإطارها، بتتحرك كلها مع الإصبع */
const Leaf = memo(function Leaf({ page, w, h, size, sel, marks, onAyah }: { page: number; w: number; h: number; size: number; sel: number | null; marks: number[]; onAyah: (i: number) => void }) {
  const t = useTheme();
  if (size) return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 130, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
      <Flow page={page} size={size} width={Math.min(w, 620) - 36} sel={sel} marks={marks} onAyah={onAyah} />
    </ScrollView>
  );
  return (
    <View style={{ flex: 1, marginHorizontal: 5, borderWidth: 1.2, borderColor: t.gold, borderRadius: 10, padding: 2 }}>
      <View style={{ flex: 1, borderWidth: 0.6, borderColor: t.gold, borderRadius: 7, paddingVertical: 4, alignItems: 'center' }}>
        <MushafPage page={page} width={Math.min(w - 18, 760)} height={h - 18} sel={sel} marks={marks} onAyah={onAyah} />
      </View>
    </View>
  );
});

const ZOOM = [22, 25, 28, 32, 36, 40];
export default function Reader({ page: first, focus, track, onClose }: { page: number; focus: number | null; track: boolean; onClose: () => void }) {
  const t = useTheme(), ins = useSafeAreaInsets();
  const [page, setPage] = useState(first);
  const [sel, setSel] = useState<number | null>(focus);
  /** 0 = صفحة كاملة من غير سكرول، وأي رقم تاني = نص مكبّر */
  const [zoom, setZoom] = useState(() => store.get('quranZoom', 0));
  const [marks, setM] = useState(getMarks);
  const [saved, setSaved] = useState(false);
  const [explain, setExplain] = useState(false);
  const [area, setArea] = useState({ w: 0, h: 0 });
  /** الشريط: كل صفحة ليها مكان ثابت، والصفحة التالية على الشمال زي المصحف. x بيتحرك مع الإصبع. */
  const x = useRef(new Animated.Value(0)).current;
  const s = useRef({ page: first, to: first, from: null as number | null, w: 0 }).current;
  s.w = area.w;
  const [a] = pageRange(page), size = ZOOM[zoom - 1];

  const remember = (v: Stop) => { setLast(v); if (track) setStop(v); };
  /** الصفحة استقرت: نحفظ المكان ونجهّز اللي جنبها */
  const settle = () => {
    if (s.page === s.to) return;
    s.page = s.to; setPage(s.to); setSel(null); setSaved(false); remember({ page: s.to, i: pageRange(s.to)[0] });
  };
  const go = (to: number, v = 0) => {
    s.to = Math.max(1, Math.min(PAGES, to));
    Animated.spring(x, { toValue: (s.to - first) * s.w, velocity: v, useNativeDriver: true, stiffness: 260, damping: 32, mass: 1, overshootClamping: true, restDisplacementThreshold: 0.5, restSpeedThreshold: 5 }).start(({ finished }) => { if (finished) settle(); });
  };
  const turn = (d: number) => { settle(); go(s.page + d); };
  const drag = useRef({ go, settle }); drag.current = { go, settle };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) => g.numberActiveTouches === 1 && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
    // لو مسك الصفحة وهي لسه بتتحرك، تكمل من مكانها
    onPanResponderGrant: (_, g) => { s.from = null; drag.current.settle(); x.stopAnimation((v) => { s.from = v - g.dx; }); },
    onPanResponderMove: (_, g) => {
      if (s.from === null) return;
      const home = (s.page - first) * s.w, d = s.from + g.dx - home, edge = (d > 0 && s.page === PAGES) || (d < 0 && s.page === 1);
      x.setValue(home + (edge ? d * 0.25 : Math.max(-s.w, Math.min(s.w, d))));
    },
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (_, g) => {
      if (s.from === null) { drag.current.go(s.page); return; }
      const fast = Math.abs(g.vx) > 0.3 && g.vx * g.dx > 0;
      drag.current.go(s.page + (Math.abs(g.dx) > s.w * 0.3 || fast ? Math.sign(g.dx) : 0), g.vx * 1000);
    },
    onPanResponderTerminate: () => drag.current.go(s.page),
  })).current;
  // تغيّر عرض الشاشة (تابلت أو شاشة مقسومة): نرجّع الصفحة لمكانها
  useEffect(() => { x.stopAnimation(); x.setValue((s.page - first) * area.w); s.to = s.page; }, [area.w]);
  useEffect(() => { remember({ page: first, i: focus ?? pageRange(first)[0] }); }, []);
  useEffect(() => { const h = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; }); return () => h.remove(); }, [onClose]);

  const pick = useRef((i: number) => { setSel((s) => (s === i ? null : i)); setSaved(false); }).current;
  const step = (d: number) => { const n = Math.max(0, Math.min(ZOOM.length, zoom === 0 && d > 0 ? 2 : zoom === 2 && d < 0 ? 0 : zoom + d)); setZoom(n); store.set('quranZoom', n); };
  const toggleMark = (i: number) => { const n = marks.includes(i) ? marks.filter((m) => m !== i) : [i, ...marks]; setM(n); setMarks(n); };
  const full = zoom === 0;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 44 }}>
        <IconBtn icon={CaretRight} label="رجوع للفهرس" onPress={onClose} />
        <T numberOfLines={1} style={{ flex: 1, fontFamily: F.head, fontSize: 16 }}>{`سورة ${surahName(surahOf(a))}`}</T>
        <T mut style={{ fontSize: 12.5 }}>{`الجزء ${juzOf(a)}، ${hizbLabel(page)}`}</T>
        {zoom ? <IconBtn icon={MagnifyingGlassMinus} label={zoom === 2 ? 'رجوع للصفحة الكاملة' : 'تصغير الخط'} onPress={() => step(-1)} /> : null}
        <IconBtn icon={MagnifyingGlassPlus} label="تكبير الخط" onPress={() => step(1)} />
      </View>
      <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (w !== area.w || h !== area.h) setArea({ w, h }); }} {...pan.panHandlers}>
        {area.w ? (
          <Animated.View style={{ flex: 1, transform: [{ translateX: x }] }}>
            {[page - 1, page, page + 1].filter((p) => p >= 1 && p <= PAGES).map((p) => (
              <View key={p} accessibilityElementsHidden={p !== page} importantForAccessibility={p === page ? 'auto' : 'no-hide-descendants'} style={{ position: 'absolute', top: 0, bottom: 0, start: 0, width: area.w, transform: [{ translateX: -(p - first) * area.w }] }}>
                <Leaf page={p} w={area.w} h={area.h} size={full ? 0 : size ?? 25} sel={p === page ? sel : null} marks={marks} onAyah={pick} />
              </View>
            ))}
          </Animated.View>
        ) : null}
      </View>
      <View style={{ height: 40 + ins.bottom, paddingBottom: ins.bottom, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        <IconBtn icon={CaretRight} label="الصفحة السابقة" color={t.mut} onPress={() => turn(-1)} />
        <T style={{ fontFamily: F.semi, minWidth: 44, textAlign: 'center' }}>{arabic(page)}</T>
        <IconBtn icon={CaretLeft} label="الصفحة التالية" color={t.mut} onPress={() => turn(1)} />
      </View>
      {sel === null ? null : (
        <View style={{ position: 'absolute', left: 14, right: 14, bottom: ins.bottom + 10, maxWidth: 592, alignSelf: 'center' }}>
          <Glass liquid radius={26} style={{ padding: 10, backgroundColor: t.solid }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6 }}>
              <T style={{ flex: 1, fontFamily: F.semi }}>{ref(sel)}</T>
              <IconBtn icon={ShareNetwork} label="مشاركة الآية" onPress={() => { Share.share({ message: `﴿${quran().e[sel]}﴾ [${ref(sel)}]` }).catch(() => {}); }} />
              <IconBtn icon={X} label="إلغاء التحديد" onPress={() => setSel(null)} />
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Btn small pri icon={BookOpenText} title="التفسير" onPress={() => setExplain(true)} />
              <Btn small on={marks.includes(sel)} title="علامة" onPress={() => toggleMark(sel)} />
              <Btn small icon={saved ? Check : BookmarkSimple} title={saved ? 'اتحفظ' : 'وقفت هنا'} onPress={() => { setStop({ page, i: sel }); setSaved(true); }} />
            </View>
          </Glass>
        </View>
      )}
      {explain && sel !== null ? <Explain i={sel} onClose={() => setExplain(false)} /> : null}
    </View>
  );
}

/** وضع التكبير: نص متصل بسكرول */
function Flow({ page, size, width, sel, marks, onAyah }: { page: number; size: number; width: number; sel: number | null; marks: number[]; onAyah: (i: number) => void }) {
  const t = useTheme(), Q = quran(), [a, b] = pageRange(page);
  const blocks: { s: number | null; ids: number[] }[] = [];
  for (let i = a; i < b; i++) {
    const s = surahOf(i);
    if (Q.s[s][2] === i) blocks.push({ s, ids: [i] }); else if (!blocks.length) blocks.push({ s: null, ids: [i] }); else blocks[blocks.length - 1].ids.push(i);
  }
  const ink = { fontFamily: F.quran, fontSize: size, lineHeight: size * 2.05, color: t.tx, writingDirection: 'rtl' as const };
  return blocks.map((bl) => (
    <View key={bl.ids[0]}>
      {bl.s !== null ? (
        <View style={{ height: 54, justifyContent: 'center', marginTop: 10, marginBottom: 6 }}>
          <Ornament width={width} height={54} color={t.gold} />
          <Text accessibilityRole="header" style={{ fontFamily: F.quran, fontSize: 25, lineHeight: 50, textAlign: 'center', color: t.tx }}>{`سُورَةُ ${surahName(bl.s)}`}</Text>
        </View>
      ) : null}
      {bl.s !== null && bl.s !== 0 && bl.s !== 8 ? <Text style={[ink, { textAlign: 'center' }]}>{Q.a[0]}</Text> : null}
      <Text style={[ink, { textAlign: page < 3 ? 'center' : 'justify' }]}>
        {bl.ids.map((i) => (
          <Text key={i} suppressHighlighting onPress={() => onAyah(i)} style={{ backgroundColor: sel === i ? t.soft : 'transparent' }}>
            {Q.a[i]}<Text style={{ color: marks.includes(i) ? t.pri : t.gold }}>{`\u00a0\u06dd${arabic(ayahNo(i))}`}</Text>{' '}
          </Text>
        ))}
      </Text>
    </View>
  ));
}

function Explain({ i: first, onClose }: { i: number; onClose: () => void }) {
  const t = useTheme(), Q = quran(), [i, setI] = useState(first);
  const [tab, setTab] = useState<Tafsir>(() => (store.get<Tafsir>('tafsirTab', 'moyassar') === 'siraj' ? 'siraj' : 'moyassar'));
  const text = tafsir(tab, i), src = TAFSIR[tab];
  return (
    <Sheet title={ref(i)} onClose={onClose}>
      <Text style={{ fontFamily: F.quran, fontSize: 24, lineHeight: 50, color: t.tx, writingDirection: 'rtl', marginBottom: 12 }}>{Q.a[i]}<Text style={{ color: t.gold }}>{`\u00a0\u06dd${arabic(ayahNo(i))}`}</Text></Text>
      <Seg value={tab} onChange={(k) => { setTab(k); store.set('tafsirTab', k); }} items={(['siraj', 'moyassar'] as const).map((k) => [k, TAFSIR[k].tab] as const)} />
      {tab !== 'siraj' ? <Text style={{ fontFamily: F.reg, fontSize: 17, lineHeight: 33, color: t.tx, writingDirection: 'rtl' }}>{text}</Text>
        : !text ? <T mut>الكتاب مفيهوش كلمات غريبة في الآية دي. شوف «الشرح» لمعنى الآية.</T>
        : text.split('\n').filter(Boolean).map((l, n, all) => {
          const c = l.indexOf(':');
          return (
            <View key={n} style={{ paddingVertical: 10, borderBottomWidth: n < all.length - 1 ? 1 : 0, borderColor: t.hair }}>
              {c > 0 ? <Text style={{ fontFamily: F.amiri, fontSize: 21, lineHeight: 38, color: t.pri, writingDirection: 'rtl' }}>{l.slice(0, c).trim()}</Text> : null}
              <Text style={{ fontFamily: F.reg, fontSize: 16.5, lineHeight: 31, color: t.tx, writingDirection: 'rtl' }}>{l.slice(c + 1).trim()}</Text>
            </View>
          );
        })}
      <View style={{ marginTop: 16, borderTopWidth: 1, borderColor: t.hair, paddingTop: 10 }}><T mut>{`المصدر: ${src.name}، ${src.by}.`}</T></View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
        <Btn small disabled={i === 0} title="الآية السابقة" onPress={() => setI(i - 1)} />
        <Btn small disabled={i === Q.a.length - 1} title="الآية التالية" onPress={() => setI(i + 1)} />
      </View>
    </Sheet>
  );
}
