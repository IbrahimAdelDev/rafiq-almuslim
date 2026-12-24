import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { Btn, Card, s, T } from '../ui';

interface Todo { t: string; d: boolean }
export default function Todos() {
  const t = useTheme();
  const [list, setList] = useState<Todo[]>(() => store.get('todos', []));
  const [v, setV] = useState('');
  const save = (n: Todo[]) => { setList(n); store.set('todos', n); };
  const add = () => { const x = v.trim(); if (x) { save([{ t: x, d: false }, ...list]); setV(''); } };
  return (
    <>
      <View style={[s.row, { marginBottom: 10 }]}>
        <TextInput value={v} onChangeText={setV} onSubmitEditing={add} submitBehavior="submit" returnKeyType="done" placeholder="أضف مهمة…" placeholderTextColor={t.mut}
          style={{ flex: 1, borderWidth: 1, borderColor: t.bd, backgroundColor: t.card, color: t.tx, borderRadius: 12, paddingHorizontal: 12, minHeight: 46, fontFamily: F.reg, fontSize: 15 }} />
        <Btn pri title="إضافة" solo style={{ width: 76 }} onPress={add} />
      </View>
      <View style={[s.row, { marginBottom: 10 }]}>
        <Btn title="✔️ إنجاز الكل" onPress={() => save(list.map((x) => ({ ...x, d: true })))} />
        <Btn title="↩️ إلغاء إنجاز الكل" onPress={() => save(list.map((x) => ({ ...x, d: false })))} />
      </View>
      <Card>
        {list.length ? list.map((x, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: i < list.length - 1 ? 1 : 0, borderColor: t.bd }}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: x.d }} onPress={() => save(list.map((y, j) => (j === i ? { ...y, d: !y.d } : y)))}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 4 }}>
              <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: x.d ? t.pri : t.mut, backgroundColor: x.d ? t.pri : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {x.d ? <Text style={{ color: t.on, fontSize: 13, lineHeight: 17 }}>✓</Text> : null}
              </View>
              <T style={[{ flex: 1 }, x.d && { textDecorationLine: 'line-through', color: t.mut }]}>{x.t}</T>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`حذف ${x.t}`} onPress={() => save(list.filter((_, j) => j !== i))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: t.warn, fontSize: 18 }}>✕</Text>
            </Pressable>
          </View>
        )) : <T mut>لا توجد مهام بعد</T>}
      </Card>
    </>
  );
}
