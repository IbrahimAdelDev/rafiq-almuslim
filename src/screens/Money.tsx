import React, { useEffect, useMemo, useState } from 'react';
import { Alert, AppState, Pressable, Text, View } from 'react-native';
import {
  addMonths, circleGot, circleMonth, circlePaid, circleTotal, debtLeft, debtPlan, dues, EMPTY, estimate, goalNeed, goalSaved, r2, sum, totals, verdict, ym,
  codeOf, gramPrice, holdingValue, portfolio, sellPart, wealth, withLocalPrice,
  type Bill, type Circle, type Debt, type Due, type Fin, type Goal, type Gold, type Holding, type Source, type Tx,
} from '../finance';
import { ageText, getGold, refreshGold, setGold, STALE } from '../gold';
import { ArrowsClockwise, Briefcase, CaretLeft, CaretRight, ChartLineUp, CoinVertical, Coins, HandCoins, Info, PencilSimple, PiggyBank, Plus, Receipt, ShieldCheck, Target, UsersThree, Wallet, Warning } from '../icons';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { Bar, Btn, Card, H, IconBtn, Seg, Sheet, T } from '../ui';
import ZakatCard from './ZakatCard';
import { Form, MONTHS, showDate, showMonth, type Field, type Values } from './MoneyForms';

const SPEND = ['أكل وبيت', 'مواصلات', 'فواتير', 'مشتريات', 'صحة', 'تعليم', 'ملابس', 'خروج', 'صدقة', 'أخرى'];
const EARN = ['مشروع برمجة', 'مكافأة', 'بيع', 'إيجار عقار', 'أرباح استثمار', 'هدية', 'أخرى'];
const opt = (l: string[]) => l.map((x) => [x, x] as [string, string]);
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
type Scope = 'm' | 'y' | 'l';
type Open = { f: 'menu' | 'setup' } | { f: 'out' | 'in'; tx?: Tx; source?: string } | { f: 'pay'; due: Due } | { f: 'save'; goal: Goal } | { f: 'got'; circle: Circle }
  | { f: 'source'; e?: Source } | { f: 'bill'; e?: Bill } | { f: 'debt'; e?: Debt } | { f: 'circle'; e?: Circle } | { f: 'goal'; e?: Goal } | { f: 'hold'; e?: Holding } | { f: 'add' | 'sell'; hold: Holding } | { f: 'gold' };
const HOLD: Record<Holding['type'], string> = { gold: 'ذهب', estate: 'عقار', cash: 'فلوس متحوّشة', other: 'استثمار تاني' };

export default function Money({ day, banner, zakat, onZakat }: { day: string; banner: (m: string) => void; zakat?: boolean; onZakat?: () => void }) {
  const t = useTheme();
  const [fin, setFin] = useState<Fin>(() => ({ ...EMPTY, ...store.get<Partial<Fin>>('fin', {}) }));
  const [scope, setScope] = useState<Scope>('m');
  const [month, setMonth] = useState(ym(day));
  const [open, setOpen] = useState<Open | null>(null);
  const [all, setAll] = useState(false);
  const [gold, setG] = useState(getGold);
  const [busy, setBusy] = useState(false);
  const loadGold = async (force = false) => { if (force) setBusy(true); const ok = await refreshGold(force); setG(getGold()); if (force) { setBusy(false); banner(ok ? 'اتحدّث سعر الذهب' : 'مفيش نت دلوقتي. آخر سعر محفوظ هو اللي شغال.'); } };
  useEffect(() => { loadGold(); const a = AppState.addEventListener('change', (x) => { if (x === 'active') loadGold(); }); return () => a.remove(); }, []);
  const put = (p: Partial<Fin>) => { const n = { ...fin, ...p }; setFin(n); store.set('fin', n); };
  const addTx = (x: Omit<Tx, 'id'>) => put({ tx: [...fin.tx, { ...x, id: id() }] });
  const upsert = <K extends 'sources' | 'bills' | 'debts' | 'circles' | 'goals' | 'holdings'>(k: K, e: Fin[K][number]) => { const l = fin[k] as { id: string }[]; put({ [k]: l.some((x) => x.id === e.id) ? l.map((x) => (x.id === e.id ? e : x)) : [...l, e] } as Partial<Fin>); };
  const remove = (k: 'sources' | 'bills' | 'debts' | 'circles' | 'goals' | 'holdings', i: string) => put({ [k]: (fin[k] as { id: string }[]).filter((x) => x.id !== i) } as Partial<Fin>);

  const cash = (n: number) => { const [a, b] = String(Math.abs(r2(n))).split('.'); return `${r2(n) < 0 ? '-' : ''}${a.replace(/\B(?=(\d{3})+$)/g, ',')}${b ? `.${b}` : ''} ${fin.currency}`; };
  const year = month.slice(0, 4), prefix = scope === 'm' ? month : scope === 'y' ? year : '';
  const sums = useMemo(() => totals(fin, prefix), [fin, prefix]);
  const v = useMemo(() => verdict(fin, day, cash), [fin, day]);
  const list = useMemo(() => (scope === 'm' ? dues(fin, month, day) : []), [fin, month, day, scope]);
  const tx = useMemo(() => fin.tx.filter((x) => x.date.startsWith(prefix)).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)), [fin, prefix]);
  const cats = useMemo(() => { const m = new Map<string, number>(); tx.forEach((x) => { if (x.k === 'out') m.set(x.cat, r2((m.get(x.cat) ?? 0) + x.amt)); }); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 6); }, [tx]);
  const goals = fin.goals.filter((g) => (scope === 'm' ? g.scope === 'm' && g.per === month : scope === 'y' ? g.scope === 'y' && g.per === year : g.scope === 'l'));
  const color = v.state === 'danger' ? t.warn : v.state === 'warn' ? t.amber : t.pri, VI = v.state === 'good' ? ShieldCheck : v.state === 'empty' ? Info : Warning;
  const step = (d: number) => setMonth(addMonths(month, scope === 'y' ? d * 12 : d));

  const Head = ({ title, add, label }: { title: string; add?: () => void; label?: string }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 4, paddingHorizontal: 6 }}><H style={{ flex: 1 }}>{title}</H>{add ? <IconBtn icon={Plus} color={t.pri} label={label ?? title} onPress={add} /> : null}</View>
  );
  const Line = ({ title, sub, right, warn, onPress, action, last }: { title: string; sub?: string; right?: string; warn?: boolean; onPress?: () => void; action?: React.ReactNode; last?: boolean }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: last ? 0 : 1, borderColor: t.hair }}>
      <Pressable disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} onPress={onPress} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}><T style={{ fontFamily: F.semi }}>{title}</T>{sub ? <T style={{ fontSize: 13, lineHeight: 21, color: warn ? t.warn : t.mut }}>{sub}</T> : null}</View>
        {right ? <T style={{ fontFamily: F.semi, fontVariant: ['tabular-nums'] }}>{right}</T> : null}
      </Pressable>
      {action}
    </View>
  );

  return (
    <>
      <Seg value={scope} onChange={(k) => { setScope(k); setAll(false); }} items={[['m', 'شهري'], ['y', 'سنوي'], ['l', 'العمر']]} />
      {scope === 'l' ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
          <IconBtn icon={CaretRight} label="السابق" onPress={() => step(-1)} />
          <H style={{ flex: 1, textAlign: 'center' }}>{scope === 'm' ? showMonth(month) : year}</H>
          <IconBtn icon={CaretLeft} label="التالي" onPress={() => step(1)} />
        </View>
      )}

      {scope !== 'm' || month === ym(day) ? (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <VI size={34} color={color} weight="fill" />
            <View style={{ flex: 1 }}><Text style={{ fontFamily: F.head, fontSize: 23, lineHeight: 36, color }}>{v.title}</Text></View>
          </View>
          {v.state === 'empty' ? <T mut style={{ marginTop: 6 }}>سجّل دخلك والتزاماتك ومصاريفك، والتطبيق يقولك وضعك ماشي إزاي وهتوصل لهدفك ولا لأ.</T> : (
            <>
              {v.notes.map((n) => <T key={n} style={{ marginTop: 6 }}>{n}</T>)}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, rowGap: 12 }}>
                {([['رصيدك الحالي', v.balance], ['دخل لسه متوقع', v.expectedIn], ['التزامات باقية', v.dueLeft], ['رصيد آخر الشهر', v.cashEnd]] as const).map(([l, n]) => (
                  <View key={l} style={{ width: '50%' }}><T mut>{l}</T><T style={{ fontFamily: F.bold, fontSize: 17, color: n < 0 ? t.warn : t.tx }}>{cash(n)}</T></View>
                ))}
              </View>
              {v.perDay > 0 ? <T style={{ marginTop: 12, color: t.pri, fontFamily: F.semi }}>{`تقدر تصرف لحد ${cash(v.perDay)} في اليوم لآخر الشهر.`}</T> : null}
            </>
          )}
        </Card>
      ) : null}

      <Btn pri solo icon={Plus} title="تسجيل جديد" style={{ marginBottom: 12 }} onPress={() => setOpen({ f: 'menu' })} />

      <Card>
        <View style={{ flexDirection: 'row' }}>
          {([['دخل', sums.inc, t.pri], ['مصروف', sums.out, t.warn], ['توفير', sums.save, t.gold]] as const).map(([l, n, c]) => (
            <View key={l} style={{ flex: 1 }}><T mut>{l}</T><T numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: F.bold, fontSize: 16, color: c }}>{cash(n)}</T></View>
          ))}
        </View>
        {scope === 'm' && fin.limit > 0 ? <View style={{ marginTop: 14, gap: 6 }}><Bar value={sums.out / fin.limit} color={sums.out > fin.limit ? t.warn : t.pri} /><T mut>{`صرفت ${cash(sums.out)} من حد ${cash(fin.limit)}`}</T></View> : null}
        {scope !== 'm' ? <Chart fin={fin} scope={scope} year={year} cash={cash} /> : null}
      </Card>

      {scope === 'm' ? (
        <>
          <Head title="المطلوب الشهر ده" label="إضافة التزام" add={() => setOpen({ f: 'bill' })} />
          <Card style={{ paddingVertical: 6 }}>
            {list.length ? list.map((x, i) => (
              <Line key={x.type + x.id + x.per} last={i === list.length - 1} title={x.name} warn={x.late} right={cash(x.amt)}
                sub={`${{ bill: 'التزام', debt: 'قسط دين', circle: 'جمعية' }[x.type]}، ${x.paid ? 'اتدفع' : x.late ? `متأخر من ${showDate(x.date)}` : showDate(x.date)}`}
                onPress={x.type === 'bill' ? () => setOpen({ f: 'bill', e: fin.bills.find((b) => b.id === x.id) }) : undefined}
                action={x.paid ? <ShieldCheck size={24} color={t.pri} weight="fill" /> : <Btn small solo title="دفعت" onPress={() => setOpen({ f: 'pay', due: x })} />} />
            )) : <T mut style={{ paddingVertical: 12 }}>إيجار، فواتير، اشتراكات: ضيفها مرة واحدة وهتظهر هنا كل شهر.</T>}
          </Card>

          <Head title="الدخل المستمر" label="إضافة دخل مستمر" add={() => setOpen({ f: 'source' })} />
          <Card style={{ paddingVertical: 6 }}>
            {fin.sources.filter((x) => !x.stopped || sum(fin.tx, (y) => y.link?.id === x.id && ym(y.date) === month)).map((x, i, l) => {
              const got = sum(fin.tx, (y) => y.link?.t === 'source' && y.link.id === x.id && y.link.per === month);
              return <Line key={x.id} last={i === l.length - 1} title={x.name} sub={got ? `استلمت ${cash(got)}` : `متوقع حوالي ${cash(estimate(fin, x, month))}`} onPress={() => setOpen({ f: 'source', e: x })} action={<Btn small solo title={got ? 'زيادة' : 'استلمت'} onPress={() => setOpen({ f: 'in', source: x.id })} />} />;
            })}
            {fin.sources.length ? null : <T mut style={{ paddingVertical: 12 }}>مرتب أو دخل بييجي كل شهر، حتى لو مبلغه بيتغيّر. فلوس المشاريع سجّلها من «تسجيل جديد».</T>}
          </Card>
        </>
      ) : null}

      {scope !== 'y' && fin.debts.length ? <Head title="الديون" label="إضافة دين" add={() => setOpen({ f: 'debt' })} /> : null}
      {scope !== 'y' ? fin.debts.map((d) => {
        const p = debtPlan(fin, d, day), paid = r2(d.total - p.left);
        return (
          <Card key={d.id}>
            <Line last title={d.name} sub={p.left ? `فاضل ${cash(p.left)}، آخر ميعاد ${showDate(d.due)}` : 'اتسدد بالكامل'} warn={p.left > 0 && d.due < day} onPress={() => setOpen({ f: 'debt', e: d })} action={<PencilSimple size={18} color={t.mut} />} />
            <Bar value={paid / d.total} />
            {p.left ? <T style={{ marginTop: 10, color: p.ok ? t.tx : t.warn }}>{p.ok ? `محتاج ${cash(p.perMonth)} في الشهر لمدة ${p.months} شهر، ودخلك يكفي.` : `محتاج ${cash(p.perMonth)} في الشهر، وده أكتر من المتاح من دخلك. ${p.suggest ? `المدة اللي تناسبك حوالي ${p.suggest} شهر.` : 'دخلك الحالي كله رايح للمصاريف والالتزامات، فمحتاج تقلل مصروف أو تزود دخل.'}`}</T> : null}
          </Card>
        );
      }) : null}

      {scope !== 'y' && fin.circles.length ? <Head title="الجمعيات" label="إضافة جمعية" add={() => setOpen({ f: 'circle' })} /> : null}
      {scope !== 'y' ? fin.circles.map((c) => {
        const got = circleGot(fin, c), paid = circlePaid(fin, c), m = circleMonth(c);
        return (
          <Card key={c.id}>
            <Line last title={c.name} sub={`${cash(c.monthly)} كل شهر لمدة ${c.months} شهر`} onPress={() => setOpen({ f: 'circle', e: c })} action={<PencilSimple size={18} color={t.mut} />} />
            <Bar value={paid / circleTotal(c)} />
            <T mut style={{ marginTop: 8 }}>{`دفعت ${cash(paid)} من ${cash(circleTotal(c))}`}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
              <T style={{ flex: 1 }}>{got ? `قبضت ${cash(got)}` : `دورك في ${showMonth(m)}، هتقبض ${cash(circleTotal(c))}`}</T>
              {!got && m <= ym(day) ? <Btn small solo title="قبضتها" onPress={() => setOpen({ f: 'got', circle: c })} /> : null}
            </View>
          </Card>
        );
      }) : null}

      <Head title={scope === 'm' ? 'أهداف الشهر' : scope === 'y' ? 'أهداف السنة' : 'أهداف العمر'} label="إضافة هدف" add={() => setOpen({ f: 'goal' })} />
      {goals.length ? goals.map((g) => {
        const s = goalSaved(fin, g), need = goalNeed(fin, g, ym(day)), done = s >= g.target;
        return (
          <Card key={g.id}>
            <Line last title={g.name} sub={done ? 'وصلت لهدفك' : `${cash(s)} من ${cash(g.target)}${g.due && g.scope === 'l' ? `، لحد ${showDate(g.due)}` : ''}`} onPress={() => setOpen({ f: 'goal', e: g })} action={done ? <ShieldCheck size={24} color={t.pri} weight="fill" /> : <Btn small solo title="وفّرت" onPress={() => setOpen({ f: 'save', goal: g })} />} />
            <Bar value={s / g.target} color={t.gold} />
            {!done && need > 0 ? <T mut style={{ marginTop: 8 }}>{`محتاج توفّر ${cash(need)} كمان الشهر ده عشان توصل في ميعادك.`}</T> : null}
          </Card>
        );
      }) : <Card><T mut>{scope === 'm' ? 'حدد مبلغ تحب توفره الشهر ده.' : scope === 'y' ? 'هدف تحب توصله قبل آخر السنة.' : 'هدف كبير زي شقة أو حج أو مشروع.'}</T></Card>}

      {scope !== 'y' ? (
        <>
          <Head title="الاستثمار والتحويش" label="إضافة استثمار أو تحويش" add={() => setOpen({ f: 'hold' })} />
          <Card>
            {fin.holdings.length ? (() => {
              const p = portfolio(fin, gold);
              return (
                <View style={{ marginBottom: 6 }}>
                  <T mut>القيمة دلوقتي</T>
                  <T style={{ fontFamily: F.bold, fontSize: 23, lineHeight: 36 }}>{cash(p.value)}</T>
                  {p.gain ? <T style={{ color: p.gain > 0 ? t.pri : t.warn, fontFamily: F.semi }}>{`${p.gain > 0 ? 'مكسب' : 'خسارة'} ${cash(Math.abs(p.gain))} عن اللي دفعته`}</T> : null}
                  <T mut style={{ marginTop: 4 }}>{`مع رصيدك وتوفير أهدافك: ${cash(wealth(fin, gold))}`}</T>
                </View>
              );
            })() : <T mut>ذهب أو عقار أو فلوس شايلها على جنب. سجّلها وتابع قيمتها ومكسبها.</T>}
            {fin.holdings.map((h, i, l) => {
              const v = holdingValue(h, gold, fin.currency), gain = r2(v - h.cost);
              return <Line key={h.id} last={i === l.length - 1} title={h.name} right={cash(v)} sub={`${h.type === 'gold' ? `${h.grams} جرام عيار ${h.karat}` : HOLD[h.type]}${gain && h.type !== 'cash' ? `، ${gain > 0 ? 'مكسب' : 'خسارة'} ${cash(Math.abs(gain))}` : ''}`} onPress={() => setOpen({ f: 'hold', e: h })} action={<Btn small solo title={h.type === 'cash' ? 'إيداع أو سحب' : 'بيع'} onPress={() => setOpen({ f: h.type === 'cash' ? 'add' : 'sell', hold: h })} />} />;
            })}
          </Card>
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <CoinVertical size={26} color={t.gold} weight="fill" />
              <View style={{ flex: 1 }}><T style={{ fontFamily: F.semi }}>سعر جرام الذهب</T><T style={{ fontSize: 13, lineHeight: 21, color: gold?.at && Date.now() - gold.at > STALE ? t.warn : t.mut }}>{busy ? 'بنحدّث السعر' : gold?.at ? `${ageText(gold.at)}${Date.now() - gold.at > STALE ? '. افتح النت عشان يتحدّث' : ''}` : 'محتاج نت أول مرة'}</T></View>
              <IconBtn icon={ArrowsClockwise} color={t.pri} label="تحديث سعر الذهب" onPress={() => { if (!busy) loadGold(true); }} />
            </View>
            {gramPrice(gold, fin.currency, 21) !== null ? (
              <View style={{ flexDirection: 'row', marginTop: 10 }}>{[24, 21, 18].map((k) => <View key={k} style={{ flex: 1 }}><T mut>{`عيار ${k}`}</T><T numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: F.bold, fontSize: 16 }}>{cash(Math.round(gramPrice(gold, fin.currency, k)!))}</T></View>)}</View>
            ) : !codeOf(fin.currency) ? <T mut style={{ marginTop: 8 }}>{`مش لاقيين سعر لعملة «${fin.currency}». اكتب سعر الجرام عندك.`}</T> : null}
            <T mut style={{ marginTop: 10 }}>{gold?.adj ? 'متظبط على سعر الصاغة اللي كتبته، ومن غير مصنعية.' : 'سعر عالمي تقريبي من غير مصنعية، وممكن يفرق عن الصاغة شوية.'}</T>
            <Btn small solo title={gold?.adj || gold?.manual ? 'تعديل سعر الصاغة' : 'اكتب سعر الصاغة عندك'} style={{ marginTop: 10 }} onPress={() => setOpen({ f: 'gold' })} />
          </Card>
        </>
      ) : null}

      {scope !== 'y' ? <ZakatCard fin={fin} gold={gold} day={day} cash={cash} start={zakat} onStart={onZakat} onGold={() => setOpen({ f: 'gold' })} onPay={(amt) => { addTx({ k: 'out', amt, date: day, cat: 'زكاة' }); banner('تقبل الله منك'); }} /> : null}

      {cats.length ? (
        <>
          <Head title="مصاريفك راحت فين" />
          <Card style={{ gap: 12 }}>{cats.map(([c, n]) => <View key={c} style={{ gap: 5 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>{c}</T><T style={{ fontFamily: F.semi }}>{cash(n)}</T></View><Bar value={n / cats[0][1]} /></View>)}</Card>
        </>
      ) : null}

      <Head title="كل الحركات" />
      <Card style={{ paddingVertical: 6 }}>
        {tx.length ? tx.slice(0, all ? undefined : 25).map((x, i, l) => (
          <View key={x.id}>
            {i === 0 || l[i - 1].date !== x.date ? <T style={{ fontFamily: F.semi, fontSize: 13, color: t.pri, paddingTop: 10 }}>{showDate(x.date)}</T> : null}
            <Line last={i === l.length - 1} title={x.note || x.cat} sub={x.note ? x.cat : undefined} right={`${x.k === 'in' || x.amt < 0 ? '+' : '-'} ${cash(Math.abs(x.amt))}`} onPress={x.link?.t === 'holding' ? () => Alert.alert('حذف الحركة؟', 'هتتشال من رصيدك بس. الاستثمار نفسه مش هيتغيّر، عدّله من مكانه.', [{ text: 'إلغاء', style: 'cancel' }, { text: 'حذف', style: 'destructive', onPress: () => put({ tx: fin.tx.filter((y) => y.id !== x.id) }) }]) : () => setOpen({ f: x.k === 'in' ? 'in' : 'out', tx: x })} />
          </View>
        )) : <T mut style={{ paddingVertical: 12 }}>لسه مفيش حركات في الفترة دي.</T>}
        {!all && tx.length > 25 ? <Btn small solo title={`عرض الكل (${tx.length})`} style={{ marginVertical: 8 }} onPress={() => setAll(true)} /> : null}
      </Card>
      {open ? <Forms open={open} setOpen={setOpen} fin={fin} day={day} month={month} put={put} addTx={addTx} upsert={upsert} remove={remove} banner={banner} cash={cash} setG={setG} /> : null}
    </>
  );
}

function Chart({ fin, scope, year, cash }: { fin: Fin; scope: Scope; year: string; cash: (n: number) => string }) {
  const t = useTheme(), [sel, setSel] = useState<number | null>(null);
  const keys = scope === 'y' ? MONTHS.map((_, i) => `${year}-${String(i + 1).padStart(2, '0')}`) : [...new Set(fin.tx.map((x) => x.date.slice(0, 4)))].sort().slice(-8);
  const rows = keys.map((k) => totals(fin, k)), max = Math.max(1, ...rows.flatMap((r) => [r.inc, r.out]));
  if (!keys.length) return null;
  return (
    <View style={{ marginTop: 16 }}>
      <View style={{ flexDirection: 'row', height: 110, alignItems: 'flex-end' }}>
        {rows.map((r, i) => (
          <Pressable key={keys[i]} accessibilityRole="button" accessibilityLabel={`${scope === 'y' ? MONTHS[i] : keys[i]}: دخل ${cash(r.inc)}، مصروف ${cash(r.out)}`} onPress={() => setSel(sel === i ? null : i)} style={{ flex: 1, height: 110, justifyContent: 'flex-end', alignItems: 'center', borderRadius: 8, backgroundColor: sel === i ? t.soft : 'transparent' }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
              <View style={{ width: 7, height: Math.max(2, (r.inc / max) * 84), borderRadius: 3, backgroundColor: t.pri }} /><View style={{ width: 7, height: Math.max(2, (r.out / max) * 84), borderRadius: 3, backgroundColor: t.warn }} />
            </View>
            <T mut style={{ fontSize: 10.5, lineHeight: 18 }}>{scope === 'y' ? i + 1 : keys[i]}</T>
          </Pressable>
        ))}
      </View>
      <T mut style={{ marginTop: 6 }}>{sel === null ? 'أخضر دخل، أحمر مصروف. اضغط على أي عمود للتفاصيل.' : `${scope === 'y' ? MONTHS[sel] : keys[sel]}: دخل ${cash(rows[sel].inc)}، مصروف ${cash(rows[sel].out)}`}</T>
    </View>
  );
}

function Forms({ open: o, setOpen, fin, day, month, put, addTx, upsert, remove, banner, cash, setG }: {
  open: Open; setOpen: (o: Open | null) => void; fin: Fin; day: string; month: string; put: (p: Partial<Fin>) => void; addTx: (x: Omit<Tx, 'id'>) => void;
  upsert: <K extends 'sources' | 'bills' | 'debts' | 'circles' | 'goals' | 'holdings'>(k: K, e: Fin[K][number]) => void; remove: (k: 'sources' | 'bills' | 'debts' | 'circles' | 'goals' | 'holdings', i: string) => void; banner: (m: string) => void; cash: (n: number) => string; setG: (g: Gold) => void;
}) {
  const t = useTheme(), close = () => setOpen(null);
  // لو المستخدم واقف على شهر تاني، التاريخ الافتراضي يبقى فيه
  const date = ym(day) === month ? day : `${month}-01`;
  const money: Field = { k: 'amt', label: `المبلغ (${fin.currency})`, type: 'money', ph: '0' }, when: Field = { k: 'date', label: 'التاريخ', type: 'date' }, note: Field = { k: 'note', label: 'ملاحظة', type: 'text', optional: true };
  const editTx = (x: Tx, v: Values, cat: string, link: Tx['link']) => put({ tx: fin.tx.map((y) => (y.id === x.id ? { ...y, amt: Number(v.amt), date: v.date, cat, note: v.note || undefined, link } : y)) });
  const delTx = (x: Tx) => () => put({ tx: fin.tx.filter((y) => y.id !== x.id) });

  if (o.f === 'menu') {
    const items: [string, string, typeof Wallet, Open][] = [
      ['مصروف', 'حاجة اشتريتها أو صرفت عليها', Receipt, { f: 'out' }], ['دخل', 'مرتب أو فلوس مشروع', Coins, { f: 'in' }], ['دخل مستمر', 'مصدر بييجي كل شهر', Briefcase, { f: 'source' }], ['التزام', 'إيجار، فاتورة، اشتراك', Wallet, { f: 'bill' }],
      ['دين', 'فلوس عليك ومدة سدادها', HandCoins, { f: 'debt' }], ['جمعية', 'الدفع الشهري ودورك', UsersThree, { f: 'circle' }], ['هدف', 'شهري أو سنوي أو للعمر', Target, { f: 'goal' }], ['استثمار أو تحويش', 'ذهب، عقار، فلوس متشالة', ChartLineUp, { f: 'hold' }], ['إعداد الحسابات', 'رصيدك الحالي والعملة وحد الصرف', PiggyBank, { f: 'setup' }],
    ];
    return (
      <Sheet title="تسجيل جديد" onClose={close}>
        {items.map(([a, b, I, to]) => (
          <Pressable key={a} accessibilityRole="button" onPress={() => setOpen(to)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 62, borderBottomWidth: 1, borderColor: t.hair, opacity: pressed ? 0.6 : 1 })}>
            <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}><I size={22} color={t.pri} weight="fill" /></View>
            <View style={{ flex: 1 }}><T style={{ fontFamily: F.semi }}>{a}</T><T mut>{b}</T></View><CaretLeft size={16} color={t.mut} weight="bold" />
          </Pressable>
        ))}
      </Sheet>
    );
  }
  const K = JSON.stringify([o.f, 'tx' in o ? o.tx?.id : 0]);
  switch (o.f) {
    case 'setup': return <Form key={K} title="إعداد الحسابات" submit="حفظ" onClose={close} initial={{ opening: fin.opening ? String(fin.opening) : '', currency: fin.currency, limit: fin.limit ? String(fin.limit) : '' }}
      fields={[{ k: 'opening', label: 'الفلوس اللي معاك قبل ما تبدأ التسجيل', type: 'money', optional: true, ph: '0' }, { k: 'limit', label: 'حد المصروف الشهري', type: 'money', optional: true, hint: 'هننبهك لو عدّيته.' }, { k: 'currency', label: 'العملة', type: 'text' }]}
      onSubmit={(v) => put({ opening: Number(v.opening) || 0, limit: Number(v.limit) || 0, currency: v.currency.slice(0, 6) })} />;
    case 'out': {
      const x = o.tx, locked = !!x?.link;
      return <Form key={K} title={x ? 'تعديل الحركة' : 'مصروف جديد'} submit="حفظ" onClose={close} initial={x ? { amt: String(x.amt), date: x.date, cat: x.cat, note: x.note ?? '' } : { date, cat: SPEND[0] }}
        fields={[money, ...(locked ? [] : [{ k: 'cat', label: 'النوع', type: 'pick', opts: opt(x && !SPEND.includes(x.cat) ? [x.cat, ...SPEND] : SPEND) } as Field]), when, { ...note, label: 'اشتريت إيه؟' }]}
        onDelete={x ? delTx(x) : undefined} onSubmit={(v) => (x ? editTx(x, v, v.cat, x.link) : addTx({ k: 'out', amt: Number(v.amt), date: v.date, cat: v.cat, note: v.note || undefined }))} />;
    }
    case 'in': {
      const x = o.tx, locked = x?.link && x.link.t !== 'source', active = fin.sources.filter((s) => !s.stopped || s.id === x?.link?.id);
      const src = (v: Values, d: string): Pick<Tx, 'cat' | 'link'> => { const s = fin.sources.find((y) => y.id === v.src); return s ? { cat: s.name, link: { t: 'source', id: s.id, per: ym(d) } } : { cat: v.cat }; };
      return <Form key={K} title={x ? 'تعديل الحركة' : 'دخل جديد'} submit="حفظ" onClose={close}
        initial={x ? { amt: String(x.amt), date: x.date, src: x.link?.t === 'source' ? x.link.id : 'one', cat: EARN.includes(x.cat) ? x.cat : 'أخرى', note: x.note ?? '' } : { date, src: o.source ?? active[0]?.id ?? 'one', cat: EARN[0] }}
        fields={[...(locked ? [] : [{ k: 'src', label: 'نوع الدخل', type: 'pick', opts: [...active.map((s) => [s.id, s.name] as [string, string]), ['one', 'غير مستمر']] } as Field, { k: 'cat', label: 'جاي منين؟', type: 'pick', opts: opt(EARN), show: (v) => v.src === 'one' } as Field]), money, when, { ...note, ph: 'مثلًا: دفعة أولى من موقع' }]}
        onDelete={x ? delTx(x) : undefined} onSubmit={(v) => { if (x) { const s = locked ? { cat: x.cat, link: x.link } : src(v, v.date); editTx(x, v, s.cat, s.link); } else addTx({ k: 'in', amt: Number(v.amt), date: v.date, note: v.note || undefined, ...src(v, v.date) }); }} />;
    }
    case 'pay': return <Form key={K} title={`دفع ${o.due.name}`} submit="تسجيل الدفع" onClose={close} initial={{ amt: String(o.due.amt), date: day }} fields={[money, when]}
      onSubmit={(v) => { addTx({ k: 'out', amt: Number(v.amt), date: v.date, cat: { bill: 'التزامات', debt: 'سداد دين', circle: 'جمعية' }[o.due.type], note: o.due.name, link: { t: o.due.type, id: o.due.id, per: o.due.per } }); }} />;
    case 'got': return <Form key={K} title={`قبض ${o.circle.name}`} submit="تسجيل القبض" onClose={close} initial={{ amt: String(circleTotal(o.circle)), date: day }} fields={[money, when]}
      onSubmit={(v) => addTx({ k: 'in', amt: Number(v.amt), date: v.date, cat: 'قبض جمعية', note: o.circle.name, link: { t: 'circle', id: o.circle.id } })} />;
    case 'save': return <Form key={K} title={`توفير لـ ${o.goal.name}`} submit="حفظ" onClose={close} initial={{ date: day }} fields={[money, when]}
      onSubmit={(v) => { addTx({ k: 'save', amt: Number(v.amt), date: v.date, cat: 'توفير', note: o.goal.name, link: { t: 'goal', id: o.goal.id } }); if (goalSaved(fin, o.goal) + Number(v.amt) >= o.goal.target) banner(`وصلت لهدف ${o.goal.name}`); }} />;
    case 'source': { const e = o.e; return <Form key={K} title={e ? 'تعديل الدخل المستمر' : 'دخل مستمر'} submit="حفظ" onClose={close} initial={e ? { name: e.name, amt: String(e.expected), date: e.from, on: e.stopped ? '0' : '1' } : { date }}
      fields={[{ k: 'name', label: 'الاسم', type: 'text', ph: 'مثلًا: المرتب' }, { ...money, label: 'المتوقع في الشهر', hint: 'رقم تقريبي. بعد أول شهور هنحسب المتوسط من اللي بتقبضه فعلًا.' }, { ...when, label: 'بيبدأ من' }, ...(e ? [{ k: 'on', label: 'الحالة', type: 'pick', opts: [['1', 'مستمر'], ['0', 'وقف']] } as Field] : [])]}
      onDelete={e ? () => remove('sources', e.id) : undefined} deleteNote="المبالغ اللي استلمتها هتفضل متسجلة." onSubmit={(v) => upsert('sources', { id: e?.id ?? id(), name: v.name, expected: Number(v.amt), from: v.date, stopped: v.on === '0' })} />; }
    case 'bill': { const e = o.e; return <Form key={K} title={e ? 'تعديل الالتزام' : 'التزام جديد'} submit="حفظ" onClose={close} initial={e ? { name: e.name, amt: String(e.amt), every: e.every, date: e.date, on: e.stopped ? '0' : '1' } : { every: 'm', date }}
      fields={[{ k: 'name', label: 'الاسم', type: 'text', ph: 'مثلًا: إيجار الشقة' }, money, { k: 'every', label: 'بيتكرر', type: 'pick', opts: [['m', 'كل شهر'], ['y', 'كل سنة'], ['o', 'مرة واحدة']] }, { ...when, label: 'أول ميعاد دفع' }, ...(e ? [{ k: 'on', label: 'الحالة', type: 'pick', opts: [['1', 'شغال'], ['0', 'وقف']] } as Field] : [])]}
      onDelete={e ? () => remove('bills', e.id) : undefined} deleteNote="اللي دفعته قبل كده هيفضل متسجل." onSubmit={(v) => upsert('bills', { id: e?.id ?? id(), name: v.name, amt: Number(v.amt), every: v.every as Bill['every'], date: v.date, stopped: v.on === '0' })} />; }
    case 'debt': { const e = o.e, end = `${addMonths(ym(day), 5)}-01`; return <Form key={K} title={e ? 'تعديل الدين' : 'دين عليّا'} submit="حفظ" onClose={close} initial={e ? { name: e.name, amt: String(e.total), start: e.start, due: e.due } : { start: date, due: end }}
      fields={[{ k: 'name', label: 'لمين أو عشان إيه', type: 'text', ph: 'مثلًا: قسط اللابتوب' }, { ...money, label: `المبلغ كله (${fin.currency})` }, { k: 'start', label: 'أبدأ السداد من', type: 'date' }, { k: 'due', label: 'آخر ميعاد للسداد', type: 'date', hint: 'هنقسم المبلغ على الشهور، ونقولك دخلك يكفي ولا لأ.' }]}
      onDelete={e ? () => remove('debts', e.id) : undefined} deleteNote="اللي سددته هيفضل متسجل في الحركات."
      onSubmit={(v) => { if (v.due < v.start) return 'آخر ميعاد لازم يكون بعد البداية.'; if (e && Number(v.amt) < e.total - debtLeft(fin, e)) return `انت سددت ${cash(r2(e.total - debtLeft(fin, e)))} بالفعل، فالمبلغ الكلي لازم يكون أكبر.`; upsert('debts', { id: e?.id ?? id(), name: v.name, total: Number(v.amt), start: v.start, due: v.due }); }} />; }
    case 'circle': { const e = o.e; return <Form key={K} title={e ? 'تعديل الجمعية' : 'جمعية جديدة'} submit="حفظ" onClose={close} initial={e ? { name: e.name, amt: String(e.monthly), months: String(e.months), turn: String(e.turn), date: e.start } : { name: 'جمعية', date }}
      fields={[{ k: 'name', label: 'الاسم', type: 'text' }, { ...money, label: `الدفع الشهري (${fin.currency})` }, { k: 'months', label: 'مدتها كام شهر', type: 'int', max: 120, ph: '10' }, { k: 'turn', label: 'دورك في القبض رقم كام', type: 'int', max: 120, ph: '1' }, { ...when, label: 'أول شهر دفع' }]}
      onDelete={e ? () => remove('circles', e.id) : undefined} deleteNote="اللي دفعته أو قبضته هيفضل متسجل."
      onSubmit={(v) => { if (Number(v.turn) > Number(v.months)) return 'رقم دورك أكبر من مدة الجمعية.'; upsert('circles', { id: e?.id ?? id(), name: v.name, monthly: Number(v.amt), months: Number(v.months), turn: Number(v.turn), start: v.date }); }} />; }
    case 'gold': { const g = getGold(), p = gramPrice(g, fin.currency, 21); return <Form key={K} title="سعر الصاغة عندك" submit="حفظ" onClose={close} initial={{ amt: g?.manual && p ? String(p) : '' }}
      fields={[{ ...money, label: `سعر جرام عيار 21 (${fin.currency})`, optional: true, hint: 'اكتبه من غير مصنعية. التطبيق هيحسب باقي العيارات، ويفضل ماشي مع حركة السعر العالمي. سيبها فاضية عشان ترجع للسعر العالمي.' }]}
      onSubmit={(v) => { const n = withLocalPrice(getGold(), fin.currency, v.amt ? Number(v.amt) : null); setGold(n); setG(n); }} />; }
    case 'hold': {
      const e = o.e, links = e ? fin.tx.filter((x) => x.link?.t === 'holding' && x.link.id === e.id) : [];
      return <Form key={K} title={e ? 'تعديل' : 'استثمار أو تحويش'} submit="حفظ" onClose={close}
        initial={e ? { type: e.type, name: e.name, amt: String(e.cost), grams: String(e.grams ?? ''), karat: String(e.karat ?? 21), value: e.value ? String(e.value) : '', date: e.date } : { type: 'gold', karat: '21', date, from: '0', name: '' }}
        fields={[...(e ? [] : [{ k: 'type', label: 'النوع', type: 'pick', opts: Object.entries(HOLD) } as Field]), { k: 'name', label: 'الاسم', type: 'text', optional: true, ph: 'مثلًا: سبيكة 10 جرام' },
          { k: 'grams', label: 'الوزن بالجرام', type: 'money', show: (v) => v.type === 'gold' }, { k: 'karat', label: 'العيار', type: 'pick', opts: [['24', '24'], ['22', '22'], ['21', '21'], ['18', '18'], ['14', '14']], show: (v) => v.type === 'gold' },
          { ...money, label: `دفعت فيه كام (${fin.currency})`, hint: 'عشان نحسبلك المكسب والخسارة.' }, { k: 'value', label: 'قيمته دلوقتي', type: 'money', optional: true, hint: 'حدّثها كل فترة حسب سعر السوق.', show: (v) => v.type === 'estate' || v.type === 'other' }, { ...when, label: 'التاريخ' },
          ...(e ? [] : [{ k: 'from', label: 'الفلوس دي خرجت من رصيدك الحالي؟', type: 'pick', opts: [['0', 'لأ، كانت معايا قبل كده'], ['1', 'أيوه، اخصمها']] } as Field])]}
        onDelete={e ? () => put({ holdings: fin.holdings.filter((h) => h.id !== e.id), tx: fin.tx.filter((x) => !(x.link?.t === 'holding' && x.link.id === e.id)) }) : undefined}
        deleteNote={links.length ? 'هيتشال هو وحركاته، والفلوس اللي اتخصمت من رصيدك هترجعله. لو بعته استخدم زر البيع.' : 'لو بعته أو سحبته استخدم الزر اللي جنبه بدل الحذف.'}
        onSubmit={(v) => {
          const type = v.type as Holding['type'], cost = Number(v.amt), i = e?.id ?? id();
          const h: Holding = { id: i, type, name: v.name || (type === 'gold' ? `ذهب عيار ${v.karat}` : HOLD[type]), cost, date: v.date, ...(type === 'gold' ? { grams: Number(v.grams), karat: Number(v.karat) } : {}), ...(v.value && (type === 'estate' || type === 'other') ? { value: Number(v.value) } : {}) };
          if (e) { const first = links.find((x) => x.amt > 0), diff = r2(cost - e.cost); put({ holdings: fin.holdings.map((x) => (x.id === i ? h : x)), tx: first && diff ? fin.tx.map((x) => (x.id === first.id ? { ...x, amt: r2(x.amt + diff) } : x)).filter((x) => x.id !== first.id || x.amt > 0) : fin.tx }); }
          else put({ holdings: [...fin.holdings, h], tx: v.from === '1' ? [...fin.tx, { id: id(), k: 'save', amt: cost, date: v.date, cat: 'استثمار', note: h.name, link: { t: 'holding', id: i } }] : fin.tx });
        }} />;
    }
    case 'add': case 'sell': {
      const h = o.hold, isCash = h.type === 'cash', v0 = holdingValue(h, getGold(), fin.currency);
      return <Form key={K} title={isCash ? h.name : `بيع ${h.name}`} submit="حفظ" onClose={close} initial={{ dir: 'in', date: day, to: '1', grams: String(h.grams ?? ''), amt: isCash ? '' : String(Math.round(v0)) }}
        fields={[...(isCash ? [{ k: 'dir', label: 'العملية', type: 'pick', opts: [['in', 'إيداع'], ['out', 'سحب']] } as Field] : []), ...(h.type === 'gold' ? [{ k: 'grams', label: 'بعت كام جرام', type: 'money', max: h.grams } as Field] : []),
          { ...money, label: isCash ? `المبلغ (${fin.currency})` : `قبضت كام (${fin.currency})` }, when, { k: 'to', label: 'تتحسب في رصيدك الحالي؟', type: 'pick', opts: [['1', 'أيوه'], ['0', 'لأ']] }]}
        onSubmit={(v) => {
          const amt = Number(v.amt), dep = isCash && v.dir === 'in';
          if (isCash && !dep && amt > h.cost) return `معاك ${cash(h.cost)} بس.`;
          const left = dep ? { ...h, cost: r2(h.cost + amt) } : sellPart(h, amt, Number(v.grams) || undefined);
          put({ holdings: left ? fin.holdings.map((x) => (x.id === h.id ? left : x)) : fin.holdings.filter((x) => x.id !== h.id), tx: v.to === '1' ? [...fin.tx, { id: id(), k: 'save', amt: dep ? amt : -amt, date: v.date, cat: dep ? 'تحويش' : isCash ? 'سحب من التحويش' : 'بيع استثمار', note: h.name, link: { t: 'holding', id: h.id } }] : fin.tx });
        }} />;
    }
    case 'goal': { const e = o.e; return <Form key={K} title={e ? 'تعديل الهدف' : 'هدف جديد'} submit="حفظ" onClose={close} initial={e ? { name: e.name, amt: String(e.target), scope: e.scope, due: e.due ?? '' } : { scope: 'm', due: '' }}
      fields={[{ k: 'name', label: 'الهدف', type: 'text', ph: 'مثلًا: عمرة' }, { ...money, label: `المبلغ (${fin.currency})` }, { k: 'scope', label: 'الخطة', type: 'pick', opts: [['m', 'الشهر ده'], ['y', 'السنة دي'], ['l', 'للعمر']] }, { k: 'due', label: 'عايز توصله إمتى', type: 'date', optional: true, show: (v) => v.scope === 'l', hint: 'لو حددت ميعاد هنحسبلك المطلوب كل شهر.' }]}
      onDelete={e ? () => put({ goals: fin.goals.filter((x) => x.id !== e.id), tx: fin.tx.filter((x) => !(x.k === 'save' && x.link?.id === e.id)) }) : undefined} deleteNote="الفلوس اللي وفّرتها للهدف ده هترجع لرصيدك المتاح."
      onSubmit={(v) => upsert('goals', { id: e?.id ?? id(), name: v.name, target: Number(v.amt), scope: v.scope as Goal['scope'], per: v.scope === 'm' ? (e?.scope === 'm' ? e.per : month) : v.scope === 'y' ? (e?.scope === 'y' ? e.per : month.slice(0, 4)) : undefined, due: v.scope === 'l' && v.due ? v.due : undefined })} />; }
  }
}
