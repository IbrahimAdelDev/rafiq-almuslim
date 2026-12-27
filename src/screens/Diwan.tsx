import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Check, Fingerprint, HandHeart, ListChecks, LockKey, PencilSimple, Trash, X } from '../icons';
import { native } from '../native';
import { quran } from '../quran';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { Btn, Card, Glass, H, IconBtn, Seg, T } from '../ui';
import { askOwner, hasLock, openVault, resetVault, saveVault, type Deed, type Vault } from '../vault';
import { showDate } from './MoneyForms';

const KINDS = ['صدقة', 'صلاة', 'قرآن', 'صيام', 'ذكر ودعاء', 'بر وصلة رحم', 'مساعدة حد', 'توبة', 'أخرى'];
/** البقرة 271، من نص المصحف نفسه */
const AYAH = 277;
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/** يمنع تصوير الشاشة ويخفي الديوان من قائمة التطبيقات المفتوحة (أندرويد) */
const secure = (on: boolean) => { try { native?.setSecure(on); } catch { /* الديوان شغال عادي من غيرها */ } };
type State = 'locked' | 'nolock' | 'lost' | 'open';

export default function Diwan({ active, day, banner }: { active: boolean; day: string; banner: (m: string) => void }) {
  const t = useTheme();
  const [state, setState] = useState<State>('locked');
  const [data, setData] = useState<Vault>({ deeds: [], tasks: [] });
  const [tab, setTab] = useState<'d' | 't'>('d');
  // المسودة بتفضل موجودة لو الديوان اتقفل وانت بتكتب
  const [text, setText] = useState('');
  const [kind, setKind] = useState(KINDS[0]);
  const [edit, setEdit] = useState<string | null>(null);
  const [task, setTask] = useState('');
  const [cover, setCover] = useState(false);
  const asking = useRef(false), shown = useRef(active);
  shown.current = active;

  const lock = useCallback(() => {
    setState((s) => (s === 'open' ? 'locked' : s)); setData({ deeds: [], tasks: [] });
    secure(false);
  }, []);
  const unlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      if (!(await hasLock())) { setState('nolock'); return; }
      if (!(await askOwner()) || !shown.current) { setState('locked'); return; }
      const v = await openVault();
      if (!v) { setState('lost'); return; }
      // منع تصوير الشاشة وإخفاء المحتوى من قائمة التطبيقات المفتوحة
      secure(true);
      setData(v); setState('open');
    } catch { setState('locked'); banner('ماقدرناش نفتح الديوان. جرّب تاني.'); } finally { setTimeout(() => { asking.current = false; }, 400); }
  }, [banner]);
  useEffect(() => { if (active) unlock(); else lock(); }, [active]);
  useEffect(() => {
    const a = AppState.addEventListener('change', (x) => {
      setCover(Platform.OS === 'ios' && x !== 'active');
      if (x === 'background' && !asking.current) lock();
    });
    return () => a.remove();
  }, [lock]);

  const put = (p: Partial<Vault>) => { const n = { ...data, ...p }; setData(n); saveVault(n).catch(() => banner('الحفظ ماتمّش. جرّب تاني.')); };
  const save = () => {
    const x = text.trim();
    if (!x) return;
    put({ deeds: edit ? data.deeds.map((d) => (d.id === edit ? { ...d, kind, text: x } : d)) : [{ id: id(), kind, text: x, date: day }, ...data.deeds] });
    setText(''); setEdit(null);
  };
  const del = (d: Deed) => Alert.alert('حذف؟', 'مش هتقدر ترجّعه.', [{ text: 'إلغاء', style: 'cancel' }, { text: 'حذف', style: 'destructive', onPress: () => { put({ deeds: data.deeds.filter((x) => x.id !== d.id) }); if (edit === d.id) { setEdit(null); setText(''); } } }]);
  const addTask = () => { const x = task.trim(); if (x) { put({ tasks: [{ id: id(), t: x, d: false }, ...data.tasks] }); setTask(''); } };

  if (state !== 'open' || cover) {
    return (
      <View style={{ alignItems: 'center', paddingTop: 34 }}>
        <View style={{ width: 96, height: 96, borderRadius: 48, borderWidth: 1.5, borderColor: t.gold, alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}><LockKey size={44} color={t.gold} weight="fill" /></View>
        <H style={{ fontSize: 24, lineHeight: 38 }}>بينك وبين ربنا</H>
        <Text style={{ fontFamily: F.quran, fontSize: 21, lineHeight: 46, color: t.tx, textAlign: 'center', writingDirection: 'rtl', marginVertical: 12 }}>{quran().a[AYAH]}</Text>
        <T mut style={{ marginBottom: 18 }}>البقرة: 271</T>
        {state === 'nolock' ? (
          <Card style={{ width: '100%' }}><T>موبايلك مفيهوش بصمة ولا رمز قفل. فعّل واحد منهم من إعدادات الهاتف، وارجع افتح الديوان.</T></Card>
        ) : state === 'lost' ? (
          <Card style={{ width: '100%' }}>
            <T>الديوان المحفوظ اتقفل بمفتاح موبايل تاني، ومش ممكن يتفتح هنا.</T>
            <Btn solo danger title="ابدأ ديوان جديد" style={{ marginTop: 12 }} onPress={() => Alert.alert('ديوان جديد؟', 'الديوان القديم هيتحذف نهائيًا.', [{ text: 'إلغاء', style: 'cancel' }, { text: 'ابدأ', style: 'destructive', onPress: () => { resetVault().then(unlock); } }])} />
          </Card>
        ) : null}
        {state === 'lost' ? null : <Btn pri solo icon={Fingerprint} title={state === 'nolock' ? 'جرّب تاني' : 'افتح الديوان'} onPress={unlock} style={{ paddingHorizontal: 34 }} />}
        <T mut style={{ textAlign: 'center', marginTop: 18 }}>بيتفتح ببصمتك أو رمز الموبايل، ومتشفّر على جهازك بس.</T>
      </View>
    );
  }
  const input = { color: t.tx, fontFamily: F.reg, fontSize: 16 } as const;
  return (
    <>
      <Seg value={tab} onChange={setTab} items={[['d', 'أعمالي', HandHeart], ['t', 'مهام الديوان', ListChecks]]} />
      {tab === 'd' ? (
        <>
          <Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>{KINDS.map((k) => <Btn key={k} solo small on={k === kind} title={k} onPress={() => setKind(k)} />)}</View>
            <TextInput value={text} onChangeText={setText} multiline placeholder="اكتب العمل اللي بينك وبين ربنا" placeholderTextColor={t.mut} accessibilityLabel="العمل" style={[input, { minHeight: 92, textAlignVertical: 'top', backgroundColor: t.soft, borderRadius: 16, padding: 14, lineHeight: 27 }]} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <Btn pri title={edit ? 'حفظ التعديل' : 'حفظ'} disabled={!text.trim()} onPress={save} />
              {edit ? <Btn title="إلغاء" onPress={() => { setEdit(null); setText(''); }} /> : null}
            </View>
          </Card>
          <Card style={{ paddingVertical: 6 }}>
            {data.deeds.length ? data.deeds.map((d, n, l) => (
              <View key={d.id}>
                {n === 0 || l[n - 1].date !== d.date ? <T style={{ fontFamily: F.semi, fontSize: 13, color: t.pri, paddingTop: 10 }}>{d.date === store.dayKey() ? 'النهارده' : showDate(d.date)}</T> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: n < l.length - 1 ? 1 : 0, borderColor: t.hair, paddingVertical: 8 }}>
                  <View style={{ flex: 1 }}><T style={{ fontSize: 13, color: t.gold, fontFamily: F.semi }}>{d.kind}</T><T>{d.text}</T></View>
                  <IconBtn icon={PencilSimple} label="تعديل" color={t.mut} onPress={() => { setEdit(d.id); setKind(d.kind); setText(d.text); }} />
                  <IconBtn icon={Trash} label="حذف" color={t.mut} onPress={() => del(d)} />
                </View>
              </View>
            )) : <T mut style={{ textAlign: 'center', paddingVertical: 14 }}>لسه مفيش حاجة مكتوبة.</T>}
          </Card>
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            <Glass radius={99} style={{ flex: 1, paddingHorizontal: 18 }}><TextInput value={task} onChangeText={setTask} onSubmitEditing={addTask} submitBehavior="submit" returnKeyType="done" placeholder="مثلًا: صيام الاثنين" placeholderTextColor={t.mut} accessibilityLabel="مهمة جديدة" style={[input, { minHeight: 48 }]} /></Glass>
            <Btn pri solo title="إضافة" onPress={addTask} />
          </View>
          <Card style={{ paddingVertical: 6 }}>
            {data.tasks.length ? data.tasks.map((x, n) => (
              <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: n < data.tasks.length - 1 ? 1 : 0, borderColor: t.hair }}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: x.d }} onPress={() => put({ tasks: data.tasks.map((y) => (y.id === x.id ? { ...y, d: !y.d } : y)) })} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
                  <View style={{ width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: x.d ? t.pri : t.mut, backgroundColor: x.d ? t.pri : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{x.d ? <Check size={14} color={t.on} weight="bold" /> : null}</View>
                  <T style={[{ flex: 1 }, x.d && { textDecorationLine: 'line-through', color: t.mut }]}>{x.t}</T>
                </Pressable>
                <IconBtn icon={X} label={`حذف ${x.t}`} color={t.mut} onPress={() => put({ tasks: data.tasks.filter((y) => y.id !== x.id) })} />
              </View>
            )) : <T mut style={{ textAlign: 'center', paddingVertical: 14 }}>اكتب عمل ناوي تعمله في السر.</T>}
          </Card>
        </>
      )}
      <Btn solo icon={LockKey} title="اقفل الديوان" onPress={lock} />
      <T mut style={{ marginTop: 12, textAlign: 'center' }}>الديوان مش بيدخل في النسخة الاحتياطية. لو حذفت التطبيق أو غيّرت الموبايل هيتمسح.</T>
    </>
  );
}
