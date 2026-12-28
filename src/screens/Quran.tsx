import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { BookOpenText, BookmarkSimple, CaretLeft, CaretRight, Headphones, MagnifyingGlass, Play, Trash, X } from '../icons';
import { last as heard, playFrom, resume, usePlay } from '../player';
import { ayahNo, getLast, getMarks, getStop, juzOf, norm, pageOf, PAGES, quran, ref, search, setMarks, surahName, surahOf } from '../quran';
import { F, useTheme } from '../theme';
import { Bar, Btn, Card, Glass, H, IconBtn, num, Seg, T } from '../ui';
import HifzHome from './HifzHome';
import HifzSession from './HifzSession';
import Reader from './Reader';
import WirdCard, { wirdAfterReading } from './WirdCard';

type Tab = 's' | 'j' | 'm' | 'h';

export default function Quran({ onReader, pad, hifz, onHifz }: { onReader: (open: boolean) => void; pad: number; hifz?: boolean; onHifz?: () => void }) {
  const t = useTheme();
  const [tab, setTab] = useState<Tab>('s');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<{ page: number; i: number | null; track: boolean } | null>(null);
  const audio = usePlay(), spot = audio.on ? null : heard();
  const stop = getStop(), last = getLast(), marks = getMarks(), Q = quran();
  const found = useMemo(() => search(q), [q]);
  /** track: قراءة الختمة، فمكان الوقوف يتحرك مع الصفحات */
  const go = (i: number, hl = true, track = false) => { setOpen({ page: pageOf(i), i: hl ? i : null, track }); onReader(true); };
  const [seen, bump] = useState(0);
  // بعد قفل المصحف (وحفظ مكان الوقوف): الورد يتحسب لو خلص
  useEffect(() => { if (!open) { wirdAfterReading(); bump((n) => n + 1); } }, [open]);
  const [part, setPart] = useState<string | null>(null);
  useEffect(() => { if (hifz) { setQ(''); setTab('h'); onHifz?.(); } }, [hifz]);
  if (part) return <HifzSession key={part} id={part} onClose={() => { setPart(null); onReader(false); bump((n) => n + 1); }} />;
  if (open) return <Reader page={open.page} focus={open.i} track={open.track} onClose={() => { setOpen(null); onReader(false); }} />;

  const tabs = <Seg value={tab} onChange={setTab} items={[['s', 'السور'], ['j', 'الأجزاء'], ['m', 'العلامات'], ['h', 'الحفظ']]} />;
  const header = tab === 'h' && !q ? <>{tabs}<HifzHome key={seen} onOpen={(id) => { setPart(id); onReader(true); }} /></> : (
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
      <WirdCard key={seen} onRead={(p) => go(Q.p[p - 1], false, true)} />
      {audio.on ? null : (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Headphones size={28} color={t.pri} weight="fill" />
            <View style={{ flex: 1 }}>
              <H>استمع للقرآن</H>
              <T mut>{spot ? `وقفت عند سورة ${ref(spot.ayah)}` : 'زر التشغيل جنب أي سورة. بيفضل شغال والشاشة مقفولة.'}</T>
            </View>
            <Btn solo small pri icon={Play} title={spot ? 'كمّل' : 'شغّل'} onPress={resume} />
          </View>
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
      {q ? null : tabs}
    </>
  );
  type Item = { key: string; n: string; title: string; sub: string; i: number; quran?: boolean; del?: boolean; play?: boolean };
  let items: Item[];
  if (tab === 'h' && !q) items = [];
  else if (q) {
    const clean = norm(q).replace(/^سوره\s*/, '');
    const names = clean.length > 1 ? Q.s.map((s, n) => ({ s, n })).filter(({ s }) => norm(s[0]).includes(clean)) : [];
    items = [...names.map(({ s, n }) => ({ key: 's' + n, n: String(n + 1), title: `سورة ${s[0]}`, sub: `${s[1]}، ${s[3]} آية`, i: s[2], play: true })), ...found.map((i) => ({ key: 'a' + i, n: String(ayahNo(i)), title: Q.a[i], sub: `${surahName(surahOf(i))}، صفحة ${pageOf(i)}`, i, quran: true }))];
  } else if (tab === 's') items = Q.s.map((s, n) => ({ key: 's' + n, n: String(n + 1), title: s[0], sub: `${s[1]}، ${s[3]} آية، صفحة ${pageOf(s[2])}`, i: s[2], play: true }));
  else if (tab === 'j') items = Q.j.map((i, n) => ({ key: 'j' + n, n: String(n + 1), title: `الجزء ${n + 1}`, sub: `يبدأ من ${ref(i)}، صفحة ${pageOf(i)}`, i, play: true }));
  else items = marks.map((i) => ({ key: 'm' + i, n: String(ayahNo(i)), title: Q.a[i], sub: `${surahName(surahOf(i))}، صفحة ${pageOf(i)}`, i, quran: true, del: true }));
  return (
    <FlatList
      data={items} keyExtractor={(x) => x.key} keyboardShouldPersistTaps="handled" ListHeaderComponent={header} initialNumToRender={14}
      contentContainerStyle={{ padding: 16, paddingBottom: pad, width: '100%', maxWidth: 620, alignSelf: 'center' }}
      ListEmptyComponent={tab === 'h' && !q ? undefined : <Card><T mut style={{ textAlign: 'center' }}>{q ? 'مفيش نتيجة. جرّب كلمة أقصر.' : 'لسه مفيش علامات. اضغط على أي آية وانت بتقرا واختار «علامة».'}</T></Card>}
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
          {x.play ? <IconBtn icon={Play} weight="fill" color={t.pri} label={`استمع إلى ${tab === 's' || q ? 'سورة ' : ''}${x.title.replace(/^سورة /, '')}`} onPress={() => playFrom(x.i)} /> : null}
          {x.del ? <IconBtn icon={Trash} label="حذف العلامة" color={t.warn} onPress={() => { setMarks(marks.filter((m) => m !== x.i)); bump((n) => n + 1); }} /> : null}
        </Pressable>
      )}
    />
  );
}
