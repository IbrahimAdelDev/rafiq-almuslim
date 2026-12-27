import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import React, { memo } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, G, LinearGradient as SvgGradient, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';
import { X } from './icons';
import { F, useTheme } from './theme';

/** زجاج آبل الحقيقي على iOS 26 فما فوق */
export const LIQUID = Platform.OS === 'ios' && isLiquidGlassAvailable();
type Icon = React.ComponentType<{ size?: number; color?: string; weight?: 'regular' | 'fill' | 'bold' | 'light' | 'duotone' | 'thin' }>;

export function T({ style, mut, ...p }: TextProps & { mut?: boolean }) {
  const t = useTheme();
  return <Text {...p} style={[{ color: mut ? t.mut : t.tx, fontFamily: F.reg, fontSize: mut ? 13 : 15, lineHeight: mut ? 21 : 25 }, style]} />;
}
export function H({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return <Text accessibilityRole="header" style={[{ fontFamily: F.head, fontSize: 18, lineHeight: 30, color: t.tx }, style]}>{children}</Text>;
}

/** خلفية التطبيق: نجمة ثمانية (خاتم) متكررة فوق تدرّج هادئ */
export const Backdrop = memo(function Backdrop() {
  const t = useTheme(), { width: w, height: h } = useWindowDimensions();
  const star = 'M36 10 L43.6 28.4 L62 36 L43.6 43.6 L36 62 L28.4 43.6 L10 36 L28.4 28.4 Z M17.6 17.6 H54.4 V54.4 H17.6 Z M36 0 V10 M36 62 V72 M0 36 H10 M62 36 H72';
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: t.bg }]}>
      <Svg width={w} height={h}>
        <Defs>
          <SvgGradient id="g" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={t.bg2} /><Stop offset="0.55" stopColor={t.bg} /></SvgGradient>
          <RadialGradient id="r" cx="82%" cy="6%" r="70%"><Stop offset="0" stopColor={t.glow} stopOpacity={t.dark ? 0.9 : 0.75} /><Stop offset="1" stopColor={t.glow} stopOpacity={0} /></RadialGradient>
          <Pattern id="p" width={72} height={72} patternUnits="userSpaceOnUse"><Path d={star} fill="none" stroke={t.line} strokeOpacity={t.dark ? 0.055 : 0.075} strokeWidth={1} /></Pattern>
        </Defs>
        <Rect width={w} height={h} fill="url(#g)" /><Rect width={w} height={h} fill="url(#r)" /><Rect width={w} height={h} fill="url(#p)" />
      </Svg>
    </View>
  );
});

export function Glass({ children, style, radius = 22, liquid = false, tint }: { children?: React.ReactNode; style?: StyleProp<ViewStyle>; radius?: number; liquid?: boolean; tint?: string }) {
  const t = useTheme();
  if (liquid && LIQUID) return <GlassView glassEffectStyle="regular" colorScheme={t.dark ? 'dark' : 'light'} tintColor={tint} style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>{children}</GlassView>;
  return (
    <View style={[{ borderRadius: radius, borderWidth: 1, borderColor: t.edge, backgroundColor: tint ?? t.glass, overflow: 'hidden' }, style]}>
      <LinearGradient pointerEvents="none" colors={[t.glassHi, 'rgba(255,255,255,0)']} start={{ x: 0.2, y: 0 }} end={{ x: 0.5, y: 0.7 }} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}
export const Card = ({ children, style }: { children?: React.ReactNode; style?: StyleProp<ViewStyle> }) => <Glass style={[{ padding: 16, marginBottom: 12 }, style]}>{children}</Glass>;

export function Btn({ title, icon: I, onPress, pri, on, danger, solo, small, disabled, style }: { title: string; icon?: Icon; onPress: () => void; pri?: boolean; on?: boolean; danger?: boolean; solo?: boolean; small?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTheme(), fill = pri || on, c = fill ? t.on : danger ? t.warn : t.pri;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on, disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [!solo && { flex: 1 }, { minHeight: small ? 40 : 48, borderRadius: 99, paddingHorizontal: small ? 14 : 16, paddingVertical: 6, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: fill ? t.pri : t.soft, opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }, style]}>
      {I ? <I size={small ? 17 : 20} color={c} weight="bold" /> : null}
      <Text style={{ fontFamily: F.semi, fontSize: small ? 13 : 14.5, lineHeight: 22, color: c, textAlign: 'center', flexShrink: 1 }}>{title}</Text>
    </Pressable>
  );
}
export function IconBtn({ icon: I, label, onPress, color, weight = 'bold', glass, on }: { icon: Icon; label: string; onPress: () => void; color?: string; weight?: 'bold' | 'fill' | 'regular'; glass?: boolean; on?: boolean }) {
  const t = useTheme(), body = <I size={21} color={color ?? (on ? t.pri : t.tx)} weight={weight} />, box: ViewStyle = { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={onPress} hitSlop={4} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      {glass ? <Glass liquid radius={22} style={box}>{body}</Glass> : <View style={box}>{body}</View>}
    </Pressable>
  );
}
export function Seg<K extends string>({ items, value, onChange }: { items: readonly (readonly [K, string, Icon?])[]; value: K; onChange: (k: K) => void }) {
  const t = useTheme();
  return (
    <Glass radius={99} style={{ flexDirection: 'row', padding: 4, marginBottom: 12 }}>
      {items.map(([k, label, I]) => {
        const on = k === value;
        return (
          <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(k)} style={{ flex: 1, minHeight: 40, borderRadius: 99, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? t.pri : 'transparent' }}>
            {I ? <I size={17} color={on ? t.on : t.mut} weight="fill" /> : null}
            <Text numberOfLines={1} style={{ fontFamily: F.semi, fontSize: 13.5, color: on ? t.on : t.mut }}>{label}</Text>
          </Pressable>
        );
      })}
    </Glass>
  );
}
export function Bar({ value, color }: { value: number; color?: string }) {
  const t = useTheme();
  return <View style={{ height: 7, backgroundColor: t.soft, borderRadius: 9, overflow: 'hidden' }}><View style={{ height: 7, borderRadius: 9, width: `${Math.max(0, Math.min(1, value || 0)) * 100}%`, backgroundColor: color ?? t.pri }} /></View>;
}
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const t = useTheme(), ins = useSafeAreaInsets(), { height } = useWindowDimensions();
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="إغلاق" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.45)' }]} />
        <View style={{ maxHeight: height * 0.88, flexShrink: 1, backgroundColor: t.solid, borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1, borderBottomWidth: 0, borderColor: t.edge, overflow: 'hidden', width: '100%', maxWidth: 620, alignSelf: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 10 }}>
            <H style={{ fontSize: 20 }}>{title}</H>
            <IconBtn icon={X} label="إغلاق" onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingBottom: ins.bottom + 24 }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
/** إطار اسم السورة */
export function Ornament({ width, height, color }: { width: number; height: number; color: string }) {
  const m = height / 2, w = width, k = 14;
  const d = `M${k + 12} 2 H${w - k - 12} Q${w - k} 2 ${w - k} ${m * 0.55} Q${w - k} ${m} ${w - 2} ${m} Q${w - k} ${m} ${w - k} ${height - m * 0.55} Q${w - k} ${height - 2} ${w - k - 12} ${height - 2} H${k + 12} Q${k} ${height - 2} ${k} ${height - m * 0.55} Q${k} ${m} 2 ${m} Q${k} ${m} ${k} ${m * 0.55} Q${k} 2 ${k + 12} 2 Z`;
  const star = (x: number) => <G key={x} x={x} y={m}><Path d="M0 -9 L2.7 -2.7 L9 0 L2.7 2.7 L0 9 L-2.7 2.7 L-9 0 L-2.7 -2.7 Z" fill={color} fillOpacity={0.8} /></G>;
  return <Svg width={width} height={height} style={StyleSheet.absoluteFill}><Path d={d} fill={color} fillOpacity={0.07} stroke={color} strokeOpacity={0.7} strokeWidth={1.3} />{[38, w - 38].map(star)}</Svg>;
}
export const row: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 8 };
export const num: TextStyle = { fontVariant: ['tabular-nums'], writingDirection: 'ltr' };
/** سطر بمفتاح تشغيل وإيقاف */
export function Toggle({ label, sub, on, onPress, last }: { label: string; sub?: string; on: boolean; onPress: () => void; last?: boolean }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingVertical: 6, borderBottomWidth: last ? 0 : 1, borderColor: t.hair }}>
      <View style={{ flex: 1 }}><T style={{ fontFamily: F.semi }}>{label}</T>{sub ? <T mut>{sub}</T> : null}</View>
      <View style={{ width: 46, height: 28, borderRadius: 14, padding: 3, backgroundColor: on ? t.pri : t.soft, alignItems: on ? 'flex-end' : 'flex-start' }}><View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: on ? t.on : t.mut }} /></View>
    </Pressable>
  );
}
