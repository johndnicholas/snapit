import { Image } from 'expo-image';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FontFamily, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  title?: string;
  onPress?: () => void;
};

export function SnapitBrand({ title = 'SnapIt', onPress }: Props) {
  const theme = useTheme();
  const content = (
    <ThemedView style={styles.row}>
      <Image source={require('@/assets/images/snapit-bookmark.svg')} contentFit="contain" style={styles.mark} />
      <ThemedText style={[styles.wordmark, { color: theme.text }]}>{title}</ThemedText>
    </ThemedView>
  );

  if (!onPress) return content;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Go to main menu"
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  mark: {
    width: 34,
    height: 34,
  },
  wordmark: {
    fontFamily: FontFamily.bold,
    fontSize: 25,
    lineHeight: 32,
    includeFontPadding: true,
    letterSpacing: -0.8,
    paddingLeft: 6,
  },
});
