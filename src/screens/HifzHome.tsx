import React, { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { syncAlarms } from '../alarms';
import { dueParts, newPart, partSize, reciter, RECITERS, STEPS, type Hifz } from '../hifz';
import { CaretLeft, GearSix, MagnifyingGlass, Plus, Trash } from '../icons';
import { liveKb, live as engine, removeLive } from '../live';
import { daysTo } from '../plan';
import { norm, quran, surahName } from '../quran';
import { clearAudio, deleteRecs, getHifz, missingKb, setHifz, sizeText, spaceUsed } from '../recite';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { Btn, Card, Glass, H, IconBtn, num, Seg, Sheet, T } from '../ui';
import { partName } from './HifzSession';

const when = (d: number) => (d <= 0 ? 'ميعاد مراجعته النهارده' : d === 1 ? 'المراجعة بكرة' : d === 2 ? 'المراجعة بعد يومين' : `المراجعة بعد ${d} ${d < 11 ? 'أيام' : 'يوم'}`);

export default function HifzHome({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useTheme(), day = store.dayKey();
  const [h, setH] = useState(getHifz), [open, setOpen] = useState<'new' | 'set' | null>(null);
  const put = (p: Partial<Hifz>) => { const n = { ...getHifz(), ...p }; setHifz(n); setH(n); };
  const due = dueParts(h, day), rest = h.parts.filter((p) => p.due > day).sort((a, b) => a.due.localeCompare(b.due));
  const del = (id: string) => Alert.alert('حذف المقطع؟', 'هيتشال من خطة المراجعة مع تسجيله.', [{ text: 'إلغاء', style: 'cancel' }, { text: 'حذف', style: 'destructive', onPress: () => { deleteRecs(getHifz().recs.filter((r) => r.part === id)); put({ parts: getHifz().parts.filter((p) => p.id !== id) }); syncAlarms(); } }]);
  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}><H>{due.length ? `عندك ${due.length === 1 ? 'مقطع' : due.length === 2 ? 'مقطعين' : `${due.length} ${due.length < 11 ? 'مقاطع' : 'مقطع'}`} للنهارده` : h.parts.length ? 'خلصت مراجعة النهارده' : 'ابدأ حفظ'}</H><T mut>{h.parts.length ? reciter(h.reciter).name : 'اسمع وكرر، وسمّع بصوتك، وراجع في ميعادك.'}</T></View>
          <IconBtn icon={GearSix} color={t.mut} label="القارئ والمساحة" onPress={() => setOpen('set')} />
        </View>
        <Btn solo pri icon={Plus} title="مقطع جديد" style={{ marginTop: 10 }} onPress={() => setOpen('new')} />
      </Card>
      {[...due, ...rest].map((p) => {
        const left = daysTo(day, p.due), weak = Object.values(p.weak).reduce((a, l) => a + l.length, 0);
        return (
          <Pressable key={p.id} accessibilityRole="button" onPress={() => onOpen(p.id)}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <H>{`سورة ${partName(p)}`}</H>
                <T style={{ fontSize: 13, lineHeight: 21, color: left <= 0 ? t.pri : t.mut }}>{when(left)}{weak ? <Text style={{ color: t.warn }}>{`، ${weak} ${weak > 10 || weak === 1 ? 'كلمة' : 'كلمات'} محتاجة تركيز`}</Text> : null}</T>
                <View accessibilityLabel={`المستوى ${p.stage} من ${STEPS.length}`} style={{ flexDirection: 'row', gap: 4, marginTop: 8 }}>{STEPS.map((_, n) => <View key={n} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: n < p.stage ? t.pri : t.soft }} />)}</View>
              </View>
              <IconBtn icon={Trash} color={t.mut} label={`حذف ${partName(p)}`} onPress={() => del(p.id)} />
              <CaretLeft size={18} color={t.mut} weight="bold" />
            </Card>
          </Pressable>
        );
      })}
      {open === 'new' ? <NewPart h={h} onClose={() => setOpen(null)} onAdd={(a, b) => { const id = `h${Date.now().toString(36)}`; put({ parts: [...getHifz().parts, newPart(a, b, day, id)] }); syncAlarms(); setOpen(null); onOpen(id); }} /> : null}
      {open === 'set' ? <Setup h={h} put={put} onClose={() => { setH(getHifz()); setOpen(null); }} /> : null}
    </>
  );
}

function NewPart({ h, onAdd, onClose }: { h: Hifz; onAdd: (from: number, to: number) => void; onClose: () => void }) {
  const t = useTheme(), Q = quran(), [s, setS] = useState<number | null>(null), [find, setFind] = useState(''), [a, setA] = useState(1), [b, setB] = useState(5);
  const box = { flex: 1, minHeight: 52, borderRadius: 16, backgroundColor: t.soft, paddingHorizontal: 16, color: t.tx, fontFamily: F.bold, fontSize: 18, textAlign: 'center' as const };
  if (s === null) {
    const q = norm(find), l = Q.s.map((x, n) => ({ x, n })).filter(({ x, n }) => !q || norm(x[0]).includes(q) || String(n + 1) === q);
    // الأقصر الأول: جزء عم هو البداية المعتادة للحفظ
    const show = q ? l : [...l].reverse();
    return (
      <Sheet title="اختار السورة" onClose={onClose}>
        <Glass radius={99} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginBottom: 12, gap: 10 }}><MagnifyingGlass size={19} color={t.mut} weight="bold" /><TextInput value={find} onChangeText={setFind} placeholder="اسم السورة أو رقمها" placeholderTextColor={t.mut} style={{ flex: 1, minHeight: 48, color: t.tx, fontFamily: F.reg, fontSize: 15 }} /></Glass>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{show.map(({ x, n }) => <Btn key={n} small solo title={x[0]} onPress={() => { setS(n); setA(1); setB(Math.min(x[3], x[3] <= 11 ? x[3] : 5)); }} />)}</View>
      </Sheet>
    );
  }
  const [, , first, count] = Q.s[s], fix = (v: string) => Math.max(0, Math.min(count, Number(v.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/\D/g, '')) || 0));
  const bad = !a || !b || b < a ? 'رقم آخر آية لازم يكون بعد أول آية.' : b - a + 1 > 50 ? 'المقطع كبير. قسّمه لمقاطع لحد 50 آية.' : '', kb = bad ? 0 : missingKb(h.reciter, first + a - 1, first + b - 1);
  return (
    <Sheet title={`سورة ${surahName(s)}`} onClose={onClose}>
      <T mut style={{ marginBottom: 10 }}>{`${count} ${count < 11 ? 'آيات' : 'آية'}. ابدأ بمقطع صغير، من 3 إلى 7 آيات.`}</T>
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
        <View style={{ flex: 1 }}><T style={{ fontFamily: F.semi, marginBottom: 6 }}>من آية</T><TextInput accessibilityLabel="من آية" keyboardType="number-pad" value={a ? String(a) : ''} onChangeText={(v) => setA(fix(v))} style={[box, num]} /></View>
        <View style={{ flex: 1 }}><T style={{ fontFamily: F.semi, marginBottom: 6 }}>إلى آية</T><TextInput accessibilityLabel="إلى آية" keyboardType="number-pad" value={b ? String(b) : ''} onChangeText={(v) => setB(fix(v))} style={[box, num]} /></View>
      </View>
      {bad ? <T style={{ color: t.warn, marginBottom: 10 }}>{bad}</T> : <T mut style={{ marginBottom: 10 }}>{kb ? `التلاوة هتحتاج ${sizeText(kb)}، مرة واحدة.` : 'التلاوة موجودة على موبايلك.'}</T>}
      <Btn solo pri disabled={!!bad} title="ابدأ" onPress={() => onAdd(first + a - 1, first + b - 1)} />
      <Btn solo title="سورة تانية" style={{ marginTop: 8 }} onPress={() => setS(null)} />
    </Sheet>
  );
}

function Setup({ h, put, onClose }: { h: Hifz; put: (p: Partial<Hifz>) => void; onClose: () => void }) {
  const t = useTheme(), [sp, setSp] = useState(spaceUsed), [lk, setLk] = useState(liveKb);
  return (
    <Sheet title="القارئ والمساحة" onClose={onClose}>
      <H style={{ marginBottom: 4 }}>القارئ</H>
      {RECITERS.map((r) => {
        const on = h.reciter === r.id;
        return (
          <Pressable key={r.id} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => put({ reciter: r.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderBottomWidth: 1, borderColor: t.hair }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? t.pri : t.mut, alignItems: 'center', justifyContent: 'center' }}>{on ? <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: t.pri }} /> : null}</View>
            <View style={{ flex: 1 }}><T style={{ fontFamily: F.semi }}>{r.name}</T><T mut>{r.note}</T></View>
          </Pressable>
        );
      })}
      <T mut style={{ marginTop: 8 }}>التلاتة مرتّل برواية حفص، لأن المرتّل أوضح وأسرع في الحفظ من المجوّد. الآيات اللي بتحفظها بس هي اللي بتنزل.</T>
      <H style={{ marginTop: 20, marginBottom: 8 }}>مسح تسجيلاتك تلقائيًا</H>
      <Seg value={String(h.keepRec)} onChange={(k) => put({ keepRec: Number(k) })} items={[['1', 'بعد يوم'], ['7', 'أسبوع'], ['30', 'شهر'], ['0', 'لأ']]} />
      <H style={{ marginTop: 8, marginBottom: 8 }}>مسح التلاوات وملف السمع لو مش بتستخدمهم</H>
      <Seg value={String(h.keepAudio)} onChange={(k) => put({ keepAudio: Number(k) })} items={[['14', 'أسبوعين'], ['30', 'شهر'], ['90', '3 شهور'], ['0', 'لأ']]} />
      <H style={{ marginTop: 8, marginBottom: 4 }}>المساحة</H>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52 }}><T style={{ flex: 1 }}>{`التلاوات: ${sizeText(sp.audio)}`}</T><Btn small solo danger disabled={!sp.audio} title="مسح" onPress={() => { clearAudio(); setSp(spaceUsed()); }} /></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52 }}><T style={{ flex: 1 }}>{`تسجيلاتك: ${sizeText(sp.recs)}`}</T><Btn small solo danger disabled={!sp.recs} title="مسح" onPress={() => { deleteRecs(getHifz().recs); setSp(spaceUsed()); }} /></View>
      {engine ? <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52 }}><T style={{ flex: 1 }}>{`ملف السمع: ${lk ? sizeText(lk) : 'مش متنزّل'}`}</T><Btn small solo danger disabled={!lk} title="مسح" onPress={async () => { await removeLive(); setLk(liveKb()); }} /></View> : null}
      <T mut style={{ marginTop: 8 }}>المسح مش بيأثر على خطة حفظك ولا الكلمات اللي علّمت عليها. وحقوق كل تلاوة لصاحبها، والملفات من everyayah.com.</T>
    </Sheet>
  );
}
