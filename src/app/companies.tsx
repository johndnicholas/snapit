import { Image } from 'expo-image';
import { router, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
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
import { TradeImage } from '@/components/trade-image';
import { FontFamily, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { listPublicCompanies, type Company } from '@/lib/companies';

type CompanySection = { title: string; data: Company[] };

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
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
      <TradeImage trade={company.companyType} size={56} style={styles.avatar} />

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
        <SymbolView
          name={{ ios: 'phone.fill', android: 'phone', web: 'phone' }}
          size={20}
          tintColor={theme.highlight}
        />
      </Pressable>
    </Pressable>
  );
}

export default function CompaniesScreen() {
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const [tradeFilter, setTradeFilter] = useState<string | null>(null);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (search: string, refreshing = false) => {
    if (refreshing) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);
    try {
      setCompanies(await listPublicCompanies(search, 10, tradeFilter));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      if (refreshing) setIsRefreshing(false);
      else setIsLoading(false);
    }
  }, [tradeFilter]);

  useEffect(() => {
    const timer = setTimeout(() => void load(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [load, query, tradeFilter]);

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

  const tradeOptions = useMemo(
    () => Array.from(new Set(companies.map((company) => company.companyType).filter(Boolean) as string[])).sort(),
    [companies]
  );

  const filterOptions = ['All trades', ...tradeOptions];

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.header}>
          <Pressable
            onPress={() => router.replace('/menu' as Href)}
            accessibilityRole="button"
            accessibilityLabel="Go to main menu"
            style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
            <ThemedView style={styles.brandRow}>
              <Image source={require('@/assets/snapit.png')} style={styles.brandMark} contentFit="contain" />
              <ThemedText style={styles.brandName}>Companies</ThemedText>
            </ThemedView>
          </Pressable>
        </ThemedView>

        <ThemedView style={styles.filterRow}>
          <ThemedView style={[styles.searchBox, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText style={styles.searchIcon} themeColor="textSecondary">
              ⌕
            </ThemedText>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Name, number.."
              placeholderTextColor={theme.textSecondary}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.searchInput, { color: theme.text }]}
            />
            {isLoading && <ActivityIndicator size="small" color={theme.highlight} />}
          </ThemedView>
          <Pressable
            onPress={() => setFilterMenuOpen((open) => !open)}
            accessibilityRole="button"
            accessibilityState={{ expanded: filterMenuOpen }}
            style={({ pressed }) => [styles.filterButton, { opacity: pressed ? 0.65 : 1 }]}>
            <ThemedText numberOfLines={1} style={styles.filterLabel}>
              {tradeFilter ?? 'All trades'}
            </ThemedText>
            <ThemedText style={styles.filterChevron}>⌄</ThemedText>
          </Pressable>
        </ThemedView>

        {filterMenuOpen && (
          <ThemedView type="backgroundElement" style={styles.filterMenu}>
            {filterOptions.map((option) => {
              const selected = (tradeFilter ?? 'All trades') === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => {
                    setTradeFilter(option === 'All trades' ? null : option);
                    setFilterMenuOpen(false);
                  }}
                  style={({ pressed }) => [styles.filterOption, pressed && { backgroundColor: theme.backgroundSelected }]}>
                  <ThemedText type={selected ? 'smallBold' : 'small'}>{option}</ThemedText>
                  {selected && <ThemedText style={{ color: theme.highlight }}>✓</ThemedText>}
                </Pressable>
              );
            })}
          </ThemedView>
        )}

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

        <ThemedView style={styles.bottomBar}>
          <Pressable
            onPress={() => router.push('/snaps')}
            accessibilityRole="button"
            accessibilityLabel="Snaps"
            style={({ pressed }) => [styles.bottomTab, { opacity: pressed ? 0.65 : 1 }]}>
            <ThemedText style={[styles.bottomTabIcon, { color: theme.textSecondary }]}>▤</ThemedText>
          </Pressable>
          <Pressable
            onPress={() => router.push('/snaps?view=favourites')}
            accessibilityRole="button"
            accessibilityLabel="Favourites"
            style={({ pressed }) => [styles.bottomTab, { opacity: pressed ? 0.65 : 1 }]}>
            <Image source={require('@/assets/images/tabIcons/favourites.png')} contentFit="contain" style={styles.bottomTabImage} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/albums')}
            accessibilityRole="button"
            accessibilityLabel="Albums"
            style={({ pressed }) => [styles.bottomTab, { opacity: pressed ? 0.65 : 1 }]}>
            <Image source={require('@/assets/images/tabIcons/albums.png')} contentFit="contain" style={styles.bottomTabImage} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/snaps?view=map')}
            accessibilityRole="button"
            accessibilityLabel="Map"
            style={({ pressed }) => [styles.bottomTab, { opacity: pressed ? 0.65 : 1 }]}>
            <Image source={require('@/assets/images/tabIcons/map.png')} contentFit="contain" style={styles.bottomTabImage} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: true }}
            accessibilityLabel="Search companies"
            style={[styles.bottomTab, styles.bottomTabSelected]}>
            <SymbolView
              name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }}
              size={22}
              tintColor={theme.text}
            />
          </Pressable>
        </ThemedView>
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
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  brandMark: {
    width: 38,
    height: 38,
    borderRadius: 10,
  },
  brandName: {
    fontFamily: FontFamily.bold,
    fontSize: 25,
    letterSpacing: -0.8,
    paddingLeft: 6,
  },
  searchBox: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
    marginBottom: Spacing.two,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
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
  filterButton: {
    width: 132,
    height: 48,
    borderWidth: 1,
    borderColor: '#BDB8B5',
    borderRadius: 9,
    paddingHorizontal: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterLabel: {
    flexShrink: 1,
    fontSize: 14,
  },
  filterChevron: {
    fontSize: 22,
    lineHeight: 18,
    marginLeft: Spacing.one,
  },
  filterMenu: {
    borderRadius: 10,
    marginBottom: Spacing.two,
    overflow: 'hidden',
  },
  filterOption: {
    minHeight: 40,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#D9D0CA',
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
  bottomBar: {
    height: 74,
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2DAD5',
    paddingBottom: Spacing.one,
    gap: Spacing.two,
  },
  bottomTab: {
    flex: 1,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomTabSelected: {
    height: 60,
    paddingTop: 5,
    backgroundColor: '#F3EBE5',
    borderColor: '#E8DCD3',
    borderWidth: 1,
    borderRadius: 12,
  },
  bottomTabIcon: {
    fontSize: 29,
    lineHeight: 31,
  },
  bottomTabImage: {
    width: 29,
    height: 29,
  },

});
