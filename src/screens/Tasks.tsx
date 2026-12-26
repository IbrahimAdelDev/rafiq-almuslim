import React, { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { ArrowCounterClockwise, Check, ListChecks, Timer, X } from '../icons';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { Btn, Card, Glass, IconBtn, Seg, T } from '../ui';
import Pomodoro from './Pomodoro';

interface Todo { t: string; d: boolean }
function Todos() {
  const t = useTheme();
  const [list, setList] = useState<Todo[]>(() => store.get('todos', []));
  const [v, setV] = useState('');
  const save = (n: Todo[]) => { setList(n); store.set('todos', n); };
  const add = () => { const x = v.trim(); if (x) { save([{ t: x, d: false }, ...list]); setV(''); } };
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        <Glass radius={99} style={{ flex: 1, paddingHorizontal: 18 }}>
          <TextInput value={v} onChangeText={setV} onSubmitEditing={add} submitBehavior="submit" returnKeyType="done" placeholder="أضف مهمة" placeholderTextColor={t.mut} style={{ color: t.tx, minHeight: 48, fontFamily: F.reg, fontSize: 15 }} />
        </Glass>
        <Btn pri solo title="إضافة" onPress={add} />
      </View>
      <Card style={{ paddingVertical: 6 }}>
        {list.length ? list.map((x, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: i < list.length - 1 ? 1 : 0, borderColor: t.hair }}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: x.d }} onPress={() => save(list.map((y, j) => (j === i ? { ...y, d: !y.d } : y)))} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
              <View style={{ width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: x.d ? t.pri : t.mut, backgroundColor: x.d ? t.pri : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{x.d ? <Check size={14} color={t.on} weight="bold" /> : null}</View>
              <T style={[{ flex: 1 }, x.d && { textDecorationLine: 'line-through', color: t.mut }]}>{x.t}</T>
            </Pressable>
            <IconBtn icon={X} label={`حذف ${x.t}`} color={t.mut} onPress={() => save(list.filter((_, j) => j !== i))} />
          </View>
        )) : <T mut style={{ textAlign: 'center', paddingVertical: 14 }}>اكتب أول مهمة ليومك.</T>}
      </Card>
      {list.length ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn icon={Check} title="إنجاز الكل" onPress={() => save(list.map((x) => ({ ...x, d: true })))} />
          <Btn icon={ArrowCounterClockwise} title="إلغاء إنجاز الكل" onPress={() => save(list.map((x) => ({ ...x, d: false })))} />
        </View>
      ) : null}
    </>
  );
}

export default function Tasks({ day, banner }: { day: string; banner: (m: string) => void }) {
  const [tab, setTab] = useState<'t' | 'p'>('t');
  return (
    <>
      <Seg value={tab} onChange={setTab} items={[['t', 'المهام', ListChecks], ['p', 'بومودورو', Timer]]} />
      <View style={{ display: tab === 't' ? 'flex' : 'none' }}><Todos /></View>
      <View style={{ display: tab === 'p' ? 'flex' : 'none' }}><Pomodoro day={day} banner={banner} /></View>
    </>
  );
}
