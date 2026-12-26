import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { background, containerBackground, cornerRadius, font, foregroundStyle, frame, lineLimit, minimumScaleFactor, monospacedDigit, multilineTextAlignment, padding } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { hijri } from './hijri';
import { addDays, fmt, getPlace, getSettings, NAMES, ORDER, SALAH, timesFor } from './prayer';

export type WidgetKind = 'Small' | 'Strip' | 'Medium' | 'Large';
export const canPin = false;
export const pinWidget = (_: WidgetKind) => false;

type Props = { name: string; at: number; from: number; time: string; hijri: string; place: string; rows: { k: string; t: string; on: boolean }[] };

const PrayerWidget = (p: Props, env: WidgetEnvironment) => {
  'widget';
  const dark = env.colorScheme === 'dark';
  const green = dark ? '#3FCF8A' : '#0B6B45', tx = dark ? '#F4F4F2' : '#12231A', mut = dark ? '#A1A1A3' : '#51685B';
  const fit = [lineLimit(1), minimumScaleFactor(0.6)];
  const timer = (size: number) => (
    <Text timerInterval={{ lower: new Date(p.from), upper: new Date(p.at) }} countsDown modifiers={[font({ size, weight: 'bold', design: 'rounded' }), monospacedDigit(), multilineTextAlignment('center'), foregroundStyle(green), ...fit]} />
  );
  const f = env.widgetFamily;
  if (f === 'accessoryInline') return <Text>{p.name + ' ' + p.time}</Text>;
  if (f === 'accessoryRectangular') {
    return (
      <VStack spacing={1} modifiers={[containerBackground('#00000000', 'widget')]}>
        <Text modifiers={[font({ size: 14, weight: 'semibold' }), ...fit]}>{p.name + '  ' + p.time}</Text>
        {timer(20)}
      </VStack>
    );
  }
  const bg = containerBackground(dark ? '#000000' : '#E6F0E9', 'widget');
  if (f === 'systemMedium') {
    return (
      <VStack spacing={8} modifiers={[bg]}>
        <HStack>
          <VStack alignment="leading" spacing={0}>
            <Text modifiers={[font({ size: 17, weight: 'bold' }), foregroundStyle(tx), ...fit]}>{p.name + '  ' + p.time}</Text>
            <Text modifiers={[font({ size: 11 }), foregroundStyle(mut), ...fit]}>{p.hijri + '  |  ' + p.place}</Text>
          </VStack>
          <Spacer />
          <VStack modifiers={[frame({ width: 110 })]}>{timer(23)}</VStack>
        </HStack>
        <HStack spacing={3}>
          {p.rows.map((r) => (
            <VStack key={r.k} spacing={2} modifiers={[frame({ maxWidth: 999 }), padding({ vertical: 6 }), background(r.on ? (dark ? '#1E3B2C' : '#BFDFCB') : '#00000000'), cornerRadius(10)]}>
              <Text modifiers={[font({ size: 10 }), foregroundStyle(mut), ...fit]}>{r.k}</Text>
              <Text modifiers={[font({ size: 12, weight: 'semibold' }), monospacedDigit(), foregroundStyle(tx), ...fit]}>{r.t}</Text>
            </VStack>
          ))}
        </HStack>
      </VStack>
    );
  }
  if (f === 'systemLarge') {
    return (
      <VStack spacing={5} modifiers={[bg]}>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(mut), ...fit]}>{p.hijri + '  |  ' + p.place}</Text>
        <Text modifiers={[font({ size: 20, weight: 'bold' }), foregroundStyle(tx), ...fit]}>{p.name}</Text>
        {timer(32)}
        {p.rows.map((r) => (
          <HStack key={r.k} modifiers={[padding({ vertical: 6, horizontal: 12 }), background(r.on ? (dark ? '#1E3B2C' : '#BFDFCB') : '#00000000'), cornerRadius(12)]}>
            <Text modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(tx)]}>{r.k}</Text>
            <Spacer />
            <Text modifiers={[font({ size: 14, weight: 'semibold' }), monospacedDigit(), foregroundStyle(tx)]}>{r.t}</Text>
          </HStack>
        ))}
      </VStack>
    );
  }
  return (
    <VStack spacing={3} modifiers={[bg]}>
      <Text modifiers={[font({ size: 11 }), foregroundStyle(mut), ...fit]}>{p.hijri}</Text>
      <Text modifiers={[font({ size: 20, weight: 'bold' }), foregroundStyle(tx), ...fit]}>{p.name}</Text>
      <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(tx), ...fit]}>{p.time}</Text>
      {timer(22)}
      <Text modifiers={[font({ size: 11 }), foregroundStyle(mut), ...fit]}>{p.place}</Text>
    </VStack>
  );
};
const widget = createWidget('PrayerTimes', PrayerWidget);

/** خط زمني لـ 10 أيام: النظام ينقل الودجت على الصلاة التالية لوحده */
export async function updateWidget() {
  try {
    const s = getSettings(), p = getPlace(), now = Date.now();
    const slots = [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((n) => {
      const day = addDays(new Date(), n), times = timesFor(day, s, p);
      return SALAH.map((k) => ({ k, day, times, at: times[k].getTime() }));
    });
    const entries = slots.flatMap((x, i) => {
      const from = i ? slots[i - 1].at : now;
      if (x.at <= now || !i) return [];
      const start = Math.max(from, now), d = new Date(start), midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
      const entry = (at: number) => ({
        date: new Date(at),
        props: { name: NAMES[x.k], at: x.at, from: at, time: fmt(new Date(x.at)), hijri: hijri(new Date(at), s.hijri).text, place: p.name, rows: ORDER.map((k) => ({ k: NAMES[k], t: fmt(x.times[k], false, false), on: k === x.k })) },
      });
      // التاريخ الهجري يتغير عند منتصف الليل حتى قبل الفجر
      return midnight < x.at ? [entry(start), entry(midnight)] : [entry(start)];
    });
    widget.updateTimeline(entries);
  } catch { /* الودجت غير متاح */ }
}
