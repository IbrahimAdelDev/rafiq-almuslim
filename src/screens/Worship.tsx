import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { syncAlarms } from '../alarms';
import data from '../data/duas.json';
import { FAST, fastsOn, fromHijri, hijri } from '../hijri';
import { BellRinging, CalendarCheck, CaretLeft, Check, Compass, ForkKnife, Minus, MoonStars, Plus, Sparkle, X } from '../icons';
import { addQada, FIVE, markSalah, night, parseDay, ramadanNow, streak, type QadaKey, type Remind, type Salah } from '../plan';
import { addDays, fmt, getSettings, NAMES, timesFor } from '../prayer';
import type { DayTimes, PrayerKey } from '../solar';
import { dayKey, pad } from '../store';
import { F, useTheme } from '../theme';
import { Btn, Card, H, IconBtn, num, Seg, Sheet, T, Toggle } from '../ui';
import { getRemind, getSalah, setRemind, setSalah } from '../worship';
import { Form } from './MoneyForms';
import Qibla from './Qibla';

const WEEK = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const GREG = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const showDay = (d: Date) => `${WEEK[d.getDay()]} ${d.getDate()} ${GREG[d.getMonth()]}`;
const daysText = (n: number) => (n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n < 11 ? `${n} أيام` : `${n} يوم`);
/** قبل الفجر اليوم لسه تبع امبارح، عشان العشاء تتسجل */
export const salahDay = (now: Date, today: DayTimes) => dayKey(now < today.Fajr ? addDays(now, -1) : now);

function Dot({ k, m, open, onPress, big }: { k: PrayerKey; m?: 1 | 2; open: boolean; onPress: () => void; big?: boolean }) {
  const t = useTheme(), s = big ? 44 : 38;
  return (
    <Pressable disabled={!open} accessibilityRole="checkbox" accessibilityLabel={`صلاة ${NAMES[k]}`} accessibilityState={{ checked: m === 1, disabled: !open }} onPress={onPress} hitSlop={6} style={{ flex: 1, alignItems: 'center', gap: 4, opacity: open ? 1 : 0.4 }}>
      <View style={{ width: s, height: s, borderRadius: s / 2, borderWidth: 2, alignItems: 'center', justifyContent: 'center', borderColor: m === 1 ? t.pri : m === 2 ? t.warn : t.mut, borderStyle: open ? 'solid' : 'dashed', backgroundColor: m === 1 ? t.pri : 'transparent' }}>
        {m === 1 ? <Check size={20} color={t.on} weight="bold" /> : m === 2 ? <X size={18} color={t.warn} weight="bold" /> : null}
      </View>
      <T style={{ fontSize: 13, lineHeight: 20 }}>{NAMES[k]}</T>
    </Pressable>
  );
}

type Open = 'qibla' | 'salah' | 'night' | 'fast' | 'ramadan' | 'remind';
/** كل اللي تحت المواقيت في شاشة الصلاة. minute بتتغير كل دقيقة. */
export default function Worship({ minute, rev, banner, jump, onJump }: { minute: number; rev: number; banner: (m: string) => void; jump?: string | null; onJump?: () => void }) {
  const t = useTheme(), now = new Date(minute * 60000);
  const [open, setOpen] = useState<Open | null>(null);
  const [s, setS] = useState(getSalah);
  const [r, setR] = useState(getRemind);
  React.useEffect(() => { if (jump === 'fast' || jump === 'ramadan') { setOpen(jump); onJump?.(); } }, [jump]);
  const set = getSettings(), dayId = now.toDateString();
  const today = useMemo(() => timesFor(now), [dayId, rev]), day = salahDay(now, today), log = s.log[day] ?? {};
  const put = (n: Salah) => { setS(n); setSalah(n); };
  const change = (p: Partial<Remind>) => { const n = { ...r, ...p }; setR(n); setRemind(n); syncAlarms(); };
  const passed = (k: PrayerKey) => day !== dayKey(now) || now >= today[k];
  const nx = useMemo(() => { for (let i = 0; i < 40; i++) { const d = addDays(now, i), f = fastsOn(d, set.hijri); if (f.length) return { i, f: f[0] }; } return null; }, [dayId, set.hijri]);
  const ram = ramadanNow(now, (d) => timesFor(d), set.hijri), third = tonight(now).third;
  const done = FIVE.filter((k) => log[k] === 1).length, run = streak(s, day), left = Object.values(s.qada).reduce((a, b) => a + (b ?? 0), 0);
  const tiles: [Open, typeof Compass, string, string][] = [
    ['qibla', Compass, 'القبلة', 'بوصلة من غير نت'],
    ['salah', CalendarCheck, 'المتابعة والقضاء', left ? `عليك ${left} قضاء` : 'سجل أسبوعك'],
    ['night', MoonStars, 'قيام الليل', `الثلث الأخير ${fmt(third, set.h24)}`],
    ['fast', ForkKnife, 'صيام التطوع', nx ? `${FAST[nx.f]} ${nx.i === 0 ? 'النهارده' : nx.i === 1 ? 'بكرة' : `بعد ${daysText(nx.i)}`}` : ''],
    ['ramadan', Sparkle, 'رمضان', ram.t === 'wait' ? `باقي ${daysText(ram.days)}` : ram.t === 'eid' ? 'عيد مبارك' : `اليوم ${ram.n}`],
    ['remind', BellRinging, 'التذكيرات', 'أذكار وصيام'],
  ];
  return (
    <>
      <Card>
        <Pressable accessibilityRole="button" onPress={() => setOpen('salah')} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          <H style={{ flex: 1 }}>{day === dayKey(now) ? 'صلوات اليوم' : 'صلوات امبارح'}</H>
          <T mut>{done === 5 ? 'تقبل الله' : run ? `${daysText(run)} كاملة ورا بعض` : `${done} من 5`}</T>
          <CaretLeft size={16} color={t.mut} weight="bold" />
        </Pressable>
        <View style={{ flexDirection: 'row' }}>{FIVE.map((k) => <Dot key={k} k={k} m={log[k]} open={passed(k)} onPress={() => put(markSalah(s, day, k, log[k] === 1 ? null : 1))} />)}</View>
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        {tiles.map(([k, I, name, sub]) => (
          <Pressable key={k} accessibilityRole="button" accessibilityLabel={`${name}، ${sub}`} onPress={() => setOpen(k)} style={({ pressed }) => ({ width: '47%', flexGrow: 1, opacity: pressed ? 0.6 : 1 })}>
            <Card style={{ marginBottom: 0, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 70 }}>
              <I size={26} color={t.pri} weight="fill" />
              <View style={{ flex: 1 }}><T style={{ fontFamily: F.semi, fontSize: 14.5, lineHeight: 23 }}>{name}</T><T mut numberOfLines={2} style={{ fontSize: 12, lineHeight: 18 }}>{sub}</T></View>
            </Card>
          </Pressable>
        ))}
      </View>
      {open === 'qibla' ? <Qibla onClose={() => setOpen(null)} /> : null}
      {open === 'salah' ? <Track s={s} put={put} last={day} now={now} today={today} banner={banner} onClose={() => setOpen(null)} /> : null}
      {open === 'night' ? <Night now={now} r={r} change={change} onClose={() => setOpen(null)} /> : null}
      {open === 'fast' ? <Fasting now={now} r={r} change={change} onClose={() => setOpen(null)} /> : null}
      {open === 'ramadan' ? <Ramadan now={now} r={r} change={change} onClose={() => setOpen(null)} /> : null}
      {open === 'remind' ? <Reminders r={r} change={change} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

/** ليلة النهارده، أو الليلة الحالية لو لسه الفجر ماجاش */
function tonight(now: Date) {
  const a = timesFor(now);
  return now < a.Fajr ? night(timesFor(addDays(now, -1)).Maghrib, a.Fajr) : night(a.Maghrib, timesFor(addDays(now, 1)).Fajr);
}

/** عدّاد رمضان فوق في شاشة الصلاة، وبيظهر في رمضان بس */
export const RamadanTop = React.memo(function RamadanTop({ minute, rev, onPress }: { minute: number; rev: number; onPress: () => void }) {
  const now = new Date(minute * 60000), { h24, hijri: shift } = getSettings(), r = ramadanNow(now, (d) => timesFor(d), shift);
  return r.t === 'iftar' || r.t === 'suhoor' ? <RamadanCard r={r} now={now} h24={h24} onPress={onPress} /> : null;
});

function RamadanCard({ r, now, h24, onPress }: { r: { t: 'iftar' | 'suhoor'; at: Date; n: number }; now: Date; h24: boolean; onPress: () => void }) {
  const t = useTheme(), m = Math.max(0, Math.ceil((r.at.getTime() - now.getTime()) / 60000));
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <MoonStars size={34} color={t.gold} weight="fill" />
        <View style={{ flex: 1 }}><T mut>{`${r.n} رمضان، ${r.t === 'iftar' ? 'باقي على الإفطار' : 'باقي على الإمساك'}`}</T><Text style={[{ fontFamily: F.bold, fontSize: 27, lineHeight: 40, color: t.gold, alignSelf: 'flex-start' }, num]}>{`${Math.floor(m / 60)}:${pad(m % 60)}`}</Text></View>
        <T style={{ fontFamily: F.semi }}>{fmt(r.at, h24)}</T>
      </Card>
    </Pressable>
  );
}

function Track({ s, put, last, now, today, banner, onClose }: { s: Salah; put: (s: Salah) => void; last: string; now: Date; today: DayTimes; banner: (m: string) => void; onClose: () => void }) {
  const t = useTheme(), [day, setDay] = useState(last), [guess, setGuess] = useState(false);
  const week = Array.from({ length: 7 }, (_, i) => dayKey(addDays(parseDay(last), i - 6))), log = s.log[day] ?? {};
  const open = (k: PrayerKey) => day !== dayKey(now) || now >= today[k];
  const most = Math.max(0, ...FIVE.map((k) => s.qada[k] ?? 0)), rows: [QadaKey, string][] = [...FIVE.map((k) => [k, NAMES[k]] as [QadaKey, string]), ['Sawm', 'أيام صيام رمضان']];
  if (guess) return <Form title="حساب قضاء فترة" submit="إضافة للقضاء" initial={{ u: '1', n: '' }} onClose={() => setGuess(false)}
    fields={[{ k: 'n', label: 'المدة', type: 'int', max: 9999, ph: 'مثلًا 3' }, { k: 'u', label: 'الوحدة', type: 'pick', opts: [['1', 'يوم'], ['30', 'شهر'], ['354', 'سنة هجرية']], hint: 'هيتضاف العدد لكل صلاة من الخمسة. قدّر باللي يغلب على ظنك، واسأل أهل العلم عن حالتك.' }]}
    onSubmit={(v) => { const n = Number(v.n) * Number(v.u); if (n > 36500) return 'المدة كبيرة جدًا'; put(FIVE.reduce((a, k) => addQada(a, k, n), s)); banner('اتضاف للقضاء'); }} />;
  return (
    <Sheet title="متابعة الصلوات" onClose={onClose}>
      <View style={{ flexDirection: 'row', gap: 4, marginBottom: 14 }}>
        {week.map((d) => {
          const on = d === day, n = FIVE.filter((k) => s.log[d]?.[k] === 1).length, x = parseDay(d);
          return (
            <Pressable key={d} accessibilityRole="button" accessibilityLabel={`${showDay(x)}، ${n} من 5`} accessibilityState={{ selected: on }} onPress={() => setDay(d)} style={{ flex: 1, alignItems: 'center', borderRadius: 16, paddingVertical: 8, backgroundColor: on ? t.pri : t.soft }}>
              <Text numberOfLines={1} style={{ fontFamily: F.reg, fontSize: 10.5, lineHeight: 17, color: on ? t.on : t.mut }}>{WEEK[x.getDay()].replace('ال', '')}</Text>
              <Text style={[{ fontFamily: F.bold, fontSize: 16, lineHeight: 24, color: on ? t.on : t.tx }, num]}>{x.getDate()}</Text>
              <Text style={[{ fontFamily: F.semi, fontSize: 11, lineHeight: 17, color: on ? t.on : n === 5 ? t.pri : t.mut }, num]}>{`${n}/5`}</Text>
            </Pressable>
          );
        })}
      </View>
      {FIVE.map((k) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 54, borderBottomWidth: 1, borderColor: t.hair, opacity: open(k) ? 1 : 0.4 }}>
          <T style={{ flex: 1, fontFamily: F.semi }}>{NAMES[k]}</T>
          <Btn small solo disabled={!open(k)} on={log[k] === 1} title="صليت" onPress={() => put(markSalah(s, day, k, log[k] === 1 ? null : 1))} />
          <Btn small solo danger disabled={!open(k)} title="فاتتني" style={log[k] === 2 ? { borderWidth: 2, borderColor: t.warn } : undefined} onPress={() => put(markSalah(s, day, k, log[k] === 2 ? null : 2))} />
        </View>
      ))}
      <T mut style={{ marginTop: 8 }}>«فاتتني» بتزوّد القضاء تحت لوحدها. واللي ماسجلتوش مش بيتحسب عليك.</T>
      <H style={{ marginTop: 22, marginBottom: 4 }}>القضاء</H>
      {rows.map(([k, name]) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, borderBottomWidth: 1, borderColor: t.hair }}>
          <T style={{ flex: 1 }}>{name}</T>
          <Btn small solo icon={Check} disabled={!s.qada[k]} title="قضيت" onPress={() => put(addQada(s, k, -1))} />
          <T style={[{ minWidth: 54, textAlign: 'center', fontFamily: F.bold, fontSize: 18 }, num]}>{s.qada[k] ?? 0}</T>
          <IconBtn icon={Plus} color={t.pri} label={`زيادة قضاء ${name}`} onPress={() => put(addQada(s, k, 1))} />
          <IconBtn icon={Minus} color={t.mut} label={`إنقاص قضاء ${name}`} onPress={() => put(addQada(s, k, -1))} />
        </View>
      ))}
      {most ? <T style={{ marginTop: 10 }}>{`لو صليت مع كل فرض واحدة قضاء، هتخلص في ${daysText(most)} إن شاء الله.`}</T> : null}
      <Btn solo icon={Plus} title="حساب قضاء فترة" style={{ marginTop: 12 }} onPress={() => setGuess(true)} />
    </Sheet>
  );
}

function Night({ now, r, change, onClose }: { now: Date; r: Remind; change: (p: Partial<Remind>) => void; onClose: () => void }) {
  const t = useTheme(), n = tonight(now), h24 = getSettings().h24;
  return (
    <Sheet title="قيام الليل" onClose={onClose}>
      {([['نص الليل', n.half], ['بداية الثلث الأخير', n.third], ['الفجر', n.fajr]] as const).map(([l, d]) => (
        <View key={l} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, borderBottomWidth: 1, borderColor: t.hair }}><T style={{ flex: 1 }}>{l}</T><T style={{ fontFamily: F.bold, fontSize: 17, color: l[0] === 'ب' ? t.pri : t.tx }}>{fmt(d, h24)}</T></View>
      ))}
      <T mut style={{ marginVertical: 10 }}>الليل هنا من المغرب لحد الفجر، والأوقات بتتغير كل ليلة لوحدها.</T>
      <Toggle label="منبه القيام" sub="بنغمة المنبه، وبيقف من زر الصوت أو زر «إيقاف»" on={r.qiyam} onPress={() => change({ qiyam: !r.qiyam })} last />
      {r.qiyam ? <Seg value={String(r.qiyamAt) as '0' | '60' | '30'} onChange={(k) => change({ qiyamAt: Number(k) })} items={[['0', 'أول الثلث'], ['60', 'قبل الفجر بساعة'], ['30', 'بنص ساعة']]} /> : null}
    </Sheet>
  );
}

function Fasting({ now, r, change, onClose }: { now: Date; r: Remind; change: (p: Partial<Remind>) => void; onClose: () => void }) {
  const t = useTheme(), shift = getSettings().hijri, id = dayKey(now);
  const list = useMemo(() => { const o: { d: Date; f: string }[] = []; for (let i = 0; i < 90 && o.length < 10; i++) { const d = addDays(now, i), f = fastsOn(d, shift); if (f.length) o.push({ d, f: f.map((x) => FAST[x]).join('، ') }); } return o; }, [id, shift]);
  return (
    <Sheet title="صيام التطوع" onClose={onClose}>
      <T mut style={{ marginBottom: 6 }}>التذكير بييجي بالليل بعد المغرب بساعة، عشان تنوي وتتسحر.</T>
      <Toggle label="الاثنين والخميس" on={r.week} onPress={() => change({ week: !r.week })} />
      <Toggle label="الأيام البيض" sub="13 و14 و15 من كل شهر هجري" on={r.white} onPress={() => change({ white: !r.white })} />
      <Toggle label="عرفة وتاسوعاء وعاشوراء" on={r.big} onPress={() => change({ big: !r.big })} last />
      <H style={{ marginTop: 16, marginBottom: 4 }}>الأيام الجاية</H>
      {list.map(({ d, f }) => (
        <View key={d.getTime()} style={{ paddingVertical: 9, borderBottomWidth: 1, borderColor: t.hair }}><T style={{ fontFamily: F.semi }}>{f}</T><T mut>{`${showDay(d)}، ${hijri(d, shift).text}`}</T></View>
      ))}
      <T mut style={{ marginTop: 10 }}>التواريخ حسب تقويم أم القرى. لو بلدك مختلفة بيوم، عدّل التاريخ الهجري من الإعدادات.</T>
    </Sheet>
  );
}

const IFTAR = (data as { ch: { i: { b: unknown[]; s?: string }[] }[] }[]).flatMap((c) => c.ch.flatMap((x) => x.i)).find((x) => typeof x.b[0] === 'string' && x.b[0].startsWith('ذَهَبَ الظَّمَأُ'));
function Ramadan({ now, r, change, onClose }: { now: Date; r: Remind; change: (p: Partial<Remind>) => void; onClose: () => void }) {
  const t = useTheme(), { h24, hijri: shift } = getSettings(), id = dayKey(now), st = ramadanNow(now, (d) => timesFor(d), shift);
  const days = useMemo(() => {
    const h = hijri(now, shift), y = h.m <= 9 ? h.y : h.y + 1, o = [];
    for (let i = 1; i <= 30; i++) { const d = fromHijri(y, 9, i, shift); if (hijri(d, shift).m !== 9) break; const x = timesFor(d); o.push({ i, d, a: x.Fajr, b: x.Maghrib }); }
    return { y, o };
  }, [id, shift]);
  const cell = (w: number, x: string, bold = false) => <T style={[{ flex: w, fontSize: 14, fontFamily: bold ? F.semi : F.reg }, num, { writingDirection: 'rtl' }]}>{x}</T>;
  return (
    <Sheet title="رمضان" onClose={onClose}>
      {st.t === 'wait' ? <T style={{ fontFamily: F.semi, fontSize: 17, color: t.gold }}>{`باقي ${daysText(st.days)} على رمضان ${days.y}`}</T> : st.t === 'eid' ? <T style={{ fontFamily: F.semi, fontSize: 17, color: t.gold }}>تقبل الله منا ومنكم، وكل عام وأنتم بخير.</T> : <RamadanCard r={st} now={now} h24={h24} onPress={() => {}} />}
      {IFTAR ? <View style={{ marginVertical: 14, padding: 14, borderRadius: 18, backgroundColor: t.soft }}><T mut>دعاء الإفطار</T><Text style={{ fontFamily: F.amiri, fontSize: 21, lineHeight: 42, color: t.tx, writingDirection: 'rtl' }}>{String(IFTAR.b[0])}</Text></View> : null}
      <Toggle label="منبه السحور في رمضان" sub={`قبل الفجر بـ ${r.suhoorMin} دقيقة، بنغمة المنبه`} on={r.suhoor} onPress={() => change({ suhoor: !r.suhoor })} last={r.suhoor} />
      {r.suhoor ? <Seg value={String(r.suhoorMin) as '30' | '45' | '60' | '90'} onChange={(k) => change({ suhoorMin: Number(k) })} items={[['30', '30 د'], ['45', '45 د'], ['60', 'ساعة'], ['90', 'ساعة ونص']]} /> : null}
      <Toggle label="تذكير قرب رمضان" sub="قبله بأسبوعين، وليلة أول يوم" on={r.ramadan} onPress={() => change({ ramadan: !r.ramadan })} last />
      <H style={{ marginTop: 18, marginBottom: 6 }}>{`إمساكية ${days.y}`}</H>
      <View style={{ flexDirection: 'row', paddingVertical: 6 }}>{cell(1, 'رمضان', true)}{cell(2.4, 'اليوم', true)}{cell(1.6, 'الإمساك', true)}{cell(1.6, 'الإفطار', true)}</View>
      {days.o.map((x) => { const on = dayKey(x.d) === id; return <View key={x.i} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 7, borderTopWidth: 1, borderColor: t.hair, backgroundColor: on ? t.soft : 'transparent' }}>{cell(1, String(x.i), true)}{cell(2.4, `${WEEK[x.d.getDay()]} ${x.d.getDate()}/${x.d.getMonth() + 1}`)}{cell(1.6, fmt(x.a, h24))}{cell(1.6, fmt(x.b, h24))}</View>; })}
      <T mut style={{ marginTop: 10 }}>الإمساك هنا هو وقت أذان الفجر. وبداية الشهر حسب التقويم، والمرجع إعلان الرؤية في بلدك: لو اختلفت، عدّل التاريخ الهجري من الإعدادات.</T>
    </Sheet>
  );
}

function Reminders({ r, change, onClose }: { r: Remind; change: (p: Partial<Remind>) => void; onClose: () => void }) {
  const mins = [['15', 'ربع ساعة'], ['30', 'نص ساعة'], ['60', 'ساعة'], ['120', 'ساعتين']] as const;
  return (
    <Sheet title="التذكيرات" onClose={onClose}>
      <T mut style={{ marginBottom: 6 }}>إشعارات هادية من غير صوت. اضغط على الإشعار يفتحلك الأذكار على طول.</T>
      <Toggle label="أذكار الصباح" sub="بعد الفجر بـ" on={r.morning} onPress={() => change({ morning: !r.morning })} last={r.morning} />
      {r.morning ? <Seg value={String(r.morningAfter)} onChange={(k) => change({ morningAfter: Number(k) })} items={mins} /> : null}
      <Toggle label="أذكار المساء" sub="بعد العصر بـ" on={r.evening} onPress={() => change({ evening: !r.evening })} last={r.evening} />
      {r.evening ? <Seg value={String(r.eveningAfter)} onChange={(k) => change({ eveningAfter: Number(k) })} items={mins} /> : null}
      <Toggle label="أذكار بعد الصلاة" sub="بعد كل أذان بـ" on={r.after} onPress={() => change({ after: !r.after })} last={r.after} />
      {r.after ? <Seg value={String(r.afterMin)} onChange={(k) => change({ afterMin: Number(k) })} items={[['10', '10 د'], ['15', '15 د'], ['20', '20 د'], ['30', '30 د']]} /> : null}
      <Toggle label="صيام الاثنين والخميس" on={r.week} onPress={() => change({ week: !r.week })} />
      <Toggle label="صيام الأيام البيض" on={r.white} onPress={() => change({ white: !r.white })} />
      <Toggle label="عرفة وتاسوعاء وعاشوراء" on={r.big} onPress={() => change({ big: !r.big })} />
      <Toggle label="مراجعة الحفظ" sub="بعد المغرب بنص ساعة، في أيام المراجعة بس" on={r.hifz} onPress={() => change({ hifz: !r.hifz })} />
      <Toggle label="قرب رمضان" on={r.ramadan} onPress={() => change({ ramadan: !r.ramadan })} last />
      <T mut style={{ marginTop: 10 }}>تذكير الورد من قسم المصحف، ومنبه القيام من «قيام الليل»، وميعاد الزكاة من «حساباتي».</T>
    </Sheet>
  );
}
