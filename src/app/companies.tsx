import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { searchCompanies, type Company } from '@/lib/companies';

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export default function CompaniesScreen() {
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const [companies, setCompanies] = useState<Company[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (search = query) => {
    setIsLoading(true);
    setError(null);
    try {
      setCompanies(await searchCompanies(search));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setIsLoading(false);
    }
  }, [query]);

  useEffect(() => {
    // Load the initial accessible company list after the screen mounts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load('');
  }, [load]);

  const submitSearch = () => void load();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.header}>
          <ThemedText type="subtitle">Companies</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Shared company details you can access
          </ThemedText>
        </ThemedView>

        <ThemedView type="backgroundElement" style={styles.searchCard}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={submitSearch}
            placeholder="Search name, phone, email or website"
            placeholderTextColor={theme.textSecondary}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            style={[
              styles.searchInput,
              { color: theme.text, backgroundColor: theme.background, borderColor: theme.backgroundSelected },
            ]}
          />
          <Pressable
            onPress={submitSearch}
            disabled={isLoading}
            style={({ pressed }) => [
              styles.searchButton,
              { backgroundColor: theme.primary, opacity: isLoading ? 0.4 : pressed ? 0.7 : 1 },
            ]}>
            <ThemedText style={{ color: theme.onPrimary }}>Search</ThemedText>
          </Pressable>
        </ThemedView>

        {error && (
          <ThemedText type="small" style={[styles.error, { color: theme.danger }]}>
            {error}
          </ThemedText>
        )}

        {isLoading ? (
          <ThemedView style={styles.centerFill}>
            <ActivityIndicator color={theme.textSecondary} />
          </ThemedView>
        ) : (
          <FlatList
            data={companies}
            keyExtractor={(company) => company.id}
            contentContainerStyle={!companies.length && styles.centerFill}
            ListEmptyComponent={
              <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
                {query.trim() ? 'No matching companies.' : 'No shared companies yet.'}
              </ThemedText>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => router.push(`/company/${item.id}` as Href)}
                accessibilityRole="button"
                accessibilityLabel={`View company ${item.displayName}`}
                style={({ pressed }) => [
                  styles.companyRow,
                  { borderColor: theme.backgroundSelected, opacity: pressed ? 0.7 : 1 },
                ]}>
                <ThemedView style={styles.companyText}>
                  <ThemedText type="smallBold">{item.displayName}</ThemedText>
                  {item.companyType && (
                    <ThemedText type="small" themeColor="textSecondary">
                      {item.companyType}
                    </ThemedText>
                  )}
                  {(item.phone || item.email) && (
                    <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                      {[item.phone, item.email].filter(Boolean).join(' · ')}
                    </ThemedText>
                  )}
                </ThemedView>
                <ThemedText type="small" themeColor="textSecondary">
                  ›
                </ThemedText>
              </Pressable>
            )}
          />
        )}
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
    paddingBottom: Spacing.three,
    gap: Spacing.three,
  },
  header: { paddingTop: Spacing.four, gap: Spacing.one },
  searchCard: { gap: Spacing.two, padding: Spacing.three, borderRadius: Spacing.four },
  searchInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + Spacing.one,
    fontSize: 16,
  },
  searchButton: {
    borderRadius: 12,
    paddingVertical: Spacing.two + Spacing.one,
    alignItems: 'center',
  },
  companyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  companyText: { flex: 1, gap: Spacing.half },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', paddingVertical: Spacing.five },
  error: {},
});
