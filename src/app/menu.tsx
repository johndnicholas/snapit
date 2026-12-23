import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountButton } from '@/components/account-button';
import { AnimatedIcon } from '@/components/animated-icon';
import { SnapitBrand } from '@/components/snapit-brand';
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
          <SnapitBrand />
          <AccountButton />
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
              <ThemedText style={{ color: theme.onPrimaryIcon, fontSize: 36, lineHeight: 42 }}>▤</ThemedText>
              <ThemedText type="subtitle" style={{ color: theme.onPrimaryIcon }}>
                My Snaps
              </ThemedText>
            </ThemedView>
            <ThemedText style={{ color: theme.onPrimaryIcon }}>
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
                tintColor={theme.onPrimaryIcon}
              />
              <ThemedText type="subtitle" style={{ color: theme.onPrimaryIcon }}>
                Search
              </ThemedText>
            </ThemedView>
            <ThemedText style={{ color: theme.onPrimaryIcon }}>Find shared company details</ThemedText>
          </Pressable>
        </ThemedView>
        <ThemedView style={[styles.logoFooter, styles.logoFooterLarge]}>
          <AnimatedIcon />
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
    paddingTop: Spacing.four,
    justifyContent: 'flex-start',
    gap: Spacing.five,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    width: '100%',
  },
  logo: {
    width: 256,
    height: 256,
    borderRadius: 128,
  },
  logoFooter: {
    alignItems: 'center',
    marginTop: Spacing.two + 40,
  },
  logoFooterLarge: {
    transform: [{ scale: 1.25 }],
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
