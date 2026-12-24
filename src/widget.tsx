import { requireOptionalNativeModule } from 'expo';
import React from 'react';
import { Platform } from 'react-native';
import { FlexWidget, requestPinWidget, requestWidgetUpdate, TextWidget, type WidgetInfo, type WidgetTaskHandlerProps } from 'react-native-android-widget';
import { syncAlarms } from './alarms';
import { fmt, getPlace, getSettings, NAMES, ORDER, upcoming, type Upcoming } from './prayer';
import * as store from './store';
import { dark, F, light, type Theme } from './theme';

export const WIDGET = 'PrayerTimes';
const native = requireOptionalNativeModule<{ scheduleAt(widget: string, atMillis: number): void }>('WidgetRefresh');

function PrayerWidget({ t, u, h12, place, w, h }: { t: Theme; u: Upcoming; h12: boolean; place: string; w: number; h: number }) {
  const showRow = w >= 230 && h >= 95;
  const header = (
    <FlexWidget style={{ width: 'match_parent', flexDirection: showRow ? 'row' : 'column', justifyContent: showRow ? 'space-between' : 'center', alignItems: 'center' }}>
      {showRow ? <TextWidget text={fmt(u.at, h12)} style={{ fontFamily: F.bold, fontSize: 26, color: t.pri }} /> : null}
      <FlexWidget style={{ flexDirection: 'column', alignItems: showRow ? 'flex-end' : 'center' }}>
        <TextWidget text="الصلاة القادمة" maxLines={1} style={{ fontFamily: F.reg, fontSize: 11, color: t.mut }} />
        <TextWidget text={NAMES[u.key]} maxLines={1} style={{ fontFamily: F.bold, fontSize: 20, color: t.tx }} />
      </FlexWidget>
      {showRow ? null : <TextWidget text={fmt(u.at, h12)} style={{ fontFamily: F.bold, fontSize: 24, color: t.pri }} />}
    </FlexWidget>
  );
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      accessibilityLabel={`الصلاة القادمة ${NAMES[u.key]} الساعة ${fmt(u.at, h12)}`}
      style={{ width: 'match_parent', height: 'match_parent', backgroundColor: t.card, borderRadius: 22, borderWidth: 1, borderColor: t.bd, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'column', justifyContent: 'space-between' }}
    >
      {showRow ? header : <FlexWidget style={{ width: 'match_parent', height: 'match_parent', justifyContent: 'center' }}>{header}</FlexWidget>}
      {showRow ? (
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row' }}>
          {[...ORDER].reverse().map((k) => {
            const on = k === u.key;
            return (
              <FlexWidget key={k} style={{ flex: 1, flexDirection: 'column', alignItems: 'center', paddingVertical: 4, borderRadius: 12, backgroundColor: on ? t.pri : t.card }}>
                <TextWidget text={NAMES[k]} maxLines={1} style={{ fontFamily: F.semi, fontSize: 11, color: on ? t.on : t.mut }} />
                <TextWidget text={fmt(u.times[k], h12, false)} maxLines={1} style={{ fontFamily: F.bold, fontSize: 13, color: on ? t.on : t.tx }} />
              </FlexWidget>
            );
          })}
        </FlexWidget>
      ) : null}
      {showRow && h >= 135 ? <TextWidget text={(u.tomorrow ? 'مواقيت الغد · ' : '') + '📍 ' + place} maxLines={1} style={{ fontFamily: F.reg, fontSize: 11, color: t.mut, width: 'match_parent', textAlign: 'center' }} /> : null}
    </FlexWidget>
  );
}

export function drawWidget(info: Pick<WidgetInfo, 'width' | 'height'>, now = new Date()) {
  const s = getSettings(), u = upcoming(now, s);
  // نطلب من النظام تحديث الودجت لحظة دخول الصلاة عشان ينقل على اللي بعدها
  try { native?.scheduleAt(WIDGET, u.at.getTime() + 1500); } catch { /* التحديث الدوري كل 30 دقيقة يغطي */ }
  const p = { u, h12: s.h12, place: getPlace().name, w: info.width, h: info.height };
  return { light: <PrayerWidget t={light} {...p} />, dark: <PrayerWidget t={dark} {...p} /> };
}
export async function updateWidget() {
  if (Platform.OS !== 'android') return;
  try { await requestWidgetUpdate({ widgetName: WIDGET, renderWidget: (i) => drawWidget(i), widgetNotFound: () => {} }); } catch { /* لا يوجد ودجت */ }
}
export const pinWidget = () => requestPinWidget({ widgetName: WIDGET });

export async function widgetTask({ widgetAction, widgetInfo, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  await store.hydrate();
  renderWidget(drawWidget(widgetInfo));
  await syncAlarms(); // فرصة لتجديد المنبهات حتى لو التطبيق متفتحش من فترة
}
