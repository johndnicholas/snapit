import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Platform,
    Pressable,
    RefreshControl,
    StyleSheet,
    TextInput
} from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AlbumForm } from '@/components/album-form';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FontFamily, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { deleteAlbum, listAlbumCompanies, listAlbums, type Album } from '@/lib/albums';
import type { Company } from '@/lib/companies';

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
  const [sortAscending, setSortAscending] = useState(true);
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
        const comparison = first.name.localeCompare(second.name);
        return sortAscending ? comparison : -comparison;
      });
  }, [albums, query, sortAscending]);

  const openForm = (album: Album | null) => {
    setEditing(album);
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

  const viewAlbum = (album: Album) => router.navigate(`/snaps?album=${album.id}` as Href);

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <Pressable
        onPress={() => router.replace('/menu' as Href)}
        accessibilityRole="button"
        accessibilityLabel="Go to main menu"
        style={({ pressed }) => [
          styles.topHeader,
          { paddingTop: insets.top + Spacing.one, opacity: pressed ? 0.7 : 1 },
        ]}>
        <ThemedView style={styles.brandRow}>
          <Image source={require('@/assets/snapit.png')} style={styles.brandMark} contentFit="contain" />
          <ThemedText style={styles.brandName}>Albums</ThemedText>
        </ThemedView>
      </Pressable>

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
            {sortAscending ? 'A–Z' : 'Z–A'}
          </ThemedText>
          <ThemedText style={styles.sortChevron}>⌄</ThemedText>
        </Pressable>
      </ThemedView>
      {sortMenuOpen && (
        <ThemedView type="backgroundElement" style={[styles.sortMenu, { display: 'none' }]}>
          {(['A–Z', 'Z–A'] as const).map((option) => {
            const selected = (sortAscending ? 'A–Z' : 'Z–A') === option;
            return (
              <Pressable
                key={option}
                onPress={() => {
                  setSortAscending(option === 'A–Z');
                  setSortMenuOpen(false);
                }}
                style={({ pressed }) => [styles.sortOption, pressed && { backgroundColor: theme.backgroundSelected }]}>
                <ThemedText type={selected ? 'smallBold' : 'small'}>{option}</ThemedText>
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
        <FlatList
          data={visibleAlbums}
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
            !visibleAlbums.length && styles.centerFill,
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
                    {sortAscending ? 'A–Z' : 'Z–A'}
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
                  <ThemedText style={{ color: theme.onPrimary, fontSize: 25, lineHeight: 28 }}>+</ThemedText>
                </Pressable>
              </ThemedView>
              {sortMenuOpen && (
                <ThemedView type="backgroundElement" style={styles.sortMenu}>
                  {(['A–Z', 'Z–A'] as const).map((option) => {
                    const selected = (sortAscending ? 'A–Z' : 'Z–A') === option;
                    return (
                      <Pressable
                        key={option}
                        onPress={() => {
                          setSortAscending(option === 'A–Z');
                          setSortMenuOpen(false);
                        }}
                        style={({ pressed }) => [styles.sortOption, pressed && { backgroundColor: theme.backgroundSelected }]}>
                        <ThemedText type={selected ? 'smallBold' : 'small'}>{option}</ThemedText>
                        {selected && <ThemedText style={{ color: theme.highlight }}>✓</ThemedText>}
                      </Pressable>
                    );
                  })}
                </ThemedView>
              )}
            </>
          }
          ListEmptyComponent={
            <ThemedView type="backgroundElement" style={styles.empty}>
              <ThemedText type="smallBold">{query.trim() ? 'No matching albums' : 'No albums yet'}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
                Albums group your snaps, e.g. “Kitchen renovation” or “Local trades”. A snap can be in
                as many albums as you like.
              </ThemedText>
              <Pressable
                onPress={() => openForm(null)}
                style={({ pressed }) => [
                  styles.primaryButton,
                  { backgroundColor: theme.highlight, opacity: pressed ? 0.7 : 1 },
                ]}>
                <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
                  Create an album
                </ThemedText>
              </Pressable>
            </ThemedView>
          }
          renderItem={({ item }) => (
            <ThemedView style={[styles.row, { borderColor: theme.backgroundSelected }]}>
              <Pressable
                onPress={() => viewAlbum(item)}
                accessibilityRole="button"
                accessibilityLabel={`View album ${item.name}`}
                style={({ pressed }) => [styles.rowMain, pressed && { opacity: 0.6 }]}>
                <ThemedText type="smallBold">{item.name}</ThemedText>
                {!!item.description && (
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                    {item.description}
                  </ThemedText>
                )}
                <ThemedText type="small" themeColor="textSecondary">
                  {item.snapCount} {item.snapCount === 1 ? 'snap' : 'snaps'}
                </ThemedText>
                {!!companiesByAlbum.get(item.id)?.length && (
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                    {companiesByAlbum.get(item.id)!.map((company) => company.displayName).join(' · ')}
                  </ThemedText>
                )}
              </Pressable>
              <ThemedView style={styles.rowActions}>
                <Pressable
                  onPress={() => openForm(item)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit album ${item.name}`}
                  style={({ pressed }) => [styles.iconButton, { backgroundColor: theme.accentSoft, opacity: pressed ? 0.65 : 1 }]}>
                  <SymbolView
                    name={{ ios: 'pencil', android: 'edit', web: 'edit' }}
                    size={20}
                    tintColor={theme.accent}
                  />
                </Pressable>
                <Pressable
                  onPress={() => handleDelete(item)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete album ${item.name}`}
                  style={({ pressed }) => [styles.iconButton, { backgroundColor: theme.accentSoft, opacity: pressed ? 0.65 : 1 }]}>
                  <SymbolView
                    name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                    size={20}
                    tintColor={theme.danger}
                  />
                </Pressable>
              </ThemedView>
            </ThemedView>
          )}
        />
      )}

        <ThemedView style={[styles.bottomBar, { height: 74 + insets.bottom, paddingBottom: insets.bottom + Spacing.one }]}>
        <Pressable
          onPress={() => router.replace('/snaps')}
          accessibilityRole="button"
          accessibilityLabel="Snaps"
          style={({ pressed }) => [styles.bottomTab, { opacity: pressed ? 0.65 : 1 }]}>
          <ThemedText style={{ color: theme.textSecondary, fontSize: 29, lineHeight: 31 }}>
            ▤
          </ThemedText>
        </Pressable>
        <Pressable
          onPress={() => router.replace('/snaps?view=favourites')}
          accessibilityRole="button"
          accessibilityLabel="Favourites"
          style={({ pressed }) => [styles.bottomTab, { opacity: pressed ? 0.65 : 1 }]}>
          <Image source={require('@/assets/images/tabIcons/favourites.png')} contentFit="contain" style={styles.bottomTabImage} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: true }}
          accessibilityLabel="Albums"
          style={[
            styles.bottomTab,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.backgroundSelected,
              borderWidth: 1,
              borderRadius: 12,
              height: 60,
              paddingTop: 5,
            },
          ]}>
          <Image
            source={require('@/assets/images/tabIcons/albums.png')}
            contentFit="contain"
            style={styles.bottomTabImage}
          />
        </Pressable>
        <Pressable
          onPress={() => router.replace('/snaps?view=map')}
          accessibilityRole="button"
          accessibilityLabel="Map"
          style={({ pressed }) => [styles.bottomTab, { opacity: pressed ? 0.65 : 1 }]}>
          <Image source={require('@/assets/images/tabIcons/map.png')} contentFit="contain" style={styles.bottomTabImage} />
        </Pressable>
        <Pressable
          onPress={() => router.replace('/companies')}
          accessibilityRole="button"
          accessibilityLabel="Search companies"
          style={({ pressed }) => [styles.bottomTab, { opacity: pressed ? 0.65 : 1 }]}>
          <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} size={22} tintColor={theme.textSecondary} />
        </Pressable>
      </ThemedView>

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
    paddingTop: 12,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.two,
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
    width: 92,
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
  empty: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Spacing.four,
    padding: Spacing.five,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowMain: { flex: 1, gap: Spacing.half },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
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
