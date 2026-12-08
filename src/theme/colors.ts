export type ThemeMode = 'system' | 'light' | 'dark';

export const lightColors = {
  background: '#FAFAFA',
  groupedBackground: '#F4F4F5',
  surface: '#FFFFFF',
  surfaceMuted: '#EFEFF1',
  input: '#ECECEF',
  text: '#171717',
  secondaryText: '#525252',
  mutedText: '#737373',
  placeholder: '#737373',
  border: 'rgba(23, 23, 23, 0.14)',
  separator: 'rgba(23, 23, 23, 0.08)',
  primary: '#1D4ED8',
  primarySoft: '#EEF4FF',
  outgoingBubble: '#1D4ED8',
  incomingBubble: '#EFEFF1',
  onPrimary: '#FFFFFF',
  onPrimaryMuted: 'rgba(255, 255, 255, 0.88)',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  success: '#16A34A',
  successSoft: '#ECFDF3',
  appIcon: '#16A34A',
  shadow: '#000000',
};

export type ThemeColors = typeof lightColors;

export const darkColors: ThemeColors = {
  background: '#141415',
  groupedBackground: '#0F0F10',
  surface: '#19191B',
  surfaceMuted: '#232325',
  input: '#232325',
  text: '#EDEDED',
  secondaryText: '#A1A1A6',
  mutedText: '#85858B',
  placeholder: '#85858B',
  border: 'rgba(237, 237, 237, 0.12)',
  separator: 'rgba(237, 237, 237, 0.08)',
  primary: '#5E9EFF',
  primarySoft: '#162338',
  outgoingBubble: '#2563EB',
  incomingBubble: '#232325',
  onPrimary: '#FFFFFF',
  onPrimaryMuted: 'rgba(255, 255, 255, 0.88)',
  danger: '#E5484D',
  dangerSoft: '#2A1517',
  success: '#4CC38A',
  successSoft: '#13261C',
  appIcon: '#4CC38A',
  shadow: '#000000',
};

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function resolveColorScheme(
  mode: ThemeMode,
  systemScheme: string | null | undefined
): 'light' | 'dark' {
  return mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;
}
