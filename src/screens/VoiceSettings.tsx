import React, { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, Pressable, View } from 'react-native';
import { askMic, canHear } from '../ear';
import { RECITERS } from '../hifz';
import { Check, DownloadSimple } from '../icons';
import { quran, surahName } from '../quran';
import { ayahFile, download, missingKb, sizeText, touch } from '../recite';
import { findVoice, hush, openTts, say } from '../say';
import { F, useTheme } from '../theme';
import { Bar, Btn, H, num, Seg, Sheet, T, Toggle } from '../ui';
import { GAPS, gapWords } from '../voice';
import { getVoice, setVoice, type VoiceCfg } from '../voicecfg';
import { DAILY } from '../voicejobs';

const surah = (s: number): [number, number] => { const x = quran().s[s - 1]; return [x[2], x[2] + x[3] - 1]; };
/** حاجات تتجهز وهي متوصلة بالنت، وتفضل على الموبايل */
const PACKS = (): { name: string; parts: [number, number][] }[] => [
  { name: 'آيات الأذكار اليومية', parts: DAILY }, { name: 'جزء عم', parts: [surah(1), [quran().j[29], 6235]] }, { name: 'جزء تبارك', parts: [[0, 0], [quran().j[28], quran().j[29] - 1]] },
  ...[36, 18, 56, 55, 2].map((s) => ({ name: `سورة ${surahName(s - 1)}`, parts: [[0, 0], surah(s)] as [number, number][] })),
];

export default function VoiceSettings({ onClose, onAll }: { onClose: () => void; onAll: () => void }) {
  const t = useTheme(), [v, setV] = useState(getVoice), [arabic, setArabic] = useState<boolean | null>(null), [mic, setMic] = useState(true), [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<{ n: number; at: number } | null>(null), gone = useRef(false), packs = PACKS(), hears = canHear();
  const put = (p: Partial<VoiceCfg>) => setV(setVoice(p));
  const g = (f: string, m: string) => (v.fem ? f : m);
  useEffect(() => {
    gone.current = false; findVoice(true).then(setArabic);
    // راجع من إعدادات الموبايل: نشوف الصوت العربي اتسطّب ولا لأ
    const a = AppState.addEventListener('change', (x) => { if (x === 'active') findVoice(true).then(setArabic); });
    return () => { gone.current = true; hush(); a.remove(); };
  }, []);
  const toggle = async () => {
    if (v.on) { put({ on: false }); return; }
    if (hears) setMic(await askMic());
    put({ on: true });
  };
  const get = async (n: number) => {
    if (busy) return;
    setMsg('');
    const parts = packs[n].parts, all = parts.reduce((s, [a, b]) => s + b - a + 1, 0);
    let before = 0, ok = true;
    setBusy({ n, at: 0 });
    for (const [a, b] of parts) {
      const need = missingKb(v.reciter, a, b);
      if (need) ok = await download(v.reciter, a, b, (d, l) => { if (!gone.current) setBusy({ n, at: (before + ((b - a + 1) * d) / l) / all }); }, () => gone.current);
      if (!ok) break;
      touch(v.reciter, a, b); before += b - a + 1;
      const keys = new Set(getVoice().keep);
      for (let i = a; i <= b; i++) keys.add(`${v.reciter}/${ayahFile(i).slice(0, 3)}`);
      setVoice({ keep: [...keys] });
    }
    if (gone.current) return;
    setBusy(null); if (!ok) setMsg('التنزيل ماكملش. اتأكد من النت واضغط تاني، واللي نزل محفوظ.');
  };
  const h = { marginTop: 22, marginBottom: 8 };
  return (
    <Sheet title="وضع الصوت" onClose={onClose}>
      <T style={{ lineHeight: 28, marginBottom: 6 }}>التطبيق بيبقى شاشة واحدة كلها زر. لمسة في أي مكان وبعدها الكلام: «شغل سورة يس»، «أذكار الصباح»، «الصلاة الجاية إمتى». القرآن بصوت القارئ، وباقي الكلام بصوت الموبايل.</T>
      <View style={{ borderRadius: 20, backgroundColor: t.soft, padding: 14, marginVertical: 8, gap: 8 }}>
        <T style={{ fontFamily: F.semi, color: t.pri }}>إزاي تشغّله</T>
        <T style={{ lineHeight: 26 }}>{`من المفتاح اللي تحت.${Platform.OS === 'android' ? ' أو اضغط ضغطة طويلة على أيقونة التطبيق واختار «وضع الصوت».' : ''}`}</T>
        <T style={{ fontFamily: F.semi, color: t.pri }}>إزاي تقفله</T>
        <T style={{ lineHeight: 26 }}>{`${hears ? 'المس الشاشة وقول «اقفل وضع الصوت»، وبعدها «أيوه». أو ا' : 'ا'}ضغط ضغطة طويلة على الترس اللي فوق، واقفل نفس المفتاح.`}</T>
        <T style={{ fontFamily: F.semi, color: t.pri }}>القرآن والشاشة مقفولة</T>
        <T style={{ lineHeight: 26 }}>{hears ? 'قول «شغل سورة البقرة في الخلفية». أو اختار الوقفة 0 من تحت، وأي سورة تتشغل هتفضل شغالة بعد الخروج.' : 'اختار الوقفة 0 من تحت، وأي سورة تتشغل هتفضل شغالة بعد الخروج.'}</T>
      </View>
      <Toggle label="تشغيل وضع الصوت" sub="التطبيق هيفتح عليه كل مرة لحد ما يتقفل" on={v.on} onPress={toggle} last />
      {v.on ? <T mut style={{ lineHeight: 25 }}>اقفل الشاشة دي عشان يبدأ. وللرجوع هنا: ضغطة طويلة على الترس اللي فوق.</T> : null}
      {!hears ? <T style={{ color: t.warn, marginTop: 10, lineHeight: 26 }}>{Platform.OS === 'android' ? 'خدمة التعرف على الكلام مش موجودة أو مقفولة. ثبّت تطبيق Google أو فعّله. لحد ساعتها الاختيار بالسحب يمين وشمال شغال.' : 'الأوامر بالكلام على أندرويد بس حاليًا. على iPhone الاختيار بالسحب يمين وشمال واللمس.'}</T> : null}
      {!mic ? <View style={{ marginTop: 10, gap: 8 }}><T style={{ color: t.warn }}>إذن المايك مقفول، فالأوامر مش هتتسمع.</T><Btn solo title="افتح إعدادات التطبيق" onPress={() => Linking.openSettings()} /></View> : null}
      {arabic === false ? <View style={{ marginTop: 10, gap: 8 }}><T style={{ color: t.warn, lineHeight: 26 }}>مفيش صوت عربي متسطّب على الموبايل، والأذكار والردود محتاجاه. افتح إعدادات الكلام، اختار محرك Google، ونزّل اللغة العربية.</T>{Platform.OS === 'android' ? <Btn solo title="افتح إعدادات الكلام" onPress={openTts} /> : null}</View> : null}

      <H style={h}>الكلام</H>
      <Seg value={v.fem ? 'f' : 'm'} onChange={(k) => put({ fem: k === 'f' })} items={[['f', 'يكلمها'], ['m', 'يكلمه']]} />
      <Seg value={v.rate < 0.8 ? 's' : v.rate > 0.95 ? 'q' : 'n'} onChange={(k) => put({ rate: k === 's' ? 0.7 : k === 'q' ? 1.05 : 0.85 })} items={[['s', 'بطيء'], ['n', 'متوسط'], ['q', 'أسرع']]} />
      <Btn solo title="اسمع صوت الموبايل" onPress={() => { say(`السلام عليكم. ${g('المسي الشاشة وقولي عايزة إيه.', 'المس الشاشة وقول عايز إيه.')} سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ.`); }} />

      <H style={h}>القرآن</H>
      <T style={{ fontFamily: F.semi }}>الوقفة بعد كل آية، بالثواني</T>
      <T mut style={{ lineHeight: 24 }}>وقت السكوت عشان الترديد، وبيمشي على الأذكار كمان. 0 يعني قراءة متواصلة.</T>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 }}>
        {GAPS.map((x) => {
          const on = (v.repeat ? v.gap : 0) === x;
          return (
            <Pressable key={x} accessibilityRole="radio" accessibilityLabel={gapWords(x)} accessibilityState={{ checked: on }} onPress={() => put(x === 0 ? { repeat: false } : { repeat: true, gap: x })} style={{ minWidth: 48, height: 46, paddingHorizontal: 14, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.pri : t.soft }}>
              <T style={[{ fontFamily: F.semi, color: on ? t.on : t.pri }, x === 'auto' ? null : num]}>{x === 'auto' ? 'قد طول الآية' : String(x)}</T>
            </Pressable>
          );
        })}
      </View>
      {v.repeat ? <Toggle label="تقسيم الآية الطويلة" sub="يقف كمان جوه الآية، عند وقفات القارئ" on={v.split} onPress={() => put({ split: !v.split })} /> : null}
      {RECITERS.map((r, n) => (
        <Pressable key={r.id} disabled={!!busy} accessibilityRole="radio" accessibilityState={{ checked: v.reciter === r.id }} onPress={() => put({ reciter: r.id })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderBottomWidth: n < 2 ? 1 : 0, borderColor: t.hair }}>
          <View style={{ flex: 1 }}><T style={{ fontFamily: F.semi }}>{r.name}</T><T mut>{r.note}</T></View>
          {v.reciter === r.id ? <Check size={20} color={t.pri} weight="bold" /> : null}
        </Pressable>
      ))}

      <H style={h}>جهّز من غير نت</H>
      <T mut style={{ lineHeight: 25, marginBottom: 6 }}>أي سورة تانية بتنزل لوحدها وقت تشغيلها. اللي تجهزه هنا بيفضل ومش بيتمسح تلقائيًا.</T>
      {packs.map((p, n) => {
        const kb = p.parts.reduce((s, [a, b]) => s + missingKb(v.reciter, a, b), 0), on = busy?.n === n;
        return (
          <Pressable key={p.name} accessibilityRole="button" accessibilityLabel={`${p.name}، ${kb ? `تنزيل ${sizeText(kb)}` : 'جاهز'}`} disabled={!kb || !!busy} onPress={() => get(n)} style={{ minHeight: 52, justifyContent: 'center', borderBottomWidth: n < packs.length - 1 ? 1 : 0, borderColor: t.hair, opacity: busy && !on ? 0.5 : 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <T style={{ flex: 1, fontFamily: F.semi }}>{p.name}</T>
              <T mut>{on ? `${Math.round(busy.at * 100)}%` : kb ? sizeText(kb) : 'جاهز'}</T>
              {kb ? <DownloadSimple size={20} color={t.pri} weight="bold" /> : <Check size={20} color={t.pri} weight="bold" />}
            </View>
            {on ? <View style={{ paddingVertical: 6 }}><Bar value={busy.at} /></View> : null}
          </Pressable>
        );
      })}
      {msg ? <T style={{ color: t.warn, marginTop: 8 }}>{msg}</T> : null}
      {v.on ? <Btn solo title="كل الإعدادات" onPress={onAll} style={{ marginTop: 22 }} /> : null}
    </Sheet>
  );
}
