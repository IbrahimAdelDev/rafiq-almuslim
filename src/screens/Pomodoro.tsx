import React, { useEffect, useRef, useState } from 'react';
import { Text, TextInput, Vibration, View } from 'react-native';
import { cancelTimer, scheduleTimer } from '../alarms';
import * as store from '../store';
import { F, useTheme } from '../theme';
import { Btn, Card, num, Seg, T } from '../ui';

type Kind = 'f' | 's' | 'l';
type Cfg = Record<Kind, number>;
const LABEL: Record<Kind, string> = { f: 'تركيز', s: 'استراحة قصيرة', l: 'استراحة طويلة' };
const SHORT: Record<Kind, string> = { f: 'تركيز', s: 'قصيرة', l: 'طويلة' };
const KINDS: Kind[] = ['f', 's', 'l'];

export default function Pomodoro({ day, banner }: { day: string; banner: (m: string) => void }) {
  const t = useTheme();
  const [cfg, setCfg] = useState<Cfg>(() => ({ f: 25, s: 5, l: 15, ...store.get<Partial<Cfg>>('pm_cfg', {}) }));
  const [draft, setDraft] = useState<Record<Kind, string>>({ f: String(cfg.f), s: String(cfg.s), l: String(cfg.l) });
  const [kind, setKind] = useState<Kind>('f');
  const [left, setLeft] = useState(cfg.f * 60);
  const [endAt, setEndAt] = useState<number | null>(null);
  const sessions = store.get<number>(`pm_${day}`, 0);
  const finish = useRef(() => {});

  const pick = (k: Kind, c = cfg) => { setEndAt(null); cancelTimer(); setKind(k); setLeft(c[k] * 60); };
  finish.current = () => {
    const focus = kind === 'f', n = sessions + (focus ? 1 : 0);
    if (focus) store.set(`pm_${day}`, n);
    Vibration.vibrate([0, 400, 150, 400]);
    banner(focus ? 'انتهى وقت التركيز، خُد استراحة' : 'انتهت الاستراحة، يلا نكمل');
    const k: Kind = focus ? (n % 4 === 0 ? 'l' : 's') : 'f';
    setEndAt(null); setKind(k); setLeft(cfg[k] * 60);
  };
  useEffect(() => {
    if (!endAt) return;
    const id = setInterval(() => {
      const x = Math.max(0, Math.round((endAt - Date.now()) / 1000));
      setLeft(x);
      if (x <= 0) { clearInterval(id); finish.current(); }
    }, 250);
    return () => clearInterval(id);
  }, [endAt]);

  const toggle = () => {
    if (endAt) { setEndAt(null); cancelTimer(); return; }
    const e = Date.now() + left * 1000;
    setEndAt(e);
    scheduleTimer(e, kind === 'f' ? 'انتهى وقت التركيز، خُد استراحة' : 'انتهت الاستراحة، يلا نكمل');
  };
  const commit = (k: Kind) => {
    let v = Math.round(Number(draft[k]));
    if (!(v >= 1)) v = cfg[k];
    v = Math.min(v, 180);
    const n = { ...cfg, [k]: v };
    setDraft({ ...draft, [k]: String(v) }); setCfg(n); store.set('pm_cfg', n);
    if (!endAt && kind === k && v !== cfg[k]) setLeft(v * 60);
  };

  return (
    <>
      <Seg value={kind} onChange={(k) => pick(k)} items={KINDS.map((k) => [k, LABEL[k]] as const)} />
      <Card style={{ alignItems: 'center', paddingVertical: 26 }}>
        <Text style={[{ fontFamily: F.bold, fontSize: 68, lineHeight: 92, color: t.tx }, num]}>{`${store.pad(Math.floor(left / 60))}:${store.pad(left % 60)}`}</Text>
        <T mut>{`جلسات التركيز اليوم: ${sessions}`}</T>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 18 }}>
          <Btn pri title={endAt ? 'إيقاف مؤقت' : 'ابدأ'} onPress={toggle} />
          <Btn title="إعادة" onPress={() => pick(kind)} />
        </View>
      </Card>
      <Card>
        <T style={{ fontFamily: F.semi, marginBottom: 10 }}>المدد بالدقائق</T>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {KINDS.map((k) => (
            <View key={k} style={{ flex: 1, gap: 4 }}>
              <T mut style={{ textAlign: 'center' }}>{SHORT[k]}</T>
              <TextInput accessibilityLabel={`مدة ${LABEL[k]} بالدقائق`} keyboardType="number-pad" maxLength={3} value={draft[k]} onChangeText={(x) => setDraft({ ...draft, [k]: x })} onBlur={() => commit(k)} onSubmitEditing={() => commit(k)}
                style={{ backgroundColor: t.soft, color: t.tx, borderRadius: 14, minHeight: 48, textAlign: 'center', fontFamily: F.semi, fontSize: 17 }} />
            </View>
          ))}
        </View>
      </Card>
    </>
  );
}
