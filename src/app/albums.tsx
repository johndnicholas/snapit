import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Platform,
    Pressable,
    RefreshControl,
    SectionList,
    StyleSheet,
    TextInput
} from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountButton } from '@/components/account-button';
import { AlbumForm } from '@/components/album-form';
import { AppFooter } from '@/components/app-footer';
import { SnapitBrand } from '@/components/snapit-brand';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FontFamily, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { deleteAlbum, listAlbumCompanies, listAlbums, type Album } from '@/lib/albums';
import type { Company } from '@/lib/companies';

type AlbumSortOrder = 'date-desc' | 'date-asc' | 'title-asc' | 'title-desc';
type AlbumSection = { title: string; data: Album[] };

const ALBUM_SORT_OPTIONS: { value: AlbumSortOrder; label: string }[] = [
  { value: 'title-asc', label: 'Title A–Z' },
  { value: 'title-desc', label: 'Title Z–A' },
  { value: 'date-desc', label: 'Date Newest' },
  { value: 'date-asc', label: 'Date Oldest' },
];

const ALBUM_SORT_LABELS = Object.fromEntries(
  ALBUM_SORT_OPTIONS.map((option) => [option.value, option.label])
) as Record<AlbumSortOrder, string>;

function errorMessage(e: unknown) {
  if (e instanceof Error) return e.message;
  if (e && typeof e === 'object' && typeof (e as { message?: unknown }).message === 'string') {
    return (e as { message: string }).message;
  }
  return String(e);
}

function showError(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

function confirmDelete(album: Album): Promise<boolean> {
  const title = `Delete “${album.name}”?`;
  const message = 'The album is removed, but its snaps are kept.';
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Delete', style: 'destructive', onPress: () => resolve(true) },
    ])
  );
}

export default function AlbumsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [albums, setAlbums] = useState<Album[]>([]);
  const [companiesByAlbum, setCompaniesByAlbum] = useState<Map<string, Company[]>>(new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Album | null>(null);
  const [query, setQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<AlbumSortOrder>('title-asc');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const loadedAlbums = await listAlbums();
      setAlbums(loadedAlbums);
      const companyResults = await Promise.allSettled(
        loadedAlbums.map(async (album) => [album.id, await listAlbumCompanies(album.id)] as const)
      );
      setCompaniesByAlbum(
        new Map(
          companyResults
            .filter((result): result is PromiseFulfilledResult<readonly [string, Company[]]> => result.status === 'fulfilled')
            .map((result) => result.value)
        )
      );
      const failedCompanyLoad = companyResults.find((result) => result.status === 'rejected');
      if (failedCompanyLoad?.status === 'rejected') {
        showError('Could not load album companies', errorMessage(failedCompanyLoad.reason));
      }

    } catch (e) {
      showError('Could not load albums', errorMessage(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().finally(() => setIsLoading(false));
    }, [load])
  );

  const visibleAlbums = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return albums
      .filter((album) => !normalizedQuery || album.name.toLocaleLowerCase().includes(normalizedQuery))
      .slice()
      .sort((first, second) => {
        if (sortOrder === 'date-desc' || sortOrder === 'date-asc') {
          const firstTime = new Date(first.createdAt).getTime();
          const secondTime = new Date(second.createdAt).getTime();
          return sortOrder === 'date-desc' ? secondTime - firstTime : firstTime - secondTime;
        }

        const comparison = first.name.localeCompare(second.name);
        return sortOrder === 'title-asc' ? comparison : -comparison;
      });
  }, [albums, query, sortOrder]);

  const albumSections = useMemo<AlbumSection[]>(() => {
    if (sortOrder === 'date-desc' || sortOrder === 'date-asc') {
      return visibleAlbums.length ? [{ title: '', data: visibleAlbums }] : [];
    }

    const groups = new Map<string, Album[]>();
    for (const album of visibleAlbums) {
      const first = album.name.trim().charAt(0).toUpperCase();
      const title = /^[A-Z]$/.test(first) ? first : '#';
      const group = groups.get(title) ?? [];
      group.push(album);
      groups.set(title, group);
    }

    return [...groups.entries()]
      .sort(([first], [second]) => {
        if (first === '#') return 1;
        if (second === '#') return -1;
        const comparison = first.localeCompare(second);
        return sortOrder === 'title-desc' ? -comparison : comparison;
      })
      .map(([title, data]) => ({ title, data }));
  }, [sortOrder, visibleAlbums]);

  const openForm = (album: Album | null) => {
    if (album) {
      router.push(`/album/${album.id}` as Href);
      return;
    }
    setEditing(null);
    setFormOpen(true);
  };

  const handleDelete = async (album: Album) => {
    if (!(await confirmDelete(album))) return;
    try {
      await deleteAlbum(album.id);
      setAlbums((current) => current.filter((a) => a.id !== album.id));
    } catch (e) {
      showError('Could not delete album', errorMessage(e));
    }
  };

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <ThemedView style={[styles.topHeader, { paddingTop: insets.top + Spacing.one }]}>
        <SnapitBrand title="Albums" onPress={() => router.replace('/snaps')} />
        <AccountButton />
      </ThemedView>

      <ThemedView style={[styles.filterRow, { display: 'none' }]}>
        <ThemedView style={[styles.searchBox, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText style={styles.searchIcon} themeColor="textSecondary">
            ⌕
          </ThemedText>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Album name"
            placeholderTextColor={theme.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.searchInput, { color: theme.text }]}
          />
        </ThemedView>
        <Pressable
          onPress={() => setSortMenuOpen((open) => !open)}
          accessibilityRole="button"
          accessibilityState={{ expanded: sortMenuOpen }}
          style={({ pressed }) => [styles.sortButton, { opacity: pressed ? 0.65 : 1 }]}>
          <ThemedText numberOfLines={1} style={styles.sortLabel}>
            {ALBUM_SORT_LABELS[sortOrder]}
          </ThemedText>
          <ThemedText style={styles.sortChevron}>⌄</ThemedText>
        </Pressable>
      </ThemedView>
      {sortMenuOpen && (
        <ThemedView type="backgroundElement" style={[styles.sortMenu, { display: 'none' }]}>
          {ALBUM_SORT_OPTIONS.map((option) => {
            const selected = ALBUM_SORT_LABELS[sortOrder] === option.label;
            return (
              <Pressable
                key={option.value}
                onPress={() => {
                  setSortOrder(option.value);
                  setSortMenuOpen(false);
                }}
                style={({ pressed }) => [styles.sortOption, pressed && { backgroundColor: theme.backgroundSelected }]}>
                <ThemedText type={selected ? 'smallBold' : 'small'}>{option.label}</ThemedText>
                {selected && <ThemedText style={{ color: theme.highlight }}>✓</ThemedText>}
              </Pressable>
            );
          })}
        </ThemedView>
      )}

      {isLoading ? (
        <ThemedView style={styles.centerFill}>
          <ActivityIndicator color={theme.textSecondary} />
        </ThemedView>
      ) : (
        <SectionList
          sections={albumSections}
          keyExtractor={(a) => a.id}
          style={styles.listView}
          // iOS 26 headers are see-through and the list starts at the top of the screen;
          // this pushes the content down below the header (and the home indicator).
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[
            styles.list,
            {
              paddingLeft: Spacing.four + insets.left,
              paddingRight: Spacing.four + insets.right,
              paddingBottom: Spacing.three,
            },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={async () => {
                setIsRefreshing(true);
                await load();
                setIsRefreshing(false);
              }}
            />
          }
          ListHeaderComponent={
            <>
              <ThemedView style={styles.filterRow}>
                <ThemedView style={[styles.searchBox, { backgroundColor: theme.backgroundElement }]}>
                  <ThemedText style={styles.searchIcon} themeColor="textSecondary">
                    ⌕
                  </ThemedText>
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Album name"
                    placeholderTextColor={theme.textSecondary}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[styles.searchInput, { color: theme.text }]}
                  />
                </ThemedView>
                <Pressable
                  onPress={() => setSortMenuOpen((open) => !open)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: sortMenuOpen }}
                  style={({ pressed }) => [styles.sortButton, { opacity: pressed ? 0.65 : 1 }]}>
                  <ThemedText numberOfLines={1} style={styles.sortLabel}>
                    {ALBUM_SORT_LABELS[sortOrder]}
                  </ThemedText>
                  <ThemedText style={styles.sortChevron}>⌄</ThemedText>
                </Pressable>
                <Pressable
                  onPress={() => openForm(null)}
                  accessibilityRole="button"
                  accessibilityLabel="Add album"
                  style={({ pressed }) => [
                    styles.addAlbumButton,
                    { backgroundColor: theme.highlight, opacity: pressed ? 0.7 : 1 },
                  ]}>
                  <ThemedText style={{ color: theme.onPrimaryIcon, fontSize: 25, lineHeight: 28 }}>+</ThemedText>
                </Pressable>
              </ThemedView>
              {sortMenuOpen && (
                <ThemedView type="backgroundElement" style={styles.sortMenu}>
                  {ALBUM_SORT_OPTIONS.map((option) => {
                    const selected = ALBUM_SORT_LABELS[sortOrder] === option.label;
                    return (
                      <Pressable
                        key={option.value}
                        onPress={() => {
                          setSortOrder(option.value);
                          setSortMenuOpen(false);
                        }}
                        style={({ pressed }) => [styles.sortOption, pressed && { backgroundColor: theme.backgroundSelected }]}>
                        <ThemedText type={selected ? 'smallBold' : 'small'}>{option.label}</ThemedText>
                        {selected && <ThemedText style={{ color: theme.highlight }}>✓</ThemedText>}
                      </Pressable>
                    );
                  })}
                </ThemedView>
              )}
            </>
          }
          ListEmptyComponent={
            <ThemedView style={styles.empty}>
              <ThemedText type="smallBold">{query.trim() ? 'No matching albums' : 'No albums yet'}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
                Albums group your snaps, e.g. “Kitchen renovation” or “Local trades”. A snap can be in
                as many albums as you like.
              </ThemedText>
              <Image
                source={require('@/assets/images/albums-bg-transparent.png')}
                contentFit="contain"
                style={styles.emptyImage}
              />
              <Pressable
                onPress={() => openForm(null)}
                style={({ pressed }) => [
                  styles.primaryButton,
                  { backgroundColor: theme.highlight, opacity: pressed ? 0.7 : 1 },
                ]}>
                <ThemedText type="smallBold" style={{ color: theme.onPrimaryIcon }}>
                  Create an album
                </ThemedText>
              </Pressable>
            </ThemedView>
          }
          renderSectionHeader={({ section }) =>
            section.title ? (
              <ThemedView type="backgroundElement" style={styles.sectionHeader}>
                <ThemedText type="smallBold">{section.title}</ThemedText>
              </ThemedView>
            ) : null
          }
          renderItem={({ item, index, section }) => {
            const row = (
              <Pressable
                onPress={() => openForm(item)}
                onLongPress={() => handleDelete(item)}
                delayLongPress={400}
                accessibilityRole="button"
                accessibilityLabel={`Edit album ${item.name}`}
                style={[
                  styles.row,
                  {
                    borderColor: theme.highlight,
                    backgroundColor: '#FFFFFF',
                    borderBottomWidth: index < section.data.length - 1 ? StyleSheet.hairlineWidth : 0,
                  },
                ]}>
                <ThemedView style={styles.rowMain}>
                  <ThemedView style={styles.albumTitleRow}>
                    <ThemedText type="smallBold" numberOfLines={1} style={styles.albumTitle}>
                      {item.name}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: theme.highlight }}>
                      {item.snapCount} {item.snapCount === 1 ? 'snap' : 'snaps'}
                    </ThemedText>
                  </ThemedView>
                  {!!item.description && (
                    <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                      {item.description}
                    </ThemedText>
                  )}
                  {!!companiesByAlbum.get(item.id)?.length && (
                    <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                      {companiesByAlbum.get(item.id)!.map((company) => company.displayName).join(' · ')}
                    </ThemedText>
                  )}
                </ThemedView>
              </Pressable>
            );

            if (Platform.OS === 'web') return row;

            return (
              <Swipeable
                renderRightActions={() => (
                  <Pressable
                    onPress={() => void handleDelete(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete album ${item.name}`}
                    style={({ pressed }) => [styles.swipeDeleteAction, { opacity: pressed ? 0.75 : 1 }]}>
                    <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} size={22} tintColor="#FFFFFF" />
                  </Pressable>
                )}
                overshootRight={false}
                rightThreshold={40}>
                {row}
              </Swipeable>
            );
          }}
        />
      )}

      <AppFooter active="albums" />

      <AlbumForm
        visible={formOpen}
        album={editing}
        onClose={() => setFormOpen(false)}
        onSaved={async () => {
          setFormOpen(false);
          await load();
        }}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  // The list fills the screen width (capped on wide screens) so its content can't push it wider.
  listView: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  topHeader: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  filterRow: {
    width: '100%',
    alignSelf: 'stretch',
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: 0,
  },
  searchBox: {
    flex: 1.3,
    height: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
  },
  searchIcon: {
    fontSize: 27,
    lineHeight: 29,
    marginRight: Spacing.one,
    transform: [{ rotate: '-20deg' }],
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
    fontSize: 16,
  },
  sortButton: {
    width: 122,
    height: 48,
    borderWidth: 1,
    borderColor: '#BDB8B5',
    borderRadius: 9,
    paddingHorizontal: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sortLabel: {
    fontSize: 14,
  },
  sortChevron: {
    fontSize: 22,
    lineHeight: 18,
  },
  sortMenu: {
    marginHorizontal: Spacing.four,
    borderRadius: 10,
    overflow: 'hidden',
  },
  sortOption: {
    minHeight: 40,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#D9D0CA',
  },
  list: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  centerFill: { flexGrow: 1, justifyContent: 'center' },
  centered: { textAlign: 'center' },
  sectionHeader: {
    height: 27,
    borderRadius: 5,
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
    marginTop: Spacing.two,
    marginBottom: Spacing.one,
  },
  empty: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  emptyImage: {
    width: 260,
    height: 240,
    alignSelf: 'center',
  },
  addAlbumButton: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {
    borderRadius: 12,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  row: {
    width: '100%',
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  albumTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    backgroundColor: 'transparent',
  },
  albumTitle: { flex: 1, minWidth: 0 },
  rowMain: { flex: 1, gap: Spacing.half },
  swipeDeleteAction: {
    width: 56,
    minHeight: 76,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    backgroundColor: '#B3261E',
  },
  bottomBar: {
    height: 74,
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2DAD5',
    paddingBottom: Spacing.one,
    paddingHorizontal: Spacing.two,
    gap: Spacing.two,
  },
  bottomTab: {
    flex: 1,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0,
  },
  bottomTabImage: {
    width: 29,
    height: 29,
  },

});
