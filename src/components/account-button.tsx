import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  close?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Opens the signed-in user's account page. */
export function AccountButton({ close = false, style }: Props) {
  const theme = useTheme();
  const handlePress = () => {
    if (close) router.back();
    else router.push('/profile');
  };

  return (
    <Pressable
      onPress={handlePress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={close ? 'Close your account panel' : 'Open your account'}
      style={({ pressed }) => [styles.button, style, pressed && styles.pressed]}>
      <SymbolView
        name={
          close
            ? { ios: 'xmark.circle', android: 'close', web: 'close' }
            : { ios: 'person.circle', android: 'account_circle', web: 'account_circle' }
        }
        size={32}
        tintColor={theme.highlight}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    padding: Spacing.one,
  },
  pressed: {
    opacity: 0.6,
  },
});
