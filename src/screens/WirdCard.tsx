import React, { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { syncAlarms } from '../alarms';
import { BookOpenText, CalendarCheck, Check, GearSix } from '../icons';
import { daysTo, doneWird, newWird, parseDay, type Wird } from '../plan';
import { NAMES } from '../prayer';
import { getStop, PAGES } from '../quran';
import type { PrayerKey } from '../solar';
import { dayKey } from '../store';
import { useTheme } from '../theme';
import { Bar, Btn, Card, H, IconBtn, T } from '../ui';
import { getWird, setWird } from '../worship';
import { Form, showDate } from './MoneyForms';

const pages = (a: number, b: number) => (a === b ? `صفحة ${a}` : `من صفحة ${a} إلى ${b}`);
/** بعد قفل المصحف: لو القراءة عدّت نهاية الورد يتحسب لوحده */
export function wirdAfterReading() {
  const w = getWird(), at = getStop()?.page ?? 0;
  if (w && !w.today.done && w.next <= PAGES && at > w.today.to && at <= w.today.to + 60) { setWird(doneWird(w, at)); syncAlarms(); }
}

export default function WirdCard({ onRead }: { onRead: (page: number) => void }) {
  const t = useTheme(), [w, setW] = useState(() => getWird()), [edit, setEdit] = useState(false), today = dayKey(), stop = getStop();
  const put = (n: Wird | null) => { setW(n); setWird(n); syncAlarms(); };
  const over = !!w && w.next > PAGES, left = w ? Math.max(0, daysTo(today, w.end)) : 0;
  const form = edit ? (
    <Form title="ورد القرآن" submit={w && !over ? 'حفظ' : 'ابدأ الختمة'} onClose={() => setEdit(false)}
      initial={{ days: '30', own: '', from: stop && stop.page > 1 ? 'stop' : 'start', after: w?.after ?? 'Isha', remind: w?.remind === false ? 'n' : 'y' }}
      fields={[
        { k: 'days', label: 'تختم في', type: 'pick', opts: [['30', '30 يوم'], ['60', '60 يوم'], ['90', '3 شهور'], ['180', '6 شهور'], ['0', 'مدة تانية']] },
        { k: 'own', label: 'عدد الأيام', type: 'int', max: 604, show: (v) => v.days === '0' },
        { k: 'from', label: 'تبدأ منين', type: 'pick', opts: [...(stop && stop.page > 1 ? [['stop', `من مكان وقوفك (صفحة ${stop.page})`] as [string, string]] : []), ['start', 'من أول المصحف']] },
        { k: 'remind', label: 'تذكير يومي', type: 'pick', opts: [['y', 'شغال'], ['n', 'مقفول']] },
        { k: 'after', label: 'بعد صلاة', type: 'pick', opts: (['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as PrayerKey[]).map((k) => [k, NAMES[k]] as [string, string]), hint: 'التذكير بييجي بعد الأذان بـ 45 دقيقة، ومش بييجي لو خلصت وردك.', show: (v) => v.remind === 'y' },
      ]}
      onSubmit={(v) => { put({ ...newWird(v.from === 'stop' && stop ? stop.page : 1, Number(v.days === '0' ? v.own : v.days), today, v.after as PrayerKey), remind: v.remind === 'y' }); }}
      onDelete={w ? () => put(null) : undefined} deleteNote="الورد هيقف، ومكان وقوفك في المصحف هيفضل زي ما هو." />
  ) : null;
  if (!w) return <>{form}<Pressable accessibilityRole="button" onPress={() => setEdit(true)}><Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><CalendarCheck size={28} color={t.pri} weight="fill" /><View style={{ flex: 1 }}><H>ورد يومي</H><T mut>حدد هتختم في كام يوم، والتطبيق يقسّم الصفحات ويفكّرك.</T></View></Card></Pressable></>;
  return (
    <Card>
      {form}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <CalendarCheck size={28} color={t.pri} weight="fill" />
        <View style={{ flex: 1 }}>
          <H>{over ? 'مبروك، ختمت القرآن' : w.today.done ? 'خلصت ورد النهارده' : 'ورد النهارده'}</H>
          <T mut>{over ? 'تقبل الله منك. ابدأ ختمة جديدة وقت ما تحب.' : w.today.done ? `بكرة إن شاء الله من صفحة ${w.next}` : `${pages(w.today.from, w.today.to)}، ${w.today.to - w.today.from + 1 === 1 ? 'صفحة واحدة' : w.today.to - w.today.from + 1 === 2 ? 'صفحتين' : `${w.today.to - w.today.from + 1} ${w.today.to - w.today.from + 1 < 11 ? 'صفحات' : 'صفحة'}`}`}</T>
        </View>
        <IconBtn icon={GearSix} color={t.mut} label="تعديل الورد" onPress={() => setEdit(true)} />
      </View>
      <View style={{ marginVertical: 12 }}><Bar value={(w.next - 1) / PAGES} /></View>
      {over ? <Btn solo pri title="ختمة جديدة" onPress={() => setEdit(true)} /> : (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn pri={!w.today.done} icon={BookOpenText} title={w.today.done ? 'اقرا زيادة' : 'اقرا الورد'} onPress={() => onRead(w.next)} />
            {w.today.done ? null : <Btn icon={Check} title="خلصته" onPress={() => Alert.alert('خلصت الورد؟', `هيتسجل إنك قريت لحد صفحة ${w.today.to}.`, [{ text: 'لسه', style: 'cancel' }, { text: 'خلصته', onPress: () => put(doneWird(w)) }])} />}
          </View>
          <T mut style={{ marginTop: 10 }}>{`الختمة لحد ${showDate(dayKey(parseDay(w.end)))}${left ? `، باقي ${left === 1 ? 'يوم' : left === 2 ? 'يومين' : left < 11 ? `${left} أيام` : `${left} يوم`}` : ''}. لو فات يوم، صفحاته بتتوزع على الباقي.`}</T>
        </>
      )}
    </Card>
  );
}
