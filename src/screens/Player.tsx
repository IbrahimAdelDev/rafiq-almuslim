import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { RECITERS, reciter } from '../hifz';
import { CaretDoubleLeft, CaretDoubleRight, CaretLeft, CaretRight, Check, Pause, Play, Stop, X } from '../icons';
import { jump, setPlaying, setReciter, setRepeat, step, stop, usePlay } from '../player';
import { ayahNo, quran, surahName, surahOf } from '../quran';
import { F, useTheme } from '../theme';
import { Bar, Btn, Glass, H, IconBtn, Sheet, T, Toggle } from '../ui';

/** شريط صغير فوق التبويبات طول ما فيه قرآن شغال */
export const MINI = 70;
export function MiniPlayer({ bottom }: { bottom: number }) {
  const t = useTheme(), p = usePlay(), [open, setOpen] = useState(false);
  if (!p.on) return null;
  const s = surahOf(p.ayah);
  return (
    <>
      <Glass radius={24} style={{ position: 'absolute', left: 14, right: 14, bottom, maxWidth: 592, alignSelf: 'center', height: MINI - 8, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, backgroundColor: t.solid }}>
        <IconBtn icon={p.playing ? Pause : Play} weight="fill" color={t.pri} label={p.playing ? 'إيقاف مؤقت' : 'كمّل التشغيل'} onPress={() => setPlaying(!p.playing)} />
        <Pressable accessibilityRole="button" accessibilityLabel={`مشغّل القرآن، سورة ${surahName(s)}، آية ${ayahNo(p.ayah)}`} onPress={() => setOpen(true)} style={{ flex: 1, paddingHorizontal: 6 }}>
          <Text numberOfLines={1} style={{ fontFamily: F.head, fontSize: 17, lineHeight: 28, color: t.tx }}>{`سورة ${surahName(s)}`}</Text>
          <T mut numberOfLines={1} style={p.error ? { color: t.warn } : undefined}>{p.error ? 'النت مش شغال، اضغط تشغيل لما يرجع' : p.loading ? 'بيحمّل...' : `آية ${ayahNo(p.ayah)}، ${reciter(p.reciter).name}`}</T>
        </Pressable>
        <IconBtn icon={X} color={t.mut} label="قفل المشغّل" onPress={stop} />
      </Glass>
      {open ? <PlayerSheet onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function PlayerSheet({ onClose }: { onClose: () => void }) {
  const t = useTheme(), p = usePlay(), Q = quran(), s = surahOf(p.ayah), x = Q.s[s], text = Q.a[p.ayah];
  return (
    <Sheet title="مشغّل القرآن" onClose={onClose}>
      <Text style={{ fontFamily: F.head, fontSize: 28, lineHeight: 46, color: t.pri, textAlign: 'center' }}>{`سورة ${x[0]}`}</Text>
      <T mut style={{ textAlign: 'center' }}>{`آية ${ayahNo(p.ayah)} من ${x[3]}، ${reciter(p.reciter).name}`}</T>
      {text.length < 700 ? <Text style={{ fontFamily: F.quran, fontSize: text.length < 200 ? 24 : 19, lineHeight: text.length < 200 ? 50 : 40, color: t.tx, textAlign: 'center', writingDirection: 'rtl', marginVertical: 12 }}>{text}</Text> : null}
      <View style={{ marginVertical: 12 }}><Bar value={ayahNo(p.ayah) / x[3]} /></View>
      {p.error ? <T style={{ color: t.warn, textAlign: 'center', marginBottom: 8 }}>الآية دي لسه مانزلتش والنت مش شغال. اضغط تشغيل لما يرجع.</T> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <IconBtn icon={CaretDoubleRight} label="السورة السابقة" onPress={() => jump(-1)} />
        <IconBtn icon={CaretRight} label="الآية السابقة" onPress={() => step(-1)} />
        <Pressable accessibilityRole="button" accessibilityLabel={p.playing ? 'إيقاف مؤقت' : 'تشغيل'} onPress={() => setPlaying(!p.playing)} style={({ pressed }) => ({ width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: t.pri, opacity: pressed ? 0.7 : 1 })}>
          {p.playing ? <Pause size={34} color={t.on} weight="fill" /> : <Play size={34} color={t.on} weight="fill" />}
        </Pressable>
        <IconBtn icon={CaretLeft} label="الآية التالية" onPress={() => step(1)} />
        <IconBtn icon={CaretDoubleLeft} label="السورة التالية" onPress={() => jump(1)} />
      </View>
      <View style={{ marginTop: 18 }}><Toggle label="تكرار السورة" sub="من غيره بيكمل على السورة اللي بعدها" on={p.repeat} onPress={() => setRepeat(!p.repeat)} last /></View>
      <H style={{ marginTop: 14, marginBottom: 4 }}>القارئ</H>
      {RECITERS.map((r, n) => (
        <Pressable key={r.id} accessibilityRole="radio" accessibilityState={{ checked: p.reciter === r.id }} onPress={() => { if (r.id !== p.reciter) setReciter(r.id); }} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 50, borderBottomWidth: n < RECITERS.length - 1 ? 1 : 0, borderColor: t.hair }}>
          <T style={{ flex: 1, fontFamily: F.semi }}>{r.name}</T>{p.reciter === r.id ? <Check size={20} color={t.pri} weight="bold" /> : null}
        </Pressable>
      ))}
      <T mut style={{ marginTop: 12, lineHeight: 24 }}>بيفضل شغال لما تخرج من التطبيق أو تقفل الشاشة، والتحكم فيه من شاشة القفل والإشعارات. وبيقف لوحده وقت الأذان والمكالمات ويكمل بعدها.</T>
      <View style={{ marginTop: 12 }}><Btn solo icon={Stop} title="إيقاف وقفل المشغّل" onPress={() => { stop(); onClose(); }} /></View>
    </Sheet>
  );
}
