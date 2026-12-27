import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { syncAlarms } from '../alarms';
import { NISAB, zakat, type Fin, type Gold, type Zakat } from '../finance';
import { hijri } from '../hijri';
import { CaretLeft, PencilSimple, Percent } from '../icons';
import { daysTo, parseDay } from '../plan';
import { getSettings } from '../prayer';
import { F, useTheme } from '../theme';
import { Btn, Card, H, Seg, Sheet, T, Toggle } from '../ui';
import { getZakat, hawl, setZakat } from '../worship';
import { Form, showDate } from './MoneyForms';

export default function ZakatCard({ fin, gold, day, cash, onPay, onGold, start, onStart }: { fin: Fin; gold: Gold | null; day: string; cash: (n: number) => string; onPay: (amt: number) => void; onGold: () => void; start?: boolean; onStart?: () => void }) {
  const t = useTheme(), [z, setZ] = useState(getZakat), [open, setOpen] = useState(false), [form, setForm] = useState<'more' | 'date' | 'pay' | null>(null);
  React.useEffect(() => { if (start) { setOpen(true); onStart?.(); } }, [start]);
  const put = (p: Partial<Zakat>) => { const n = { ...z, ...p }; setZ(n); setZakat(n); if ('start' in p) syncAlarms(); };
  const r = zakat(fin, gold, z), end = hawl(z), left = end ? daysTo(day, end) : null, ready = r.reached && left !== null && left <= 0;
  const flip = (id: string, use: boolean) => (z.on.includes(id) || fin.holdings.some((h) => h.id === id && h.type === 'estate') ? put({ on: use ? z.on.filter((x) => x !== id) : [...z.on, id] }) : put({ off: use ? [...z.off, id] : z.off.filter((x) => x !== id) }));
  const title = r.nisab === null ? 'محتاج سعر الذهب' : !r.reached ? 'لسه ماوصلتش النصاب' : ready ? `زكاتك ${cash(r.due)}` : 'وصلت النصاب';
  const sub = r.nisab === null ? 'اكتب سعر جرام الذهب، أو افتح النت مرة عشان يتحدّث.' : !r.reached ? `معاك ${cash(r.net)} من ${cash(r.nisab)}` : !z.start ? 'اكتب اليوم اللي وصلت فيه النصاب' : ready ? 'الحول تم على مالك' : `ميعادها ${showDate(end!)}، وبحساب دلوقتي ${cash(r.due)}`;
  if (form === 'more') return <Form title="مال تاني" submit="حفظ" onClose={() => setForm(null)} initial={{ goods: z.goods ? String(z.goods) : '', owed: z.owed ? String(z.owed) : '', owe: z.owe ? String(z.owe) : '' }}
    fields={[{ k: 'goods', label: 'بضاعة للتجارة بسعر البيع النهارده', type: 'money', optional: true }, { k: 'owed', label: 'فلوس ليك عند الناس', type: 'money', optional: true, hint: 'اللي ترجو رجوعها بس.' }, { k: 'owe', label: 'ديون عليك مش مسجلة هنا', type: 'money', optional: true }]}
    onSubmit={(v) => put({ goods: Number(v.goods) || 0, owed: Number(v.owed) || 0, owe: Number(v.owe) || 0 })} />;
  if (form === 'date') return <Form title="بداية الحول" submit="حفظ" onClose={() => setForm(null)} initial={{ d: z.start ?? day }} fields={[{ k: 'd', label: 'اليوم اللي مالك وصل فيه النصاب', type: 'date', hint: 'الزكاة بتيجي بعد سنة هجرية كاملة من اليوم ده. لو بتطلعها كل سنة، اكتب تاريخ آخر مرة.' }]}
    onSubmit={(v) => { if (v.d > day) return 'التاريخ ده لسه ماجاش'; put({ start: v.d }); }} onDelete={z.start ? () => put({ start: undefined }) : undefined} deleteNote="هيتمسح ميعاد الزكاة والتذكير." />;
  if (form === 'pay') return <Form title="دفعت الزكاة" submit="تسجيل" onClose={() => setForm(null)} initial={{ amt: r.due ? String(r.due) : '', w: 'y', full: ready || !z.start ? 'y' : 'n' }}
    fields={[{ k: 'amt', label: 'المبلغ', type: 'money' }, { k: 'w', label: 'يتخصم من رصيدك هنا', type: 'pick', opts: [['y', 'أيوه، سجّله مصروف'], ['n', 'لأ']] }, { k: 'full', label: 'كده خلصت زكاة السنة دي؟', type: 'pick', opts: [['y', 'أيوه'], ['n', 'لأ، ده جزء منها']], hint: 'لو أيوه، هيبدأ حول جديد.' }]}
    onSubmit={(v) => { const amt = Number(v.amt); put({ paid: [...z.paid, { date: day, amt }], start: v.full === 'y' ? end ?? day : z.start }); if (v.w === 'y') onPay(amt); }} />;
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Percent size={28} color={ready ? t.gold : t.pri} weight="bold" />
          <View style={{ flex: 1 }}><T mut>الزكاة</T><H>{title}</H><T mut>{sub}</T></View><CaretLeft size={18} color={t.mut} weight="bold" />
        </Card>
      </Pressable>
      {open ? (
        <Sheet title="حاسبة الزكاة" onClose={() => setOpen(false)}>
          <Text style={{ fontFamily: F.head, fontSize: 24, lineHeight: 38, color: ready ? t.gold : t.tx }}>{title}</Text>
          <T mut style={{ marginBottom: 10 }}>{sub}</T>
          {r.nisab === null ? <Btn solo pri title="سعر الذهب" onPress={() => { setOpen(false); onGold(); }} /> : (
            <View style={{ borderRadius: 18, backgroundColor: t.soft, padding: 14, gap: 6 }}>
              {([['المال اللي عليه زكاة', r.assets], ['ديون بتتخصم', -r.debts], ['الصافي', r.net], [`النصاب (${NISAB} جرام عيار ${z.karat})`, r.nisab], ['ربع العُشر 2.5%', r.reached ? r.due : 0]] as const).map(([l, n]) => <View key={l} style={{ flexDirection: 'row' }}><T style={{ flex: 1 }}>{l}</T><T style={{ fontFamily: F.semi }}>{cash(n)}</T></View>)}
            </View>
          )}
          <H style={{ marginTop: 18 }}>الحول</H>
          <T mut>{z.start ? `بدأ ${showDate(z.start)} (${hijri(parseDay(z.start), getSettings().hijri).text})، وبيتم ${showDate(end!)}. هنفكّرك قبله بأسبوع ويوم ما يتم.` : 'لازم يعدّي على المال سنة هجرية وهو فوق النصاب.'}</T>
          <Btn solo icon={PencilSimple} title={z.start ? 'تعديل التاريخ' : 'اكتب بداية الحول'} style={{ marginTop: 8 }} onPress={() => setForm('date')} />
          {r.reached ? <Btn solo pri={ready} title="دفعت الزكاة" style={{ marginTop: 8 }} onPress={() => setForm('pay')} /> : null}
          <H style={{ marginTop: 18 }}>بيتحسب إيه</H>
          {r.lines.length ? r.lines.map((x) => <Toggle key={x.id} label={x.name} sub={cash(x.amt)} on={x.use} onPress={() => flip(x.id, x.use)} />) : <T mut>لسه مفيش فلوس أو ذهب متسجلين في حساباتك.</T>}
          <Toggle label="خصم الديون اللي عليك" sub="ديون «حساباتي» والديون اللي تكتبها هنا" on={z.minusDebts} onPress={() => put({ minusDebts: !z.minusDebts })} last />
          <Btn solo icon={PencilSimple} title="بضاعة، أو فلوس ليك، أو ديون عليك" style={{ marginTop: 8 }} onPress={() => setForm('more')} />
          <H style={{ marginTop: 18, marginBottom: 8 }}>النصاب على عيار</H>
          <Seg value={String(z.karat) as '21' | '24'} onChange={(k) => put({ karat: Number(k) as 21 | 24 })} items={[['21', 'عيار 21'], ['24', 'عيار 24']]} />
          <T mut>{'دار الإفتاء المصرية بتقدّر النصاب بـ 85 جرام عيار 21، وعلماء تانيين بيقدّروه بعيار 24.\nذهب الزينة للّبس، والعقار، وديون الناس عليك وليك فيها تفصيل: اقفل أو افتح السطر حسب فتوى تثق فيها. الحاسبة للمساعدة، ومش بديل عن سؤال أهل العلم.'}</T>
          {z.paid.length ? <><H style={{ marginTop: 18 }}>اللي دفعته</H>{[...z.paid].reverse().slice(0, 10).map((x, i) => <View key={i} style={{ flexDirection: 'row', paddingVertical: 6 }}><T style={{ flex: 1 }}>{showDate(x.date)}</T><T style={{ fontFamily: F.semi }}>{cash(x.amt)}</T></View>)}</> : null}
        </Sheet>
      ) : null}
    </>
  );
}
