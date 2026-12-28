import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Sharing from 'expo-sharing';
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, BackHandler, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { grade, reciter, slice, toggleWeak, type Part, type Rec } from '../hifz';
import { ArrowsClockwise, CaretRight, Check, DownloadSimple, Ear, Eye, EyeSlash, Microphone, Pause, Play, Repeat, ShareNetwork, Stop, Trash, UserSound } from '../icons';
import { marksOf, newLive, step, toText, wordSizes, type Live, type Mark } from '../listen';
import { isLoaded, live as engine, liveReady, LIVE_MB, loadLive, releaseLive, tempRec } from '../live';
import { arabic, ayahNo, quran, surahName, surahOf } from '../quran';
import { deleteRecs, download, getHifz, missingKb, recExists, recUri, saveRec, setHifz, sizeText, touch, uriOf } from '../recite';
import { syncAlarms } from '../alarms';
import { pause as pauseQuran } from '../player';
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

/**
 * كلمات الآية. marks = حالة كل كلمة وقت التسميع، ومن غيرها الآية ظاهرة كلها.
 * الكلمة المستخبية مكتوبة بشفافية صفر جوه مربع: أندرويد بيتجاهل اللون الشفاف وبيرسمها سودا.
 */
const Ayah = memo(function Ayah({ i, on, marks, peek, weak, onWord, onPress, green }: { i: number; on?: boolean; /** الكلمة الصح باللون الأخضر */ green?: boolean; marks?: Mark[]; peek?: string; weak?: number[]; onWord?: (i: number, w: number) => void; onPress?: (i: number) => void }) {
  const t = useTheme(), words = quran().a[i].split(' '), hidden = marks?.some((m) => m === 'hide');
  return (
    <Pressable disabled={!onPress} onPress={() => onPress?.(i)} accessibilityLabel={hidden ? `الآية ${ayahNo(i)}، فيها كلمات مستخبية` : quran().e[i]} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, paddingHorizontal: 10, borderRadius: 16, backgroundColor: on ? t.soft : 'transparent' }}>
      {words.map((w, n) => {
        const m = marks?.[n] ?? 'ok', hint = m === 'hide' && (peek === 'all' || peek?.split(',').includes(String(n))), see = m !== 'hide' || hint, bad = m === 'bad' || (!marks && weak?.includes(n));
        return (
          <View key={n} accessible={!see} accessibilityLabel={see ? undefined : 'كلمة مستخبية'} style={{ borderRadius: 8, backgroundColor: see ? 'transparent' : t.soft }}>
            <Text suppressHighlighting importantForAccessibility={see ? 'auto' : 'no'} onPress={onWord ? () => onWord(i, n) : onPress ? () => onPress(i) : undefined}
              style={{ fontFamily: F.quran, fontSize: 25, lineHeight: 52, writingDirection: 'rtl', opacity: see ? 1 : 0, color: bad ? t.warn : m === 'ask' ? t.amber : hint ? t.mut : green && marks && m === 'ok' ? t.pri : t.tx, textDecorationLine: bad ? 'underline' : 'none' }}>{w}</Text>
          </View>
        );
      })}
      <Text style={{ fontFamily: F.quran, fontSize: 25, lineHeight: 52, color: t.gold }}>{`\u06dd${arabic(ayahNo(i))}`}</Text>
    </Pressable>
  );
}, (a, b) => a.i === b.i && a.on === b.on && a.green === b.green && a.peek === b.peek && a.weak === b.weak && a.onWord === b.onWord && !!a.onPress === !!b.onPress && a.marks?.join() === b.marks?.join());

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
  // التسميع والحفظ ليهم صوتهم، فالمشغّل المتواصل يقف
  useEffect(pauseQuran, []);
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

  /* ---- التسميع المباشر: كل كلمة تظهر لما تتقال ---- */
  const [eng, setEng] = useState<'none' | 'get' | 'load' | 'ok' | 'fail'>(() => (!engine ? 'none' : isLoaded() ? 'ok' : liveReady() ? 'load' : 'get'));
  const [pct, setPct] = useState<number | null>(null), [manual, setManual] = useState(false);
  const [follow, setFollow] = useState<Live | null>(null), [t0, setT0] = useState(0), [peek, setPeek] = useState<'' | 'word' | 'ayah'>(''), [lag, setLag] = useState(0), [ending, setEnding] = useState(false);
  const [asks, setAsks] = useState<Record<number, Mark[]>>({});
  const cur = useRef<Live | null>(null), temp = useRef<{ uri: string; path: string } | null>(null);
  const sizes = useMemo(() => list.map((i) => wordSizes(quran().a[i], i)), [list]);
  const smart = !!engine && eng !== 'none' && !manual;
  const prepare = async () => {
    setNote(''); setEng('load');
    const got: Record<string, number> = {}, sub = engine?.addListener('onProgress', (e) => { got[e.key] = e.loaded; if (!gone.current) setPct(Math.min(1, Object.values(got).reduce((a, b) => a + b, 0) / (41.7 * 1e6))); });
    try { await loadLive(); if (!gone.current) setEng('ok'); }
    catch { if (!gone.current) { setEng('fail'); setNote(liveReady() ? 'محرك التسميع ماشتغلش على الموبايل ده. تقدر تسمّع بالطريقة اليدوية.' : 'التنزيل ماكملش. اتأكد من النت وجرّب تاني.'); } }
    finally { sub?.remove(); if (!gone.current) setPct(null); }
  };
  // المحرك بياخد ثواني يجهز، فبنبدأ بدري
  useEffect(() => { if (eng === 'load') prepare(); return () => releaseLive(); }, []);
  const feed = (json: string) => { const l = cur.current; if (!l) return; const n = step(l, json); if (n !== l) { if (n.max > l.max) setPeek((p) => (p === 'word' ? '' : p)); cur.current = n; setFollow(n); } };
  useEffect(() => {
    if (!engine) return;
    const a = engine.addListener('onEvent', (e) => feed(e.json)), b = engine.addListener('onLag', (e) => setLag(e.seconds));
    return () => { a.remove(); b.remove(); };
  }, []);
  useEffect(() => { if (!follow) return; const k = setInterval(() => setTick(Date.now()), 500); return () => clearInterval(k); }, [!!follow]);
  const begin = async () => {
    if (busy.current || !engine) return;
    busy.current = true; halt(); setNote('');
    try {
      const p = await requestRecordingPermissionsAsync();
      if (!p.granted) { setNote('التسميع محتاج إذن المايك.'); if (!p.canAskAgain) Linking.openSettings(); return; }
      const l = newLive(surahOf(part.from) + 1, ayahNo(part.from), sizes.map((x) => x.reduce((a, b) => a + b, 0)));
      cur.current = l; temp.current = tempRec();
      await engine.start(l.surah, ayahNo(part.from), ayahNo(part.to), temp.current.path);
      if (gone.current) { engine.cancel().catch(() => {}); return; }
      setPeek(''); setLag(0); setTick(Date.now()); setT0(Date.now()); setFollow(cur.current);
    } catch (e) { cur.current = null; setNote((e as { code?: string }).code === 'NO_MIC' ? 'المايك مش متاح دلوقتي. اقفل أي تطبيق بيستخدمه وجرّب تاني.' : 'التسميع ماشتغلش. جرّب تاني، أو استخدم الطريقة اليدوية.'); }
    finally { busy.current = false; }
  };
  const done = async (keep = true) => {
    if (!cur.current || busy.current || !engine) return;
    busy.current = true; setEnding(true);
    try {
      if (!keep) { await engine.cancel(); return; }
      const x = await engine.stop();
      x.events.forEach(feed);
      const l = cur.current;
      if (!l) return;
      const m = marksOf(l), bad: Record<string, number[]> = {}, all: Record<number, Mark[]> = {};
      l.ayahs.forEach((a, n) => { const w = toText(sizes[n], m, a.first); all[list[n]] = w; w.forEach((v, k) => { if (v === 'bad') (bad[list[n]] ??= []).push(k); }); });
      // الأحمر بيتعلّم لوحده، والمستخدم يقدر يشيله لو المحرك غلطان
      const p = getHifz().parts.find((y) => y.id === id);
      if (p && Object.keys(bad).length) { const weak = { ...p.weak }; for (const k of Object.keys(bad)) weak[k] = [...new Set([...(weak[k] ?? []), ...bad[k]])].sort((a, b) => a - b); setPart({ ...p, weak }); }
      if (x.saved && x.ms > 800 && temp.current) { try { saveRec(temp.current.uri, { id: `r${Date.now().toString(36)}`, part: id, day, ms: x.ms, marks: l.marks, from: part.from }); setH(getHifz()); } catch { setNote('المتابعة اتحفظت، بس التسجيل ماتحفظش.'); } }
      if (l.max) { setAsks(all); setMode('check'); } else setNote('ماسمعناش آيات المقطع ده. قرّب الموبايل من صوتك وابدأ من أول آية.');
    } catch { setNote('التسميع وقف قبل ما يكمل. جرّب تاني.'); }
    finally { busy.current = false; cur.current = null; if (!gone.current) { setEnding(false); setFollow(null); } }
  };
  const doneRef = useRef(done); doneRef.current = done;
  useEffect(() => { const a = AppState.addEventListener('change', (x) => { if (x === 'background') doneRef.current(); }); return () => { a.remove(); if (cur.current) engine?.cancel().catch(() => {}); }; }, []);
  // خلص المقطع: نستنى 3 ثواني يمكن بيعيد كلمة، وبعدها نقفل لوحدنا
  useEffect(() => { if (!follow || ending || follow.max < follow.heard.length) return; const k = setTimeout(() => doneRef.current(), 3000); return () => clearTimeout(k); }, [follow, ending]);
  const state = follow ? marksOf(follow) : null, at = follow ? (follow.max >= follow.heard.length ? list.length - 1 : follow.ayahs.findIndex((a) => follow.max < a.first + a.count)) : 0;
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null), tops = useRef<Record<number, number>>({});
  useEffect(() => { if (follow) scroll.current?.scrollTo({ y: Math.max(0, (tops.current[at] ?? 0) - 90), animated: true }); }, [at, !!follow]);
  /** أول كلمة لسه مستخبية في الآية الحالية */
  const nextWord = (m: Mark[]) => m.findIndex((x) => x === 'hide');

  const leave = () => {
    if (follow) { Alert.alert('توقف التسميع؟', 'التسجيل الحالي مش هيتحفظ.', [{ text: 'كمّل', style: 'cancel' }, { text: 'وقف', style: 'destructive', onPress: async () => { await done(false); onClose(); } }]); return; }
    if (!live) { halt(); onClose(); return; }
    Alert.alert('توقف التسميع؟', 'التسجيل الحالي مش هيتحفظ.', [{ text: 'كمّل', style: 'cancel' }, { text: 'وقف', style: 'destructive', onPress: async () => { await finish(false); onClose(); } }]);
  };
  const awake = !!now || !!live || !!follow;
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
      {live || follow ? null : <View style={{ paddingHorizontal: 16 }}><Seg value={mode} onChange={(m) => { halt(); setNote(''); setMode(m); }} items={[['listen', 'اسمع', Ear], ['recite', 'سمّع', Microphone], ['check', 'راجع', Check]]} /></View>}
      <ScrollView ref={scroll} key={follow ? 'live' : live ? `l${live.n}` : mode} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 24, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
        {mode === 'listen' ? (
          <>
            {list.map((i) => <Ayah key={i} i={i} on={now?.i === i} weak={part.weak[i]} onPress={speaker ? undefined : listen} />)}
            {speaker ? null : <T mut style={{ textAlign: 'center', marginTop: 8 }}>اضغط على أي آية تبدأ منها.</T>}
          </>
        ) : follow && state ? (
          <>
            {list.map((i, n) => { const m = toText(sizes[n], state, follow.ayahs[n].first); return <View key={i} onLayout={(e) => { tops.current[n] = e.nativeEvent.layout.y; }}><Ayah green i={i} on={n === at} marks={m} peek={n !== at || !peek ? '' : peek === 'ayah' ? 'all' : String(nextWord(m))} /></View>; })}
          </>
        ) : mode === 'recite' ? live ? (
          <Card style={{ marginHorizontal: 4 }}>
            <T mut style={{ textAlign: 'center' }}>{`الآية ${ayahNo(list[live.n])}، ${live.n + 1} من ${list.length}`}</T>
            <Ayah i={list[live.n]} marks={quran().a[list[live.n]].split(' ').map((_, n) => (n < shown ? 'ok' : 'hide'))} />
          </Card>
        ) : (
          <Card style={{ marginHorizontal: 4 }}>
            <H>سمّع من حفظك</H>
            {smart ? (
              <>
                <T style={{ marginTop: 6 }}>النص هيستخبى، وكل كلمة تظهر لما تقولها:</T>
                <T style={{ marginTop: 6, color: t.pri }}>أخضر: اتقالت صح.</T>
                <T style={{ color: t.warn }}>أحمر: غلط أو اتنسيت.</T>
                <T style={{ color: t.amber }}>برتقالي: البرنامج مش متأكد، راجعها بنفسك.</T>
                <T mut style={{ marginTop: 8 }}>البرنامج ممكن تعدّي عليه غلطة أو يعلّم على كلمة صح، ومش بيحكم على التشكيل والتجويد. بعد التسميع اسمع نفسك وقارن بالقارئ.</T>
                {eng === 'get' || eng === 'fail' ? <T mut style={{ marginTop: 8 }}>{`أول مرة بس بينزّل ملف السمع (${LIVE_MB} م.ب)، وبعدها يشتغل من غير نت. صوتك مش بيخرج من الموبايل.`}</T> : null}
              </>
            ) : <T style={{ marginTop: 6 }}>النص هيستخبى والمايك هيسجّلك. بعد كل آية اضغط «الآية اللي بعدها»، ولو نسيت أظهر كلمة. وبعدها تقارن نفسك بالقارئ.</T>}
            <T mut style={{ marginTop: 8 }}>{`التسجيل بيفضل على موبايلك بس، وحجمه حوالي ربع ميجا في الدقيقة${h.keepRec ? `، وبيتمسح لوحده بعد ${h.keepRec === 1 ? 'يوم' : `${h.keepRec} أيام`}` : ''}.`}</T>
          </Card>
        ) : (
          <>
            {rec ? null : <Card style={{ marginHorizontal: 4 }}><T>لسه ماسمّعتش المقطع ده، أو التسجيل اتمسح. تقدر تعلّم على الكلمات الصعبة من هنا برضه.</T></Card>}
            <T mut style={{ paddingHorizontal: 10, marginBottom: 6 }}>{Object.keys(asks).length ? 'الأخضر اتقال صح، والأحمر محتاج تركيز، والبرتقالي البرنامج مش متأكد منه. لو كلمة متعلّمة غلط اضغط عليها تتشال.' : 'اضغط على الكلمة اللي غلطت فيها عشان تتعلّم وتفتكرها المرة الجاية.'}</T>
            {list.map((i) => (
              <View key={i} style={{ marginBottom: 8, borderBottomWidth: 1, borderColor: t.hair, paddingBottom: 8 }}>
                <Ayah green i={i} on={now?.i === i} marks={asks[i] ? quran().a[i].split(' ').map((_, n) => (part.weak[i]?.includes(n) ? 'bad' : asks[i][n] === 'ask' ? 'ask' : 'ok')) : undefined} weak={part.weak[i]} onWord={onWord} />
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
        {follow && state ? (() => {
          const m = toText(sizes[at], state, follow.ayahs[at].first), w = nextWord(m);
          return (
            <>
              <Text style={[{ fontFamily: F.bold, fontSize: 24, lineHeight: 36, color: t.warn, textAlign: 'center' }, num]}>{clock(Math.max(0, tick - t0))}</Text>
              <T mut style={{ textAlign: 'center', marginBottom: 8 }}>{ending ? 'بنراجع آخر كلمات' : lag >= 1.5 ? `الموبايل متأخر عنك ${Math.round(lag)} ث، اقرا على مهلك` : follow.max ? `الآية ${ayahNo(list[at])}` : 'اقرا، إحنا سامعينك'}</T>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                <Btn small disabled={ending || w < 0} icon={peek === 'word' ? EyeSlash : Eye} title={peek === 'word' ? 'أخفي الكلمة' : 'أظهر الكلمة'} onPress={() => { if (peek !== 'word') onHint(list[at], w); setPeek(peek === 'word' ? '' : 'word'); }} />
                <Btn small disabled={ending || w < 0} icon={peek === 'ayah' ? EyeSlash : Eye} title={peek === 'ayah' ? 'أخفي الآية' : 'أظهر الآية'} onPress={() => setPeek(peek === 'ayah' ? '' : 'ayah')} />
              </View>
              <Btn solo pri disabled={ending} icon={Stop} title="خلصت" onPress={() => done()} />
            </>
          );
        })() : mode === 'recite' ? live ? (() => {
          const w = quran().a[list[live.n]].split(' ').length;
          return (
            <>
              <Text style={[{ fontFamily: F.bold, fontSize: 24, lineHeight: 36, color: t.warn, textAlign: 'center' }, num]}>{clock(Math.max(0, tick - live.t0))}</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                <Btn small disabled={shown >= w} icon={Eye} title="أظهر كلمة" onPress={() => { onHint(list[live.n], shown); setShown(shown + 1); }} />
                <Btn small disabled={!shown || shown >= w} icon={EyeSlash} title="أخفي كلمة" onPress={() => setShown(shown - 1)} />
                <Btn small icon={shown >= w ? EyeSlash : Eye} title={shown >= w ? 'أخفي الآية' : 'أظهر الآية'} onPress={() => setShown(shown >= w ? 0 : w)} />
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Btn pri icon={live.n + 1 < list.length ? Check : Stop} title={live.n + 1 < list.length ? 'الآية اللي بعدها' : 'خلصت'} onPress={next} />
                {live.n + 1 < list.length ? <Btn icon={Stop} title="إنهاء" onPress={() => finish()} /> : null}
              </View>
            </>
          );
        })() : smart ? (
          <>
            {eng === 'load' ? (
              <View style={{ gap: 8, marginBottom: 8, alignItems: 'center' }}>
                <T mut style={{ textAlign: 'center' }}>{pct !== null && pct < 1 ? `بننزّل ملف السمع: ${Math.round(pct * 100)}%` : 'بنجهّز السمع، ممكن ياخد لحد نص دقيقة'}</T>
                {pct !== null && pct < 1 ? <Bar value={pct} /> : <ActivityIndicator color={t.pri} />}
              </View>
            ) : eng === 'ok' ? <Btn solo pri icon={Microphone} title="ابدأ التسميع" onPress={begin} /> : <Btn solo pri icon={DownloadSimple} title={`تنزيل ملف السمع (${LIVE_MB} م.ب)`} onPress={prepare} />}
            <Btn solo small title="سمّع بالطريقة اليدوية" style={{ marginTop: 8 }} onPress={() => { setNote(''); setManual(true); }} />
          </>
        ) : (
          <>
            <Btn solo pri icon={Microphone} title="ابدأ التسميع" onPress={record} />
            {manual ? <Btn solo small title="ارجع للمتابعة الذكية" style={{ marginTop: 8 }} onPress={() => { setNote(''); setManual(false); }} /> : null}
          </>
        ) : null}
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
