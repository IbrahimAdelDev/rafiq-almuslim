import React, { createContext, useContext, useMemo, useState } from 'react';
import { Appearance } from 'react-native';
import * as store from './store';

export interface Theme {
  dark: boolean; bg: string; bg2: string; glow: string; line: string;
  glass: string; glassHi: string; edge: string; solid: string;
  tx: string; mut: string; pri: string; soft: string; on: string; gold: string; warn: string; amber: string; hair: string;
}
export const light: Theme = {
  dark: false, bg: '#F2F6F1', bg2: '#D3E6D9', glow: '#9CCFB1', line: '#0B6B45',
  glass: 'rgba(255,255,255,0.58)', glassHi: 'rgba(255,255,255,0.85)', edge: 'rgba(255,255,255,0.95)', solid: '#F7FAF6',
  tx: '#12231A', mut: '#51685B', pri: '#0B6B45', soft: 'rgba(11,107,69,0.11)', on: '#FFFFFF', gold: '#8A6A1F', warn: '#B0342A', amber: '#95590A', hair: 'rgba(18,35,26,0.09)',
};
/** أسود حقيقي: الخلفية #000 والأخضر للتمييز فقط */
export const dark: Theme = {
  dark: true, bg: '#000000', bg2: '#000000', glow: '#1C1C1E', line: '#FFFFFF',
  glass: 'rgba(255,255,255,0.065)', glassHi: 'rgba(255,255,255,0.12)', edge: 'rgba(255,255,255,0.13)', solid: '#111112',
  tx: '#F4F4F2', mut: '#A1A1A3', pri: '#3FCF8A', soft: 'rgba(63,207,138,0.15)', on: '#00150B', gold: '#D9B65A', warn: '#FF7A6E', amber: '#F2B04A', hair: 'rgba(255,255,255,0.09)',
};
export const F = { reg: 'IBMPlexSansArabic_400Regular', semi: 'IBMPlexSansArabic_600SemiBold', bold: 'IBMPlexSansArabic_700Bold', head: 'ReemKufi_600SemiBold', amiri: 'Amiri_400Regular', quran: 'UthmanicHafs' };

const Ctx = createContext<{ t: Theme; toggle: () => void }>({ t: light, toggle: () => {} });
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<'light' | 'dark'>(() => store.get('theme', Appearance.getColorScheme() === 'dark' ? 'dark' : 'light'));
  const v = useMemo(() => ({
    t: mode === 'dark' ? dark : light,
    toggle: () => { const n = mode === 'dark' ? 'light' : 'dark'; setMode(n); store.set('theme', n); },
  }), [mode]);
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>;
}
export const useTheme = () => useContext(Ctx).t;
export const useToggleTheme = () => useContext(Ctx).toggle;
