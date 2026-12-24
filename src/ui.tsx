import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextProps, type TextStyle, type ViewProps, type ViewStyle } from 'react-native';
import { F, useTheme } from './theme';

export function T({ style, mut, ...p }: TextProps & { mut?: boolean }) {
  const t = useTheme();
  return <Text {...p} style={[{ color: mut ? t.mut : t.tx, fontFamily: F.reg, fontSize: mut ? 13 : 15 }, mut && { textAlign: 'center' }, style]} />;
}
export function Card({ style, ...p }: ViewProps) {
  const t = useTheme();
  return <View {...p} style={[{ backgroundColor: t.card, borderColor: t.bd, borderWidth: 1, borderRadius: 16, padding: 14, marginBottom: 10 }, style]} />;
}
export function Btn({ title, onPress, pri, on, style, textStyle, disabled, solo }: { title: string; solo?: boolean; onPress: () => void; pri?: boolean; on?: boolean; style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle>; disabled?: boolean }) {
  const t = useTheme(), fill = pri || on;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on, disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.btn, !solo && { flex: 1 }, { backgroundColor: fill ? t.pri : t.card, borderColor: fill ? t.pri : t.bd, opacity: pressed ? 0.7 : 1 }, style]}>
      <Text numberOfLines={2} style={[{ fontFamily: F.semi, fontSize: 14, color: fill ? t.on : t.tx, textAlign: 'center' }, textStyle]}>{title}</Text>
    </Pressable>
  );
}
export const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  btn: { minHeight: 46, borderWidth: 1, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 8, justifyContent: 'center' },
  big: { fontFamily: F.bold, fontSize: 40, lineHeight: 64, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
