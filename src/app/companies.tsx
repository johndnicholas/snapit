import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Linking,
    Pressable,
    RefreshControl,
    SectionList,
    StyleSheet,
    TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FontFamily, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { listPublicCompanies, type Company } from '@/lib/companies';

type CompanySection = { title: string; data: Company[] };
const AVATAR_COLORS = ['#F7D0BD', '#CDE4D0', '#F6E2B8', '#C9E1F0', '#DEC9EA', '#F3C5CE'];

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length > 1) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return words[0]?.slice(0, 2).toUpperCase() || '?';
}

function avatarColor(name: string) {
  const score = [...name].reduce((total, character) => total + character.charCodeAt(0), 0);
  return AVATAR_COLORS[score % AVATAR_COLORS.length];
}

function sectionTitle(company: Company) {
  const first = company.displayName.trim().charAt(0).toUpperCase();
  return /^[A-Z]$/.test(first) ? first : '#';
}

function CompanyRow({ company }: { company: Company }) {
  const theme = useTheme();
  const phone = company.phone?.trim();
  const secondary = [company.phone, company.email].filter(Boolean).join(' · ');

  return (
    <Pressable
      onPress={() => router.push(`/company/${company.id}` as Href)}
      accessibilityRole="button"
      accessibilityLabel={`View company ${company.displayName}`}
      style={({ pressed }) => [styles.companyRow, pressed && { backgroundColor: theme.backgroundElement }]}>
      <ThemedView style={[styles.avatar, { backgroundColor: avatarColor(company.displayName) }]}>
        <ThemedText style={styles.avatarText}>{initials(company.displayName)}</ThemedText>
      </ThemedView>

      <ThemedView style={styles.companyDetails}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {company.displayName}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {company.companyType || 'Trade not set'}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {secondary || company.description || 'Shared company details'}
        </ThemedText>
      </ThemedView>

      <Pressable
        onPress={() => phone && void Linking.openURL(`tel:${phone}`)}
        disabled={!phone}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={phone ? `Call ${company.displayName}` : 'No phone number available'}
        style={({ pressed }) => [
          styles.callButton,
          { backgroundColor: theme.accentSoft, opacity: !phone ? 0.35 : pressed ? 0.65 : 1 },
        ]}>
        <ThemedText style={[styles.callIcon, { color: theme.highlight }]}>☎</ThemedText>
      </Pressable>
    </Pressable>
  );
}

export default function CompaniesScreen() {
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const [companies, setCompanies] = useState<Company[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (search: string, refreshing = false) => {
    if (refreshing) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);
    try {
      setCompanies(await listPublicCompanies(search, 10));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      if (refreshing) setIsRefreshing(false);
      else setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => void load(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [load, query]);

  const sections = useMemo<CompanySection[]>(() => {
    const grouped = new Map<string, Company[]>();
    for (const company of companies) {
      const title = sectionTitle(company);
      const group = grouped.get(title) ?? [];
      group.push(company);
      grouped.set(title, group);
    }
    return [...grouped.entries()]
      .sort(([first], [second]) => (first === '#' ? 1 : second === '#' ? -1 : first.localeCompare(second)))
      .map(([title, data]) => ({ title, data }));
  }, [companies]);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.header}>
          <ThemedText type="title" style={styles.title}>
            Companies
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Global company directory
          </ThemedText>
        </ThemedView>

        <ThemedView style={[styles.searchBox, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText style={styles.searchIcon} themeColor="textSecondary">
            ⌕
          </ThemedText>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search company name, phone or industry"
            placeholderTextColor={theme.textSecondary}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.searchInput, { color: theme.text }]}
          />
          {isLoading && <ActivityIndicator size="small" color={theme.highlight} />}
        </ThemedView>

        {error && (
          <ThemedText type="small" style={[styles.error, { color: theme.danger }]}>
            {error}
          </ThemedText>
        )}

        {isLoading && !companies.length ? (
          <ThemedView style={styles.centerFill}>
            <ActivityIndicator color={theme.textSecondary} />
          </ThemedView>
        ) : (
          <SectionList
            sections={sections}
            keyExtractor={(company) => company.id}
            style={styles.list}
            contentContainerStyle={!companies.length ? styles.centerFill : styles.listContent}
            refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={() => void load(query.trim(), true)} />}
            stickySectionHeadersEnabled={false}
            ListEmptyComponent={
              <ThemedView style={styles.emptyState}>
                <ThemedText type="smallBold">
                  {query.trim() ? 'No matching companies' : 'No public companies yet'}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
                  {query.trim()
                    ? 'Try a different company name, trade or contact detail.'
                    : 'Public companies added to the shared directory will appear here.'}
                </ThemedText>
              </ThemedView>
            }
            renderSectionHeader={({ section }) => (
              <ThemedView type="backgroundElement" style={styles.sectionHeader}>
                <ThemedText type="smallBold">{section.title}</ThemedText>
              </ThemedView>
            )}
            renderItem={({ item }) => <CompanyRow company={item} />}
          />
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.four,
  },
  header: {
    paddingTop: Spacing.one,
    marginBottom: Spacing.three,
    gap: Spacing.one,
  },
  title: {
    fontSize: 42,
    lineHeight: 48,
    letterSpacing: -1.8,
  },
  searchBox: {
    height: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    marginBottom: Spacing.two,
  },
  searchIcon: {
    fontSize: 29,
    lineHeight: 30,
    marginRight: Spacing.one,
    transform: [{ rotate: '-20deg' }],
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
    fontFamily: FontFamily.regular,
    fontSize: 17,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingBottom: Spacing.two,
  },
  sectionHeader: {
    height: 27,
    borderRadius: 5,
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
    marginTop: Spacing.two,
    marginBottom: Spacing.one,
  },
  companyRow: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.one + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E8E0DB',
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 21,
    letterSpacing: -0.5,
  },
  companyDetails: {
    flex: 1,
    minWidth: 0,
  },
  callButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callIcon: {
    fontSize: 24,
    lineHeight: 26,
  },
  centerFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    padding: Spacing.five,
  },
  centered: {
    textAlign: 'center',
  },
  error: {
    marginBottom: Spacing.two,
  },
});
