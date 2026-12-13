import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export default function MenuScreen() {
  const theme = useTheme();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.header}>
          <Image source={require('@/assets/snapit.png')} style={styles.logo} contentFit="contain" />
        </ThemedView>

        <ThemedView style={styles.menu}>
          <Pressable
            onPress={() => router.push('/snaps')}
            accessibilityRole="button"
            accessibilityLabel="Open My Snaps"
            style={({ pressed }) => [
              styles.menuItem,
              { backgroundColor: theme.highlight, opacity: pressed ? 0.7 : 1 },
            ]}>
            <ThemedView style={styles.menuTitleRow}>
              <ThemedText style={{ color: theme.onPrimary, fontSize: 36, lineHeight: 42 }}>▤</ThemedText>
              <ThemedText type="subtitle" style={{ color: theme.onPrimary }}>
                My Snaps
              </ThemedText>
            </ThemedView>
            <ThemedText style={{ color: theme.onPrimary }}>
              View and manage your saved photos
            </ThemedText>
          </Pressable>

          <Pressable
            onPress={() => router.push('/companies')}
            accessibilityRole="button"
            accessibilityLabel="Open Search"
            style={({ pressed }) => [
              styles.menuItem,
              styles.secondaryItem,
              {
                backgroundColor: theme.highlight,
                borderColor: theme.highlight,
                opacity: pressed ? 0.7 : 1,
              },
            ]}>
            <ThemedView style={styles.menuTitleRow}>
              <SymbolView
                name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
                size={36}
                tintColor={theme.onPrimary}
              />
              <ThemedText type="subtitle" style={{ color: theme.onPrimary }}>
                Search
              </ThemedText>
            </ThemedView>
            <ThemedText style={{ color: theme.onPrimary }}>Find shared company details</ThemedText>
          </Pressable>
        </ThemedView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.four,
    justifyContent: 'center',
    gap: Spacing.five,
  },
  header: { alignItems: 'center', gap: Spacing.two },
  logo: {
    width: 256,
    height: 256,
    borderRadius: 128,
  },
  menu: { gap: Spacing.three },
  menuTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    backgroundColor: 'transparent',
  },
  menuItem: {
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.five,
    gap: Spacing.one,
  },
  secondaryItem: { borderWidth: 1 },
});
