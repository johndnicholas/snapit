import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  isFavourite: boolean;
  onToggle: () => void;
  size?: number;
  /** Light outline for use over photos. */
  onImage?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** A star that toggles a snap's favourite status. */
export function FavouriteStar({ isFavourite, onToggle, size = 22, onImage, disabled, style }: Props) {
  const theme = useTheme();
  // Burnt orange when starred; white over photos, muted grey elsewhere when not.
  const color = isFavourite ? theme.highlight : onImage ? '#ffffff' : theme.textSecondary;

  return (
    <Pressable
      onPress={onToggle}
      disabled={disabled}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={isFavourite ? 'Remove from favourites' : 'Add to favourites'}
      accessibilityState={{ checked: isFavourite }}
      style={({ pressed }) => [styles.star, style, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}>
      <ThemedText
        style={[
          { color, fontSize: size, lineHeight: size + 4 },
          onImage && styles.shadow,
        ]}>
        {isFavourite ? '★' : '☆'}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  star: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  shadow: {
    textShadowColor: 'rgba(0, 0, 0, 0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
});
