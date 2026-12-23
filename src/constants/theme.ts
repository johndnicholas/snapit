import '@/global.css';

import { Platform } from 'react-native';

/**
 * SnapIt palette: warm neutrals with ox-red (primary) and burnt-orange (accent) highlights.
 * Text/background pairs meet WCAG AA contrast (4.5:1) in both modes.
 */
export const Colors = {
  light: {
    text: '#1F1412',
    background: '#FBF7F4',
    backgroundElement: '#F3EBE5',
    backgroundSelected: '#E8DCD3',
    textSecondary: '#6B5A53',
    /** Logo orange: primary buttons and selected states. */
    primary: '#FF6500',
    /** Dark text on logo-orange buttons. */
    onPrimary: '#1F1412',
    /** White icon and spinner color on logo-orange buttons. */
    onPrimaryIcon: '#FFFFFF',
    /** Logo orange for links and interactive icons. */
    accent: '#FF6500',
    /** Logo orange for icons, stars and decorative highlights. */
    highlight: '#FF6500',
    /** Soft burnt-orange tint for badges and chips. */
    accentSoft: '#F8E4D5',
    danger: '#B3261E',
  },
  dark: {
    text: '#F6EEE9',
    background: '#141011',
    backgroundElement: '#221A19',
    backgroundSelected: '#3A2D2A',
    textSecondary: '#B8A79F',
    primary: '#FF6500',
    onPrimary: '#1F1412',
    onPrimaryIcon: '#FFFFFF',
    accent: '#FF6500',
    accentSoft: '#3A2418',
    danger: '#F2726B',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/**
 * Geist, loaded in the root layout from @expo-google-fonts/geist.
 * Each weight is its own font family on iOS/Android, so use these instead of fontWeight.
 */
export const FontFamily = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semiBold: 'Geist_600SemiBold',
  bold: 'Geist_700Bold',
} as const;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
