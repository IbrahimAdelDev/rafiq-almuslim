import React, { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { CalendarBlank, CaretLeft, CaretRight } from '../icons';
import { addMonths, daysIn, iso, parseAmount } from '../finance';
import { F, useTheme } from '../theme';
import { Btn, IconBtn, num, Sheet, T } from '../ui';

export const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const showMonth = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
export const showDate = (d: string) => `${Number(d.slice(8, 10))} ${showMonth(d)}`;

export type Values = Record<string, string>;
export interface Field { k: string; label: string; type: 'text' | 'money' | 'date' | 'int' | 'pick'; opts?: [string, string][]; ph?: string; hint?: string; optional?: boolean; zero?: boolean; min?: number; max?: number; show?: (v: Values) => boolean }

function Calendar({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  const t = useTheme(), [m, setM] = useState(value.slice(0, 7));
  const lead = (new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).getDay() + 1) % 7; // الأسبوع يبدأ السبت
  const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: daysIn(m) }, (_, i) => i + 1)], today = iso(new Date());
  return (
    <View style={{ backgroundColor: t.soft, borderRadius: 20, padding: 10, marginTop: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <IconBtn icon={CaretRight} label="الشهر السابق" onPress={() => setM(addMonths(m, -1))} />
        <T style={{ flex: 1, textAlign: 'center', fontFamily: F.semi }}>{showMonth(m)}</T>
        <IconBtn icon={CaretLeft} label="الشهر التالي" onPress={() => setM(addMonths(m, 1))} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'].map((x) => <T key={x} mut style={{ width: '14.28%', textAlign: 'center' }}>{x}</T>)}
        {cells.map((d, i) => {
          const v = d ? `${m}-${String(d).padStart(2, '0')}` : '', on = v === value;
          return (
            <Pressable key={i} disabled={!d} accessibilityRole="button" accessibilityLabel={d ? showDate(v) : undefined} accessibilityState={{ selected: on }} onPress={() => onChange(v)} style={{ width: '14.28%', height: 42, alignItems: 'center', justifyContent: 'center' }}>
              {d ? <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.pri : 'transparent', borderWidth: v === today && !on ? 1.5 : 0, borderColor: t.pri }}><Text style={[{ fontFamily: F.semi, fontSize: 14, color: on ? t.on : t.tx }, num]}>{d}</Text></View> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** نموذج عام: يعرض الحقول ويتحقق منها ويرجع القيم */
export function Form({ title, fields, initial, submit, onSubmit, onDelete, deleteNote, onClose }: { title: string; fields: Field[]; initial: Values; submit: string; onSubmit: (v: Values) => string | void; onDelete?: () => void; deleteNote?: string; onClose: () => void }) {
  const t = useTheme();
  const [v, setV] = useState<Values>(initial);
  const [cal, setCal] = useState<string | null>(null);
  const [err, setErr] = useState<Record<string, string>>({});
  const vis = fields.filter((f) => !f.show || f.show(v)), put = (k: string, x: string) => { setV({ ...v, [k]: x }); if (err[k]) setErr({ ...err, [k]: '' }); };
  const save = () => {
    const e: Record<string, string> = {}, out = { ...v };
    for (const f of vis) {
      const x = (v[f.k] ?? '').trim();
      if (!x) { if (!f.optional) e[f.k] = f.type === 'money' ? 'اكتب المبلغ' : 'املأ الخانة دي'; else out[f.k] = ''; continue; }
      if (f.type === 'money' || f.type === 'int') {
        const n = parseAmount(x);
        if (Number.isNaN(n) || n < 0 || (n === 0 && !f.zero)) e[f.k] = 'اكتب رقم أكبر من صفر'; else if (f.type === 'int' && !Number.isInteger(n)) e[f.k] = 'اكتب رقم صحيح';
        else if (f.max !== undefined && n > f.max) e[f.k] = `أقصى رقم ${f.max}`; else out[f.k] = String(n);
      } else out[f.k] = x;
    }
    if (Object.keys(e).length) { setErr(e); return; }
    const bad = onSubmit(out);
    if (bad) setErr({ _: bad }); else onClose();
  };
  return (
    <Sheet title={title} onClose={onClose}>
      {vis.map((f) => (
        <View key={f.k} style={{ marginBottom: 16 }}>
          <T style={{ fontFamily: F.semi, marginBottom: 6 }}>{f.label}{f.optional ? <Text style={{ color: t.mut, fontFamily: F.reg, fontSize: 13 }}>{'  (اختياري)'}</Text> : null}</T>
          {f.type === 'pick' ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{f.opts!.map(([k, l]) => <Btn key={k} solo small on={v[f.k] === k} title={l} onPress={() => put(f.k, k)} />)}</View>
          ) : f.type === 'date' ? (
            <>
              <Pressable accessibilityRole="button" accessibilityLabel={f.label} onPress={() => setCal(cal === f.k ? null : f.k)} style={{ minHeight: 50, borderRadius: 16, backgroundColor: t.soft, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <CalendarBlank size={20} color={t.pri} weight="bold" /><T>{v[f.k] ? showDate(v[f.k]) : 'اختار التاريخ'}</T>
              </Pressable>
              {cal === f.k ? <Calendar value={v[f.k] || iso(new Date())} onChange={(d) => { put(f.k, d); setCal(null); }} /> : null}
            </>
          ) : (
            <TextInput value={v[f.k] ?? ''} onChangeText={(x) => put(f.k, x)} placeholder={f.ph} placeholderTextColor={t.mut} accessibilityLabel={f.label} keyboardType={f.type === 'text' ? 'default' : f.type === 'int' ? 'number-pad' : 'decimal-pad'}
              style={{ minHeight: f.type === 'money' ? 58 : 50, borderRadius: 16, backgroundColor: t.soft, paddingHorizontal: 16, color: t.tx, fontFamily: f.type === 'text' ? F.reg : F.bold, fontSize: f.type === 'money' ? 24 : 16 }} />
          )}
          {err[f.k] ? <T style={{ color: t.warn, fontSize: 13 }}>{err[f.k]}</T> : f.hint ? <T mut>{f.hint}</T> : null}
        </View>
      ))}
      {err._ ? <T style={{ color: t.warn, marginBottom: 10 }}>{err._}</T> : null}
      <Btn pri solo title={submit} onPress={save} />
      {onDelete ? <Btn solo danger title="حذف" style={{ marginTop: 10 }} onPress={() => Alert.alert('حذف؟', deleteNote ?? 'مش هتقدر ترجّعه.', [{ text: 'إلغاء', style: 'cancel' }, { text: 'حذف', style: 'destructive', onPress: () => { onDelete(); onClose(); } }])} /> : null}
    </Sheet>
  );
}
