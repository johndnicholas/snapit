import { router } from 'expo-router';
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
          <ThemedText type="title">SnapIt</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            What would you like to do?
          </ThemedText>
        </ThemedView>

        <ThemedView style={styles.menu}>
          <Pressable
            onPress={() => router.push('/snaps')}
            accessibilityRole="button"
            accessibilityLabel="Open My Snaps"
            style={({ pressed }) => [
              styles.menuItem,
              { backgroundColor: theme.primary, opacity: pressed ? 0.7 : 1 },
            ]}>
            <ThemedText type="subtitle" style={{ color: theme.onPrimary }}>
              My Snaps
            </ThemedText>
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
                backgroundColor: theme.backgroundElement,
                borderColor: theme.backgroundSelected,
                opacity: pressed ? 0.7 : 1,
              },
            ]}>
            <ThemedText type="subtitle">Search</ThemedText>
            <ThemedText themeColor="textSecondary">Find shared company details</ThemedText>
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
  menu: { gap: Spacing.three },
  menuItem: {
    borderRadius: Spacing.four,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.five,
    gap: Spacing.one,
  },
  secondaryItem: { borderWidth: 1 },
});
