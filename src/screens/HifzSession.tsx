import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Sharing from 'expo-sharing';
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { grade, reciter, slice, toggleWeak, type Part, type Rec } from '../hifz';
import { ArrowsClockwise, CaretRight, Check, DownloadSimple, Ear, Eye, Microphone, Pause, Play, Repeat, ShareNetwork, Stop, Trash, UserSound } from '../icons';
import { arabic, ayahNo, quran, surahName, surahOf } from '../quran';
import { deleteRecs, download, getHifz, missingKb, recExists, recUri, saveRec, setHifz, sizeText, touch, uriOf } from '../recite';
import { syncAlarms } from '../alarms';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { Bar, Btn, Card, H, IconBtn, num, Seg, T } from '../ui';

/** صوت كلام مضغوط: AAC أحادي 32 كيلوبت، يعني حوالي ربع ميجا في الدقيقة */
const VOICE: RecordingOptions = {
  extension: '.m4a', sampleRate: 22050, numberOfChannels: 1, bitRate: 32000,
  android: { extension: '.m4a', outputFormat: 'mpeg4', audioEncoder: 'aac', sampleRate: 22050 },
  ios: { extension: '.m4a', outputFormat: 'aac ', audioQuality: 32, sampleRate: 22050 },
  web: { mimeType: 'audio/webm', bitsPerSecond: 32000 },
};
export const partName = (p: { from: number; to: number }) => {
  const a = surahOf(p.from), b = surahOf(p.to), x = ayahNo(p.from), y = ayahNo(p.to);
  return a === b ? `${surahName(a)}: ${x === y ? x : `${x} - ${y}`}` : `${surahName(a)}: ${x} - ${surahName(b)}: ${y}`;
};
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${store.pad(Math.floor(ms / 1000) % 60)}`;

/** كلمات الآية. hidden = عدد الكلمات المكشوفة بس (تسميع)، والباقي مكانه فاضي */
const Ayah = memo(function Ayah({ i, on, shown, weak, onWord, onPress }: { i: number; on?: boolean; shown?: number; weak?: number[]; onWord?: (i: number, w: number) => void; onPress?: (i: number) => void }) {
  const t = useTheme(), words = quran().a[i].split(' '), all = shown === undefined;
  return (
    <Pressable disabled={!onPress} onPress={() => onPress?.(i)} accessibilityLabel={all ? quran().e[i] : `الآية ${ayahNo(i)} مستخبية`} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, paddingHorizontal: 10, borderRadius: 16, backgroundColor: on ? t.soft : 'transparent' }}>
      {words.map((w, n) => {
        const see = all || n < shown, bad = weak?.includes(n);
        return (
          <Text key={n} suppressHighlighting onPress={onWord ? () => onWord(i, n) : onPress ? () => onPress(i) : undefined} accessibilityLabel={see ? undefined : 'كلمة مستخبية'}
            style={{ fontFamily: F.quran, fontSize: 25, lineHeight: 52, writingDirection: 'rtl', color: see ? (bad ? t.warn : t.tx) : 'transparent', textDecorationLine: see && bad ? 'underline' : 'none', backgroundColor: see ? 'transparent' : t.soft, borderRadius: 8, overflow: 'hidden' }}>{w}</Text>
        );
      })}
      <Text style={{ fontFamily: F.quran, fontSize: 25, lineHeight: 52, color: t.gold }}>{`\u06dd${arabic(ayahNo(i))}`}</Text>
    </Pressable>
  );
});

type Mode = 'listen' | 'recite' | 'check';
/** عنصر في طابور التشغيل: ملف، ومنه جزء لو محدد */
interface Clip { uri: string; i: number; a?: number; b?: number }

export default function HifzSession({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useTheme(), ins = useSafeAreaInsets(), day = store.dayKey();
  const [h, setH] = useState(getHifz), part = h.parts.find((p) => p.id === id) as Part;
  const put = (p: Partial<ReturnType<typeof getHifz>>) => { const n = { ...getHifz(), ...p }; setHifz(n); setH(n); };
  const setPart = (p: Part) => put({ parts: getHifz().parts.map((x) => (x.id === p.id ? p : x)) });
  const list = useMemo(() => Array.from({ length: part.to - part.from + 1 }, (_, n) => part.from + n), [part.from, part.to]);
  const [mode, setMode] = useState<Mode>('listen');
  const [note, setNote] = useState('');
  const rec = h.recs.find((r) => r.part === id && recExists(r)) as Rec | undefined, who = reciter(h.reciter);

  /* ---- التنزيل ---- */
  const [need, setNeed] = useState(() => missingKb(h.reciter, part.from, part.to));
  const [prog, setProg] = useState<[number, number] | null>(null);
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  const get = async () => {
    setNote(''); setProg([0, 1]);
    const ok = await download(h.reciter, part.from, part.to, (a, b) => { if (!gone.current) setProg([a, b]); }, () => gone.current);
    if (gone.current) return;
    setProg(null); setNeed(missingKb(h.reciter, part.from, part.to));
    touch(h.reciter, part.from, part.to); setH(getHifz());
    if (!ok) setNote('التنزيل ماكملش. اتأكد من النت وجرّب تاني، واللي نزل محفوظ.');
  };

  /* ---- التشغيل: طابور بيمشي لوحده ---- */
  const player = useAudioPlayer(null, { updateInterval: 100 }), st = useAudioPlayerStatus(player);
  const q = useRef({ list: [] as Clip[], at: -1, loaded: false, ended: false, heard: false, t: 0, run: 0 }).current;
  const [now, setNow] = useState<{ i: number; at: number } | null>(null), [paused, setPaused] = useState(false);
  const halt = () => { q.run++; q.list = []; q.at = -1; try { player.pause(); } catch { /* المشغل اتقفل */ } setNow(null); setPaused(false); };
  const run = (at: number) => {
    const c = q.list[at];
    if (!c) { halt(); return; }
    const same = q.at >= 0 && q.list[q.at]?.uri === c.uri && at !== q.at, mark = ++q.run;
    q.at = at; q.ended = false; q.loaded = false; q.heard = false; setNow({ i: c.i, at });
    (async () => {
      if (!same) player.replace({ uri: c.uri });
      // نستنى الملف الجديد يجهز، وده كمان بيدي وقفة خفيفة بين الآيات
      // نفس الملف بيفضل جاهز، وأندرويد بيقول عليه «غير محمّل» بعد ما يخلص
      for (let n = 0; n < 100; n++) { await new Promise((r) => setTimeout(r, 50)); if (q.run !== mark) return; if (n > 1 && (same || player.isLoaded)) break; }
      if (same || c.a) await player.seekTo(c.a ?? 0);
      if (q.run !== mark) return;
      q.loaded = true; q.t = Date.now(); player.play();
    })().catch(() => { if (q.run === mark) { halt(); setNote('الملف ده مش بيشتغل. امسح التلاوات من «القارئ والمساحة» ونزّلها تاني.'); } });
  };
  const start = async (l: Clip[]) => { halt(); if (!l.length) return; await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, interruptionMode: 'doNotMix', shouldPlayInBackground: false }).catch(() => {}); q.list = l; run(0); };
  useEffect(() => {
    const c = q.list[q.at];
    if (!c || !q.loaded || q.ended) return;
    if (st.playing) q.heard = true;
    // خبر متأخر من الملف اللي قبله: نتجاهله
    if (!q.heard && Date.now() - q.t < 800) return;
    if (st.didJustFinish || (c.b !== undefined && st.currentTime >= c.b)) { q.ended = true; if (c.b !== undefined) player.pause(); run(q.at + 1); }
  }, [st]);
  const toggle = () => { if (paused) player.play(); else player.pause(); setPaused(!paused); };
  const sheikh = (i: number): Clip => ({ uri: uriOf(h.reciter, i), i });
  const mine = (i: number): Clip[] => { if (!rec) return []; const [a, b] = slice(rec, i - rec.from); return b > a ? [{ uri: recUri(rec), i, a, b }] : []; };
  const listen = (from = part.from) => {
    touch(h.reciter, part.from, part.to);
    const once = list.flatMap((i) => Array.from({ length: h.repeat }, () => sheikh(i))), first = list.filter((i) => i >= from).flatMap((i) => Array.from({ length: h.repeat }, () => sheikh(i)));
    start([...first, ...Array.from({ length: h.loop - 1 }, () => once).flat()]);
  };

  /* ---- التسميع ---- */
  const recorder = useAudioRecorder(VOICE);
  const [live, setLive] = useState<{ n: number; t0: number } | null>(null), [tick, setTick] = useState(0), [shown, setShown] = useState(0);
  const marks = useRef<number[]>([]), busy = useRef(false), on = useRef(false);
  useEffect(() => { if (!live) return; const k = setInterval(() => setTick(Date.now()), 500); return () => clearInterval(k); }, [live]);
  const record = async () => {
    if (busy.current) return;
    busy.current = true; halt(); setNote('');
    try {
      const p = await requestRecordingPermissionsAsync();
      if (!p.granted) { setNote('التسميع محتاج إذن المايك.'); if (!p.canAskAgain) Linking.openSettings(); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, interruptionMode: 'doNotMix' });
      await recorder.prepareToRecordAsync();
      if (gone.current) return;
      recorder.record(); on.current = true;
      marks.current = [0]; setShown(0); setTick(Date.now()); setLive({ n: 0, t0: Date.now() });
    } catch { setNote('المايك مش متاح دلوقتي. اقفل أي تطبيق بيستخدمه وجرّب تاني.'); } finally { busy.current = false; }
  };
  const finish = async (keep = true) => {
    if (!on.current || busy.current) return;
    busy.current = true; on.current = false;
    const ms = live ? Date.now() - live.t0 : 0;
    try {
      await recorder.stop();
      const uri = recorder.uri;
      if (keep && uri && ms > 800) { saveRec(uri, { id: `r${Date.now().toString(36)}`, part: id, day, ms, marks: marks.current, from: part.from }); setH(getHifz()); setMode('check'); }
    } catch { setNote('التسجيل ماتحفظش. جرّب تاني.'); } finally { busy.current = false; setLive(null); setAudioModeAsync({ allowsRecording: false }).catch(() => {}); }
  };
  const next = () => {
    if (!live) return;
    if (live.n + 1 >= list.length) { finish(); return; }
    marks.current.push(Date.now() - live.t0); setShown(0); setLive({ ...live, n: live.n + 1 });
  };
  const latest = useRef(finish); latest.current = finish;
  useEffect(() => {
    // مكالمة أو خروج من التطبيق: نحفظ اللي اتسجل
    const a = AppState.addEventListener('change', (x) => { if (x === 'background') latest.current(); });
    return () => { a.remove(); try { if (on.current) recorder.stop().catch(() => {}); } catch { /* اتقفل */ } };
  }, []);
  const leave = () => {
    if (!live) { halt(); onClose(); return; }
    Alert.alert('توقف التسميع؟', 'التسجيل الحالي مش هيتحفظ.', [{ text: 'كمّل', style: 'cancel' }, { text: 'وقف', style: 'destructive', onPress: async () => { await finish(false); onClose(); } }]);
  };
  const awake = !!now || !!live;
  useEffect(() => { if (!awake) return; activateKeepAwakeAsync('hifz').catch(() => {}); return () => { deactivateKeepAwake('hifz').catch(() => {}); }; }, [awake]);
  const back = useRef(leave); back.current = leave;
  useEffect(() => { const b = BackHandler.addEventListener('hardwareBackPress', () => { back.current(); return true; }); return () => b.remove(); }, []);

  const judge = (good: boolean) => { halt(); const n = grade(part, good, day); setPart(n); syncAlarms(); onClose(); };
  const weakCount = Object.values(part.weak).reduce((a, l) => a + l.length, 0);
  const onWord = useRef((i: number, w: number) => { const p = getHifz().parts.find((x) => x.id === id); if (p) setPart(toggleWeak(p, i, w)); }).current;
  const Pick = ({ label, value, opts, set }: { label: string; value: number; opts: [number, string][]; set: (n: number) => void }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}><T mut style={{ width: 74 }}>{label}</T>{opts.map(([n, l]) => <Btn key={n} small on={value === n} title={l} style={{ paddingHorizontal: 4 }} onPress={() => set(n)} />)}</View>
  );
  const speaker = need > 0;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingBottom: 4 }}>
        <IconBtn icon={CaretRight} label="رجوع" onPress={leave} />
        <View style={{ flex: 1 }}><H>{`سورة ${partName(part)}`}</H><T mut>{who.name}</T></View>
      </View>
      {live ? null : <View style={{ paddingHorizontal: 16 }}><Seg value={mode} onChange={(m) => { halt(); setNote(''); setMode(m); }} items={[['listen', 'اسمع', Ear], ['recite', 'سمّع', Microphone], ['check', 'راجع', Check]]} /></View>}
      <ScrollView key={live ? `l${live.n}` : mode} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 24, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
        {mode === 'listen' ? (
          <>
            {list.map((i) => <Ayah key={i} i={i} on={now?.i === i} weak={part.weak[i]} onPress={speaker ? undefined : listen} />)}
            {speaker ? null : <T mut style={{ textAlign: 'center', marginTop: 8 }}>اضغط على أي آية تبدأ منها.</T>}
          </>
        ) : mode === 'recite' ? live ? (
          <Card style={{ marginHorizontal: 4 }}>
            <T mut style={{ textAlign: 'center' }}>{`الآية ${ayahNo(list[live.n])}، ${live.n + 1} من ${list.length}`}</T>
            <Ayah i={list[live.n]} shown={shown} />
          </Card>
        ) : (
          <Card style={{ marginHorizontal: 4 }}>
            <H>سمّع من حفظك</H>
            <T style={{ marginTop: 6 }}>النص هيستخبى والمايك هيسجّلك. بعد كل آية اضغط «الآية اللي بعدها»، ولو نسيت اكشف كلمة. وبعدها تقارن نفسك بالقارئ.</T>
            <T mut style={{ marginTop: 8 }}>{`التسجيل بيفضل على موبايلك بس، وحجمه حوالي ربع ميجا في الدقيقة${h.keepRec ? `، وبيتمسح لوحده بعد ${h.keepRec === 1 ? 'يوم' : `${h.keepRec} أيام`}` : ''}.`}</T>
          </Card>
        ) : (
          <>
            {rec ? null : <Card style={{ marginHorizontal: 4 }}><T>لسه ماسمّعتش المقطع ده، أو التسجيل اتمسح. تقدر تعلّم على الكلمات الصعبة من هنا برضه.</T></Card>}
            <T mut style={{ paddingHorizontal: 10, marginBottom: 6 }}>اضغط على الكلمة اللي غلطت فيها عشان تتعلّم وتفتكرها المرة الجاية.</T>
            {list.map((i) => (
              <View key={i} style={{ marginBottom: 8, borderBottomWidth: 1, borderColor: t.hair, paddingBottom: 8 }}>
                <Ayah i={i} on={now?.i === i} weak={part.weak[i]} onWord={onWord} />
                <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 8 }}>
                  {mine(i).length ? <Btn small icon={Microphone} title="صوتك" onPress={() => start(mine(i))} /> : null}
                  {speaker ? null : <Btn small icon={UserSound} title="القارئ" onPress={() => start([sheikh(i)])} />}
                  {mine(i).length && !speaker ? <Btn small icon={Repeat} title="الاتنين" onPress={() => start([...mine(i), sheikh(i)])} /> : null}
                </View>
              </View>
            ))}
            {rec ? (
              <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 8, marginTop: 4 }}>
                <Btn small icon={ShareNetwork} title="ابعت التسجيل" onPress={() => { Sharing.shareAsync(recUri(rec), { mimeType: 'audio/mp4', UTI: 'public.mpeg-4-audio' }).catch(() => {}); }} />
                <Btn small danger icon={Trash} title={`مسح (${sizeText(rec.kb)})`} onPress={() => { halt(); deleteRecs([rec]); setH(getHifz()); }} />
              </View>
            ) : null}
            <T mut style={{ paddingHorizontal: 10, marginTop: 14 }}>الأداة دي بتساعدك على الحفظ، والحكم على قرايتك ليك إنت. ومش بديل عن القراءة على شيخ متقن، خصوصًا في التشكيل والتجويد.</T>
          </>
        )}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: ins.bottom + 12, borderTopWidth: 1, borderColor: t.hair, backgroundColor: t.solid, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
        {note ? <T style={{ color: t.warn, marginBottom: 8 }}>{note}</T> : null}
        {mode !== 'recite' && need > 0 ? (
          prog ? <View style={{ gap: 6, marginBottom: 6 }}><T mut style={{ textAlign: 'center' }}>{`بننزّل ونراجع سلامة كل آية: ${prog[0]} من ${prog[1]}`}</T><Bar value={prog[0] / prog[1]} /></View>
            : <Btn solo pri icon={DownloadSimple} title={`تنزيل التلاوة (${sizeText(need)})`} style={{ marginBottom: mode === 'check' ? 8 : 0 }} onPress={get} />
        ) : null}
        {mode === 'listen' && !need ? (
          <>
            <Pick label="كرر الآية" value={h.repeat} opts={[[1, '1'], [3, '3'], [5, '5'], [10, '10']]} set={(n) => { halt(); put({ repeat: n }); }} />
            <Pick label="كرر المقطع" value={h.loop} opts={[[1, '1'], [3, '3'], [5, '5'], [10, '10']]} set={(n) => { halt(); put({ loop: n }); }} />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              {now ? <Btn pri icon={paused ? Play : Pause} title={paused ? 'كمّل' : 'وقّف شوية'} onPress={toggle} /> : <Btn pri icon={Play} title="ابدأ السماع" onPress={() => listen()} />}
              {now ? <Btn icon={Stop} title="إيقاف" onPress={halt} /> : null}
            </View>
          </>
        ) : null}
        {mode === 'recite' ? live ? (
          <>
            <Text style={[{ fontFamily: F.bold, fontSize: 24, lineHeight: 36, color: t.warn, textAlign: 'center' }, num]}>{clock(Math.max(0, tick - live.t0))}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <Btn small icon={Eye} title="اكشف كلمة" onPress={() => { const w = quran().a[list[live.n]].split(' ').length; if (shown < w) { onHint(list[live.n], shown); setShown(shown + 1); } }} />
              <Btn small icon={Eye} title="اكشف الآية" onPress={() => setShown(999)} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Btn pri icon={live.n + 1 < list.length ? Check : Stop} title={live.n + 1 < list.length ? 'الآية اللي بعدها' : 'خلصت'} onPress={next} />
              {live.n + 1 < list.length ? <Btn icon={Stop} title="إنهاء" onPress={() => finish()} /> : null}
            </View>
          </>
        ) : <Btn solo pri icon={Microphone} title="ابدأ التسميع" onPress={record} /> : null}
        {mode === 'check' ? (
          <>
            <T mut style={{ textAlign: 'center', marginBottom: 6 }}>{weakCount ? `علّمت على ${weakCount} ${weakCount > 10 ? 'كلمة' : 'كلمات'}` : 'حكمك على حفظك للمقطع'}</T>
            <View style={{ flexDirection: 'row', gap: 8 }}><Btn pri icon={Check} title="أتقنته" onPress={() => judge(true)} /><Btn icon={ArrowsClockwise} title="هعيده بكرة" onPress={() => judge(false)} /></View>
          </>
        ) : null}
      </View>
    </View>
  );
  /** كلمة محتاجة تلميح = كلمة ضعيفة، بتتعلّم لوحدها */
  function onHint(i: number, w: number) { const p = getHifz().parts.find((x) => x.id === id); if (p && !p.weak[i]?.includes(w)) setPart(toggleWeak(p, i, w)); }
}
