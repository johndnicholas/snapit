import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type FooterTarget = 'snaps' | 'favourites' | 'albums' | 'map' | 'search';

type Props = {
  active: FooterTarget;
  onAddSnap?: () => void;
};

export function AppFooter({ active, onAddSnap }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  const tab = (target: FooterTarget, onPress: () => void) => {
    const selected = active === target;
    const label = target === 'snaps' ? 'Contacts' : target === 'favourites' ? 'Favourites' : 'Albums';
    return (
      <Pressable
        key={target}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={target === 'search' ? 'Search companies' : target}
        style={({ pressed }) => [
          styles.tab,
          selected && {
            backgroundColor: theme.backgroundElement,
            borderColor: theme.backgroundSelected,
            borderWidth: 1,
            borderRadius: 12,
            height: 60,
            paddingTop: 5,
          },
          { opacity: pressed ? 0.65 : 1 },
        ]}>
        {target === 'snaps' ? (
          <Image
            source={require('@/assets/images/tabIcons/list.png')}
            contentFit="contain"
            style={styles.imageIcon}
          />
        ) : target === 'search' ? (
          <SymbolView
            name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
            size={22}
            tintColor={selected ? theme.text : theme.textSecondary}
          />
        ) : (
          <Image
            source={
              target === 'favourites'
                ? require('@/assets/images/tabIcons/favourites.png')
                : target === 'albums'
                  ? require('@/assets/images/tabIcons/albums.png')
                  : require('@/assets/images/tabIcons/map.png')
            }
            contentFit="contain"
            style={styles.imageIcon}
          />
        )}
        <ThemedText type="small" style={styles.tabLabel}>
          {label}
        </ThemedText>
      </Pressable>
    );
  };

  return (
    <ThemedView
      style={[
        styles.container,
        { height: 74 + insets.bottom, paddingBottom: insets.bottom + Spacing.one },
      ]}>
      {tab('snaps', () => router.replace('/snaps'))}
      {tab('favourites', () => router.replace('/snaps?view=favourites'))}
      {tab('albums', () => router.replace('/albums'))}
      <Pressable
        onPress={onAddSnap ?? (() => router.push('/snaps?add=1'))}
        accessibilityRole="button"
        accessibilityLabel="Take snap"
        style={({ pressed }) => [
          styles.tab,
          { opacity: pressed ? 0.65 : 1 },
        ]}>
        <Image
          source={require('@/assets/images/tabIcons/camera.png')}
          contentFit="contain"
          style={[styles.cameraIcon, { tintColor: theme.highlight }]}
        />
        <ThemedText type="small" style={styles.tabLabel}>
          Add Snap
        </ThemedText>
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2DAD5',
    paddingHorizontal: Spacing.two,
    gap: Spacing.two,
  },
  tab: {
    flex: 1,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    marginTop: 2,
    textAlign: 'center',
  },
  imageIcon: {
    width: 29,
    height: 29,
  },
  cameraIcon: {
    width: 29,
    height: 29,
  },
});
