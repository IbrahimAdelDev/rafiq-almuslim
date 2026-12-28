import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Location from 'expo-location';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, PanResponder, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { stopSound } from '../alarms';
import { askMic, canHear, deaf, hear } from '../ear';
import { hijri } from '../hijri';
import { reciter } from '../hifz';
import { Ear, GearSix, Microphone, SpeakerHigh, UserSound } from '../icons';
import { markSalah } from '../plan';
import * as quranPlayer from '../player';
import { addDays, getPlace, getSettings, NAMES, SALAH, timesFor, upcoming } from '../prayer';
import { quran, surahOf } from '../quran';
import { ayahFile, download, getHifz, has, touch, uriOf } from '../recite';
import { hush, say } from '../say';
import { qibla } from '../solar';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { clockWords, gapFor, gapWords, nextGap, spanWords, timesWords, understand, yesNo, type Cmd, type Seg } from '../voice';
import { getVoice, setVoice } from '../voicecfg';
import { book, dhikrJob, endOf, headMs, placeSaid, quranJob, surahSaid, type Item, type Job } from '../voicejobs';
import { getSalah, setSalah } from '../worship';

type Phase = 'idle' | 'bg' | 'talk' | 'play' | 'gap' | 'listen' | 'count' | 'qibla';
const LABEL: Record<Phase, string> = { idle: 'المس الشاشة واتكلم', bg: 'القرآن شغال', talk: 'بتكلم', play: 'اسمع', gap: 'قول ورا القارئ', listen: 'سامعك، اتكلم', count: 'المس مع كل مرة', qibla: 'القبلة' };
const LABEL_F: Record<Phase, string> = { ...LABEL, idle: 'المسي الشاشة واتكلمي', play: 'اسمعي', gap: 'قولي ورا القارئ', listen: 'سامعاكي، اتكلمي', count: 'المسي مع كل مرة' };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const buzz = (n: 'tap' | 'turn' | 'ok') => { (n === 'ok' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.impactAsync(n === 'tap' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light)).catch(() => {}); };

/** وضع الصوت: شاشة واحدة كلها زر. لمسة = أمر، سحب = التالي والسابق، ضغطة طويلة = مساعدة. */
export default function Voice({ go, onGo, onSettings, onExit }: { go: string | null; onGo: () => void; onSettings: () => void; onExit: () => void }) {
  const t = useTheme(), ins = useSafeAreaInsets(), fem = getVoice().fem, b = useMemo(book, []);
  const [phase, setPhase] = useState<Phase>('idle'), [text, setText] = useState(''), [title, setTitle] = useState(''), [left, setLeft] = useState(0), [ayah, setAyah] = useState(-1);
  const player = useAudioPlayer(null, { updateInterval: 80 }), st = useAudioPlayerStatus(player);
  const R = useRef({ run: 0, phase: 'idle' as Phase, job: null as Job | null, n: 0, sel: -1, selAt: 0, count: 0, need: null as Item['count'] | null, uri: '', at: 0, playing: null as null | { b?: number; t: number; heard: boolean; end: (ok: boolean) => void }, touched: '', /** آخر حاجة اتشغلت كانت في المشغّل المتواصل */ far: false, awayAt: 0, alive: true }).current;
  /** صيغة الكلام: مؤنث أو مذكر */
  const g = (f: string, m: string) => (getVoice().fem ? f : m);
  const to = (p: Phase) => { R.phase = p; if (R.alive) { setPhase(p); if (p !== 'play' && p !== 'gap') setAyah(-1); } };
  /** يوقف كل حاجة شغالة ويرجّع رقم الجولة الجديدة */
  const halt = () => { R.run++; quranPlayer.pause(); hush(); deaf(); const p = R.playing; R.playing = null; try { player.pause(); } catch { /* اتقفل */ } p?.end(false); return R.run; };

  /* ---- صوت القارئ ---- */
  const loading = useRef(new Map<number, Promise<boolean>>()).current;
  const fetchAyah = (i: number): Promise<boolean> => {
    const who = getVoice().reciter;
    if (has(who, i)) return Promise.resolve(true);
    let p = loading.get(i);
    if (!p) { p = download(who, i, i, () => {}, () => !R.alive).catch(() => false).finally(() => loading.delete(i)); loading.set(i, p); }
    return p;
  };
  useEffect(() => {
    const p = R.playing;
    if (!p) return;
    if (st.playing) p.heard = true;
    // خبر متأخر من الملف اللي قبله
    if (!p.heard && Date.now() - p.t < 800) return;
    if (st.didJustFinish || (p.b !== undefined && st.currentTime >= p.b)) { if (!st.didJustFinish) player.pause(); R.at = st.didJustFinish ? -1 : p.b!; R.playing = null; p.end(true); }
  }, [st]);
  /** تشغيل آية أو قطعة منها. بترجع لما تخلص. */
  const recite = async (s: Extract<Seg, { i: number }>, run: number): Promise<'ok' | 'cut' | 'net' | 'bad'> => {
    const who = getVoice().reciter;
    if (!has(who, s.i)) {
      const slow = setTimeout(() => { if (R.run === run) say('لحظة، بتنزل'); }, 2500), ok = await fetchAyah(s.i);
      clearTimeout(slow);
      if (R.run !== run) return 'cut';
      if (!ok) return 'net';
      hush();
    }
    const key = `${who}/${ayahFile(s.i).slice(0, 3)}/${store.dayKey()}`;
    if (R.touched !== key) { R.touched = key; touch(who, s.i, s.i); }
    const uri = uriOf(who, s.i), a = s.a ?? 0, on = R.uri === uri;
    try {
      if (!on) { player.replace({ uri }); R.uri = uri; for (let n = 0; n < 100; n++) { await sleep(50); if (R.run !== run) return 'cut'; if (n > 1 && player.isLoaded) break; } }
      // القطعة اللي بعدها على طول: نكمل من مكاننا من غير تقديم
      if (on ? R.at !== a || a === 0 : a > 0) await player.seekTo(a);
      if (R.run !== run) return 'cut';
      const done = new Promise<boolean>((end) => { R.playing = { b: s.b ?? endOf(who, s.i), t: Date.now(), heard: false, end }; });
      R.at = NaN;
      player.play();
      const watch = setTimeout(() => { const p = R.playing; if (p && !p.heard && R.run === run) { R.playing = null; R.uri = ''; p.end(false); } }, 8000);
      const ok = await done;
      clearTimeout(watch);
      return R.run !== run ? 'cut' : ok ? 'ok' : 'bad';
    } catch { R.uri = ''; return R.run === run ? 'bad' : 'cut'; }
  };

  /* ---- الكلام ---- */
  const talk = async (s: string, after?: () => void) => { const run = halt(); to('talk'); setText(s); await say(s); if (R.run !== run) return; to('idle'); after?.(); };

  /* ---- المشغّل المتواصل: بيكمل بعد الخروج وقفل الشاشة ---- */
  const far = quranPlayer.usePlay();
  const playFar = async (i: number, intro: string) => {
    const run = halt();
    R.job = null; R.far = true; to('talk');
    if (intro) { setText(intro); await say(`${intro} أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ`); if (R.run !== run) return; }
    quranPlayer.playFrom(i, getVoice().reciter); setText(''); to('bg');
  };
  useEffect(() => {
    if (far.on) { const s = quran().s[surahOf(far.ayah)]; if (R.far && getVoice().stop?.i !== far.ayah) setVoice({ stop: { i: far.ayah, to: s[2] + s[3] - 1 } }); }
    // رجعنا والتشغيل شغال من قبلها، أو اتشغل من شاشة القفل
    if (far.playing && R.phase === 'idle') { R.job = null; R.far = true; to('bg'); }
    if (R.phase === 'bg' && far.error) talk(g('النت مش شغال والآية دي لسه مانزلتش. لما يرجع المسي الشاشة وقولي كمّل.', 'النت مش شغال والآية دي لسه مانزلتش. لما يرجع المس الشاشة وقول كمّل.'));
    if (R.phase === 'bg' && !far.playing) to('idle');
  }, [far]);

  /* ---- التشغيل ---- */
  const savePlace = (job: Job, i: number) => {
    if (job.kind !== 'q' || job.size < 5) return;
    let end = job.to!;
    if (i > end) { if (i > 6235) i = 0; const s = quran().s[surahOf(i)]; end = s[2] + s[3] - 1; }
    setVoice({ stop: { i, to: end } });
  };
  const play = async (job: Job, n = 0, skipIntro = false) => {
    const run = halt();
    R.job = job; R.far = false; R.n = n; R.sel = -1; to('play'); setTitle(job.title);
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, interruptionMode: 'doNotMix', shouldPlayInBackground: false }).catch(() => {});
    if (R.run !== run) return;
    if (!skipIntro) {
      if (job.intro) { setText(job.intro); await say(job.intro); if (R.run !== run) return; }
      if (job.kind === 'q') { setText('أعوذ بالله من الشيطان الرجيم'); await say('أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ'); if (R.run !== run) return; if (getVoice().repeat) { to('gap'); await sleep(gapFor(getVoice().gap, 1500)); if (R.run !== run) return; } }
    }
    for (; R.n < job.size; R.n++) {
      const v = getVoice(), item = job.at(R.n, v.repeat, v.reciter);
      if (item.ayah !== undefined) savePlace(job, item.ayah);
      // نجهّز اللي جاي بدري
      for (let k = 0, want = 0; k < 6 && R.n + k < job.size && want < 6; k++) for (const x of job.at(R.n + k, false, v.reciter).segs) if ('i' in x && want < 6) { want++; fetchAyah(x.i); }
      setTitle(job.kind === 'q' ? item.label : `${job.title}، ${R.n + 1} من ${job.size}`);
      for (const [m, s] of item.segs.entries()) {
        to('play'); setAyah('i' in s ? s.i : -1); setText('i' in s ? '' : s.say);
        let t0 = Date.now();
        if ('i' in s) {
          const r = await recite(s, run);
          if (r === 'cut') return;
          if (r === 'net') { await talk(`${g('الآية دي لسه مانزلتش، والنت مش شغال. لما يرجع المسي الشاشة وقولي كمّل.', 'الآية دي لسه مانزلتش، والنت مش شغال. لما يرجع المس الشاشة وقول كمّل.')}`); return; }
          if (r === 'bad') { await talk('حصلت مشكلة في تشغيل الصوت. جرّب تاني كمان شوية.'); return; }
          const d = player.duration || 0, len = ((s.b ?? endOf(v.reciter, s.i) ?? d) - (s.a ?? 0)) * 1000;
          if (len > 0) t0 = Date.now() - len;
        } else { const ok = await say(s.say); if (R.run !== run) return; if (!ok) { await sleep(400); if (R.run !== run) return; } }
        if (v.repeat && !('flat' in s && s.flat)) {
          const nx = item.segs[m + 1] ?? (R.n + 1 < job.size ? job.at(R.n + 1, true, v.reciter).segs[0] : undefined), head = nx && 'i' in nx && !nx.a ? headMs(v.reciter, nx.i) : 0;
          to('gap'); buzz('turn'); await sleep(gapFor(v.gap, Date.now() - t0, head)); if (R.run !== run) return; }
      }
      if (item.count) {
        to('talk'); const c = item.count, s = g(`قوليها ${timesWords(c.n)}، والمسي الشاشة مع كل مرة.`, `قولها ${timesWords(c.n)}، والمس الشاشة مع كل مرة.`);
        setText(s); await say(s); if (R.run !== run) return;
        if (!(await counting(c, run))) return;
      }
      item.done?.();
    }
    R.job = null;
    if (job.kind === 'd') { buzz('ok'); await talk(`خلصت ${job.title}. تقبل الله منك.`); return; }
    savePlace(job, job.to! + 1);
    buzz('ok');
    const next = getVoice().stop;
    await talk(job.size >= 5 && next ? `خلصت ${job.title}. ${g('لو عايزة نكمّل، المسي الشاشة وقولي كمّل، ونبدأ', 'لو عايز نكمّل، المس الشاشة وقول كمّل، ونبدأ')} ${placeSaid(next.i)}.` : `خلصت ${job.title}.`);
  };
  /** عدّ باللمس. بترجع true لما العدد يكمل. */
  const counting = async (c: NonNullable<Item['count']>, run: number) => {
    R.need = c; R.count = 0; setLeft(c.n); setText(c.text); to('count');
    while (R.run === run && R.count < c.n) await sleep(60);
    return R.run === run;
  };
  const tick = () => {
    const c = R.need;
    if (!c || R.count >= c.n) return;
    R.count++; setLeft(c.n - R.count); buzz(R.count >= c.n ? 'ok' : 'tap');
    if (R.count < c.n && R.count % 33 === 0) { hush(); say(String(R.count)); }
  };
  const move = (d: 1 | -1) => {
    const job = R.job;
    if (!job) return;
    const n = Math.max(0, R.n + d);
    if (n >= job.size) { talk(`دي آخر حاجة في ${job.title}.`); return; }
    play(job, n, true);
  };
  const resume = () => {
    const s = getVoice().stop;
    if (R.far && far.on) { halt(); quranPlayer.setPlaying(true); to('bg'); return; }
    if (R.job && R.job.kind === 'd' && R.n < R.job.size) { play(R.job, R.n, true); return; }
    if (R.job && R.job.kind === 'q' && R.job.size < 5) { play(R.job, R.n, true); return; }
    if (s && !getVoice().repeat) { playFar(s.i, `${placeSaid(s.i)}.`); return; }
    if (s) play(quranJob(s.i, s.to, `سورة ${surahSaid(surahOf(s.i))}`)); else play(quranJob(0, 6, 'سورة الفاتحة'));
  };

  /* ---- المواقيت والقبلة ---- */
  const when = (k?: (typeof SALAH)[number] | 'Sunrise') => {
    const now = new Date(), u = upcoming(now);
    let at = u.at, key: keyof typeof NAMES = u.key;
    if (k) { key = k; at = timesFor(now)[k]; if (at <= now) at = timesFor(addDays(now, 1))[k]; }
    return `${NAMES[key]} الساعة ${clockWords(at, false)}، يعني بعد ${spanWords(at.getTime() - now.getTime())}.`;
  };
  const compass = async () => {
    const run = halt(); to('qibla'); setTitle('القبلة'); setText('');
    const s = g('امسكي الموبايل مفرود على إيدك، ولفي حوالين نفسك بالراحة.', 'امسك الموبايل مفرود على إيدك، ولف حوالين نفسك بالراحة.');
    setText(s); await say(s); if (R.run !== run) return;
    let h: number | null = null, acc = 3, sub: Location.LocationSubscription | null = null;
    try {
      if (!(await Location.requestForegroundPermissionsAsync()).granted) { await talk('القبلة محتاجة إذن الموقع من إعدادات الموبايل.'); return; }
      sub = await Location.watchHeadingAsync((x) => { const v = x.trueHeading >= 0 ? x.trueHeading : x.magHeading; if (v >= 0) { h = v; acc = x.accuracy; } });
      const p = getPlace(), q = qibla(p.lat, p.lng), t0 = Date.now();
      let fine = 0;
      while (R.run === run && Date.now() - t0 < 120000) {
        await sleep(h === null ? 500 : 700);
        if (R.run !== run) break;
        if (h === null) { if (Date.now() - t0 > 6000) { sub.remove(); await talk('الموبايل ده مفيهوش بوصلة شغالة.'); return; } continue; }
        const d = ((q - h + 540) % 360) - 180, a = Math.abs(d), side = d > 0 ? 'يمين' : 'شمال';
        const m = a <= 8 ? 'كده القبلة قدامك' : a <= 30 ? `${g('لفي', 'لف')} ${side} سنة صغيرة` : a <= 110 ? `${g('لفي', 'لف')} ${side}` : g('القبلة في ضهرك، لفي ورا', 'القبلة في ضهرك، لف ورا');
        setText(m); if (a <= 8) buzz('ok');
        await say(acc <= 0 ? `${m}. البوصلة مش مظبوطة، ${g('حركي', 'حرك')} الموبايل على شكل تمانية.` : m);
        fine = a <= 8 ? fine + 1 : 0;
        if (fine >= 3) break;
      }
    } catch { if (R.run === run) { sub?.remove(); await talk('مش قادر أقرا البوصلة دلوقتي.'); return; } }
    sub?.remove();
    if (R.run === run) { halt(); to('idle'); }
  };

  /* ---- الأوامر ---- */
  const help = () => talk([
    g('المسي الشاشة في أي مكان، وبعد الصفارة قولي اللي عايزاه. مثلاً:', 'المس الشاشة في أي مكان، وبعد الصفارة قول اللي عايزه. مثلاً:'),
    'شغل سورة يس. أو: كمّل القرآن. أو: جزء عم. أو: آية الكرسي.', 'أذكار الصباح. أذكار النوم. أذكار بعد الصلاة. دعاء السفر.',
    'الصلاة الجاية إمتى. الساعة كام. القبلة فين. سبحة.',
    g('وفي أي وقت المسي الشاشة وقولي: وقف، أو كمّل، أو كرر.', 'وفي أي وقت المس الشاشة وقول: وقف، أو كمّل، أو كرر.'),
    g('ولو قلتي: من غير ترديد، القارئ يقرا على طول. ولو قلتي: ردد، يقف عشان تقولي وراه. ولو قلتي: اقف خمس ثواني، دي مدة الوقفة.', 'ولو قلت: من غير ترديد، القارئ يقرا على طول. ولو قلت: ردد، يقف عشان تقول وراه. ولو قلت: اقف خمس ثواني، دي مدة الوقفة.'),
    g('وعشان القرآن يفضل شغال والشاشة مقفولة، قولي: شغل سورة البقرة في الخلفية.', 'وعشان القرآن يفضل شغال والشاشة مقفولة، قول: شغل سورة البقرة في الخلفية.'),
    g('ولقفل وضع الصوت، قولي: اقفل وضع الصوت.', 'ولقفل وضع الصوت، قول: اقفل وضع الصوت.'),
    g('واسحبي صباعك يمين للي بعده، وشمال للي قبله.', 'واسحب صباعك يمين للي بعده، وشمال للي قبله.'),
  ].join(' '));
  const again = () => { if (R.far && far.on) quranPlayer.playFrom(far.ayah, far.reciter); else if (R.job) play(R.job, R.n, true); else if (text) talk(text); };
  const set = (p: Parameters<typeof setVoice>[0], s: string) => { setVoice(p); if ('reciter' in p) R.uri = ''; const job = R.job, on = R.far && far.on; talk(s, () => { if (on) { if ('reciter' in p || p.repeat === undefined) quranPlayer.playFrom(quranPlayer.now().ayah, getVoice().reciter); else if (p.repeat) { quranPlayer.stop(); resume(); } else quranPlayer.setPlaying(true); } else if (job && R.job === job) play(job, R.n, true); }); };
  const exec = (c: Cmd) => {
    R.sel = -1;
    const now = new Date();
    switch (c.k) {
      case 'quran':
        // من غير ترديد: قراءة متواصلة بتفضل شغالة بعد الخروج. والآيات القليلة زي آية الكرسي بتتقري هنا وتخلص.
        if (c.bg || (!getVoice().repeat && c.to - c.from >= 4 && c.name !== 'المعوذتين')) { playFar(c.from, `${c.name}.`); break; }
        if (far.on) quranPlayer.stop();
        play(quranJob(c.from, c.to, c.name)); break;
      case 'bg': { const j = R.job, i = j?.kind === 'q' ? j.from! + R.n : getVoice().stop?.i ?? 0; if (R.far && far.on) resume(); else playFar(i, `${placeSaid(i)}.`); break; }
      case 'exit': confirm(); break;
      case 'quit': talk('مع السلامة.', () => { if (far.on) quranPlayer.stop(); BackHandler.exitApp(); }); break;
      case 'dhikr': case 'dua': play(dhikrJob(c)); break;
      case 'resume': resume(); break;
      case 'stop': halt(); if (far.on) quranPlayer.stop(); R.far = false; to('idle'); setText(''); buzz('turn'); break;
      case 'again': again(); break;
      case 'next': if (R.far && far.on) { quranPlayer.step(1); quranPlayer.setPlaying(true); to('bg'); } else if (R.job) move(1); else resume(); break;
      case 'prev': if (R.far && far.on) { quranPlayer.step(-1); quranPlayer.setPlaying(true); to('bg'); } else if (R.job) move(-1); else resume(); break;
      case 'help': help(); break;
      case 'repeat': set({ repeat: c.on }, c.on ? g('حاضر. القارئ هيقف بعد كل جزء، وقولي وراه.', 'حاضر. القارئ هيقف بعد كل جزء، وقول وراه.') : 'حاضر، من غير وقوف.'); break;
      case 'gap': {
        const v = getVoice(), now = !v.repeat ? 0 : v.gap === 'auto' ? 10 : v.gap, s = c.sec === 'more' ? nextGap(now, true) : c.sec === 'less' ? nextGap(now, false) : c.sec;
        set(s === 0 ? { repeat: false } : { repeat: true, gap: s }, `حاضر، ${s === 0 ? '' : 'الوقفة '}${gapWords(s)}.`); break;
      }
      case 'reciter': set({ reciter: c.id }, `حاضر. القارئ ${reciter(c.id).name}.`); break;
      case 'slower': set({ rate: Math.max(0.55, getVoice().rate - 0.12) }, 'حاضر، هتكلم أبطأ.'); break;
      case 'faster': set({ rate: Math.min(1.3, getVoice().rate + 0.12) }, 'حاضر، هتكلم أسرع.'); break;
      case 'time': talk(`الساعة ${clockWords(now)}.`); break;
      case 'date': talk(`النهارده ${['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'][now.getDay()]}، ${hijri(now, getSettings().hijri).text}، الموافق ${now.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' })}.`); break;
      case 'times': { const d = timesFor(now); talk(`مواقيت النهارده. ${SALAH.map((k) => `${NAMES[k]} ${clockWords(d[k], false)}`).join('. ')}.`); break; }
      case 'nextPrayer': talk(when()); break;
      case 'when': talk(when(c.p as (typeof SALAH)[number])); break;
      case 'prayed': {
        const last = SALAH[(SALAH.indexOf(upcoming(now).key) + 4) % 5], k = c.p && c.p !== 'Sunrise' ? c.p : last, at = timesFor(now)[k];
        // العشاء بعد نص الليل بتتحسب على اليوم اللي قبله
        const day = at > now ? addDays(now, -1) : now;
        if (at > now && !(k === 'Isha' && now.getHours() < 6)) { talk(`${NAMES[k]} لسه ماأذنش.`); break; }
        setSalah(markSalah(getSalah(), store.dayKey(day), k, 1)); buzz('ok'); talk(`تقبل الله. سجلت صلاة ${NAMES[k]}.`); break;
      }
      case 'count': play({ kind: 'd', title: 'التسبيح', intro: '', size: 1, at: () => ({ segs: [{ say: c.text, flat: true }], label: 'التسبيح', count: { text: c.text, n: c.n } }) }); break;
      case 'qibla': compass(); break;
      case 'where': { const s = getVoice().stop; talk(R.far && far.on ? placeSaid(far.ayah) : R.job ? (R.job.kind === 'q' ? placeSaid(R.job.from! + R.n) : `${R.job.title}، رقم ${R.n + 1} من ${R.job.size}.`) : s ? `آخر مكان في القرآن: ${placeSaid(s.i)}.` : 'مفيش حاجة شغالة.'); break; }
      case 'settings': talk(g('الإعدادات بتتفتح بضغطة طويلة على الترس اللي فوق على الشمال. ولو عايزة تقفلي وضع الصوت، قولي: اقفل وضع الصوت.', 'الإعدادات بتتفتح بضغطة طويلة على الترس اللي فوق على الشمال. ولو عايز تقفل وضع الصوت، قول: اقفل وضع الصوت.')); break;
    }
  };
  /** قفل وضع الصوت بيسأل الأول، عشان ماتلاقيش نفسها في شاشة مش عارفة تستخدمها بسبب كلمة اتفهمت غلط */
  const confirm = async () => {
    const run = halt(), q = g('هقفل وضع الصوت وأرجع للشكل العادي. قولي أيوه، أو لأ.', 'هقفل وضع الصوت وأرجع للشكل العادي. قول أيوه، أو لأ.');
    to('talk'); setText(q); await say(q); if (R.run !== run) return;
    let a: boolean | null = null;
    for (let n = 0; n < 2 && a === null; n++) {
      to('listen'); buzz('tap'); await sleep(150); if (R.run !== run) return;
      const r = await hear(); if (R.run !== run) return;
      if ('words' in r) a = yesNo(r.words);
      if (a === null && n === 0) { to('talk'); await say(g('قولي أيوه، أو لأ.', 'قول أيوه، أو لأ.')); if (R.run !== run) return; }
    }
    if (!a) { await talk('تمام، وضع الصوت لسه شغال.'); return; }
    halt(); setVoice({ on: false }); onExit();
  };
  const listen = async (tries = 0) => {
    const run = halt();
    if (!canHear()) { await talk(g('الأوامر الصوتية مش متاحة على الموبايل ده. اسحبي صباعك يمين عشان أقولك الاختيارات.', 'الأوامر الصوتية مش متاحة على الموبايل ده. اسحب صباعك يمين عشان أقولك الاختيارات.')); return; }
    to('listen'); setText(''); buzz('tap');
    await sleep(120);
    if (R.run !== run) return;
    const r = await hear();
    if (R.run !== run) return;
    if ('words' in r) {
      const c = understand(r.words, b);
      if (c) { exec(c); return; }
      const heard = r.words[0];
      await talk(tries ? `سمعت: ${heard}. ${g('مش فاهماها. اضغطي ضغطة طويلة وأنا أقولك تقولي إيه.', 'مش فاهمها. اضغط ضغطة طويلة وأنا أقولك تقول إيه.')}` : `سمعت: ${heard}. ${g('قوليها بطريقة تانية.', 'قولها بطريقة تانية.')}`, tries ? undefined : () => listen(1));
      return;
    }
    if (r.fail === 'off') { to('idle'); return; }
    if (r.fail === 'mic') { if (await askMic()) listen(tries); else await talk('محتاج إذن المايك. خلي حد يفتحه من إعدادات الموبايل.'); return; }
    if (r.fail === 'busy' && tries < 1) { await talk(g('قولي تاني.', 'قول تاني.'), () => listen(1)); return; }
    if (r.fail === 'quiet') { await talk(R.job ? g('وقفنا. لو عايزة نكمّل، المسي الشاشة وقولي كمّل.', 'وقفنا. لو عايز نكمّل، المس الشاشة وقول كمّل.') : g('المسي الشاشة لما تحبي تتكلمي.', 'المس الشاشة لما تحب تتكلم.')); return; }
    await talk(g('مش قادر أسمع الأوامر من غير نت. اسحبي صباعك يمين عشان أقولك الاختيارات.', 'مش قادر أسمع الأوامر من غير نت. اسحب صباعك يمين عشان أقولك الاختيارات.'));
  };
  /** قايمة بالسحب: شغالة من غير نت ومن غير مايك */
  const menu = (): [string, Cmd][] => [
    ['كمّل القرآن', { k: 'resume' }], ['الأذكار دلوقتي', { k: 'dhikr', list: 'now' }], ['أذكار بعد الصلاة', { k: 'dhikr', list: 'p' }], ['أذكار النوم', { k: 'dua', cat: 'sleep', ch: 0, name: 'أذكار النوم' }],
    ['القرآن في الخلفية، ويفضل شغال والشاشة مقفولة', { k: 'bg' }], ['جزء عم', { k: 'quran', from: quran().j[29], to: 6235, name: 'جزء عم' }], ['آية الكرسي', { k: 'quran', from: 261, to: 261, name: 'آية الكرسي' }], ['الصلاة الجاية', { k: 'nextPrayer' }], ['سبحة', { k: 'count', text: 'سُبْحَانَ اللَّهِ', n: 33 }], ['القبلة', { k: 'qibla' }], ['الساعة كام', { k: 'time' }],
    [getVoice().repeat ? 'من غير ترديد' : 'ردد ورا القارئ', { k: 'repeat', on: !getVoice().repeat }],
  ];
  const swipe = (d: 1 | -1) => {
    buzz('turn');
    if (R.phase === 'bg') { quranPlayer.step(d); return; }
    if (R.phase === 'qibla' || R.phase === 'listen') { halt(); to('idle'); }
    if (R.job && (R.phase === 'play' || R.phase === 'gap' || R.phase === 'count')) { if (R.phase === 'count' && d > 0 && R.n + 1 >= R.job.size) { R.job = null; talk('تمام.'); } else move(d); return; }
    const l = menu(), fresh = R.sel >= 0 && Date.now() - R.selAt < 30000, n = !fresh ? (d > 0 ? 0 : l.length - 1) : (R.sel + d + l.length) % l.length, first = !fresh;
    talk(`${l[n][0]}.${first ? g(' المسي للاختيار، أو اسحبي للي بعده.', ' المس للاختيار، أو اسحب للي بعده.') : ''}`); R.sel = n; R.selAt = Date.now();
  };
  const tap = () => {
    stopSound().catch(() => {});
    if (R.phase === 'count') { tick(); return; }
    if (R.phase === 'listen') { halt(); to('idle'); return; }
    if (R.sel >= 0 && Date.now() - R.selAt < 30000) { const c = menu()[R.sel][1]; exec(c); return; }
    listen();
  };
  const long = () => { stopSound().catch(() => {}); buzz('ok'); if (R.phase === 'count') { listen(); return; } help(); };

  /* ---- اللمس ---- */
  const act = useRef({ tap, long, swipe }); act.current = { tap, long, swipe };
  const pan = useRef((() => {
    let timer: ReturnType<typeof setTimeout> | undefined, fired = false, moved = false;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => { fired = false; moved = false; clearTimeout(timer); timer = setTimeout(() => { if (!moved) { fired = true; act.current.long(); } }, 1100); },
      onPanResponderMove: (_, s) => { if (Math.abs(s.dx) > 30 || Math.abs(s.dy) > 40) moved = true; },
      onPanResponderRelease: (_, s) => { clearTimeout(timer); if (fired) return; if (Math.abs(s.dx) > 55 && Math.abs(s.dx) > Math.abs(s.dy)) act.current.swipe(s.dx > 0 ? 1 : -1); else act.current.tap(); },
      onPanResponderTerminate: () => clearTimeout(timer),
    });
  })()).current;

  /* ---- البداية والرجوع ---- */
  const greet = () => {
    const v = getVoice();
    if (!v.seen) { setVoice({ seen: true }); talk(`السلام عليكم. ${g('أنا رفيق المسلم. المسي الشاشة في أي مكان وقولي عايزة إيه. ولو محتاجة مساعدة، اضغطي ضغطة طويلة.', 'أنا رفيق المسلم. المس الشاشة في أي مكان وقول عايز إيه. ولو محتاج مساعدة، اضغط ضغطة طويلة.')}`); return; }
    talk(`السلام عليكم. ${when()} ${g('عايزة تسمعي إيه؟', 'عايز تسمع إيه؟')}`, canHear() ? () => listen(1) : undefined);
  };
  const greetRef = useRef(greet); greetRef.current = greet;
  useEffect(() => {
    R.alive = true;
    const first = setTimeout(() => { if (R.phase === 'idle' && !R.job && !quranPlayer.now().playing) greetRef.current(); }, 600);
    const a = AppState.addEventListener('change', (x) => {
      if (x === 'background') { R.awayAt = Date.now(); if (R.phase !== 'bg') { halt(); to('idle'); } }
      if (x === 'active' && R.awayAt) { const gone = Date.now() - R.awayAt; R.awayAt = 0; if (gone > 20000 && R.phase !== 'bg') greetRef.current(); }
    });
    const back = BackHandler.addEventListener('hardwareBackPress', () => { if (R.phase === 'idle' || R.phase === 'bg') return false; halt(); to('idle'); return true; });
    return () => { clearTimeout(first); a.remove(); back.remove(); R.alive = false; const keep = R.phase === 'bg' && getVoice().on; if (!keep) halt(); deactivateKeepAwake('voice').catch(() => {}); };
  }, []);
  // من إشعار تذكير: نبدأ المطلوب على طول
  useEffect(() => { if (!go) return; onGo(); if (go === 'm' || go === 'e' || go === 'p') play(dhikrJob({ k: 'dhikr', list: go })); else if (go === 'wird') resume(); }, [go]);
  const busy = phase !== 'idle' && phase !== 'bg';
  useEffect(() => { if (busy) activateKeepAwakeAsync('voice').catch(() => {}); else deactivateKeepAwake('voice').catch(() => {}); }, [busy]);

  const labels = fem ? LABEL_F : LABEL, I = phase === 'listen' ? Ear : phase === 'play' || phase === 'talk' || phase === 'bg' ? SpeakerHigh : phase === 'gap' ? UserSound : Microphone;
  const hot = phase === 'listen' || phase === 'gap' || phase === 'count';
  // الآية بنصها الكامل من المصحف، أو من غير نص خالص لو أطول من الشاشة
  const shown = phase === 'bg' ? far.ayah : ayah, verse = shown >= 0 ? quran().a[shown] : '', size = verse.length < 160 ? 28 : verse.length < 380 ? 22 : 17;
  return (
    <View style={{ flex: 1 }}>
      <View {...pan.panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={`${labels[phase]}. ${title}`}
        accessibilityActions={[{ name: 'activate' }, { name: 'longpress' }, { name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => { const n = e.nativeEvent.actionName; if (n === 'activate') tap(); else if (n === 'longpress') long(); else swipe(n === 'increment' ? 1 : -1); }}
        style={{ flex: 1, ...({ userSelect: 'none' } as object), alignItems: 'center', justifyContent: 'center', padding: 22, paddingTop: ins.top + 60, paddingBottom: ins.bottom + 28, gap: 26 }}>
        <View style={{ width: 210, height: 210, borderRadius: 105, alignItems: 'center', justifyContent: 'center', backgroundColor: hot ? t.pri : t.soft, borderWidth: 3, borderColor: t.pri }}>
          {phase === 'count' ? <Text style={{ fontFamily: F.bold, fontSize: 84, lineHeight: 110, color: t.on }}>{left}</Text> : <I size={104} color={hot ? t.on : t.pri} weight="fill" />}
        </View>
        <Text style={{ fontFamily: F.head, fontSize: 34, lineHeight: 52, color: t.pri, textAlign: 'center' }}>{labels[phase]}</Text>
        {phase === 'bg' ? <Text style={{ fontFamily: F.semi, fontSize: 20, lineHeight: 32, color: t.gold, textAlign: 'center' }}>{`${placeSaid(far.ayah)}. بيفضل شغال والشاشة مقفولة.`}</Text> : null}
        {title && phase !== 'bg' && phase !== 'idle' && phase !== 'listen' ? <Text style={{ fontFamily: F.semi, fontSize: 20, lineHeight: 32, color: t.gold, textAlign: 'center' }}>{title}</Text> : null}
        {verse ? (verse.length < 800 ? <Text style={{ fontFamily: F.quran, fontSize: size, lineHeight: size * 1.95, color: t.tx, textAlign: 'center', writingDirection: 'rtl' }}>{verse}</Text> : null)
          : <Text numberOfLines={6} style={{ fontFamily: F.semi, fontSize: 25, lineHeight: 46, color: t.tx, textAlign: 'center', writingDirection: 'rtl' }}>{phase === 'listen' ? '' : text}</Text>}
      </View>
      {/* لمسة عادية مش بتفتح الإعدادات، عشان ماتتفتحش بالغلط */}
      <Pressable accessibilityRole="button" accessibilityLabel="الإعدادات، ضغطة طويلة" accessibilityHint="لمن يساعد في الضبط" delayLongPress={1200} onPress={tap} onLongPress={() => { halt(); to('idle'); onSettings(); }} style={{ position: 'absolute', top: ins.top + 8, end: 14, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: t.soft }}>
        <GearSix size={24} color={t.mut} weight="bold" />
      </Pressable>
    </View>
  );
}
