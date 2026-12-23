import { useColorScheme } from 'react-native';

export const light = { bg: '#f4f1ea', card: '#ffffff', tx: '#1f2a24', mut: '#6b7a72', pri: '#1f7a5a', pri2: '#d9efe6', bd: '#e3ded2', warn: '#c0392b', on: '#ffffff' } as const;
export type Theme = { [K in keyof typeof light]: `#${string}` };
export const dark: Theme = { bg: '#101814', card: '#18231d', tx: '#e8efe9', mut: '#93a499', pri: '#3fb88a', pri2: '#1d3a2e', bd: '#25352c', warn: '#e57368', on: '#0c1511' };
export const useTheme = (): Theme => (useColorScheme() === 'dark' ? dark : light);
export const F = { light: 'Cairo_300Light', reg: 'Cairo_400Regular', semi: 'Cairo_600SemiBold', bold: 'Cairo_700Bold', amiri: 'Amiri_400Regular' };
