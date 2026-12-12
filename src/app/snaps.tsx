import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FavouriteStar } from '@/components/favourite-star';
import { SnapsMap } from '@/components/snaps-map';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addSnapToAlbum, listAlbums, listAlbumSnapIds, type Album } from '@/lib/albums';
import { useSession } from '@/lib/auth-context';
import { locationFromExif } from '@/lib/photo-location';
import {
    deleteSnap,
    extractSnapDetails,
    isExtractionRunning,
    isExtractionStuck,
    listSnaps,
    setFavourite,
    uploadSnap,
    type Snap,
} from '@/lib/snaps';
import { supabase } from '@/lib/supabase';

/** Grid columns for the available width: 3 on phones in portrait, more when wider. */
function columnsFor(width: number) {
  if (width >= 640) return 5;
  if (width >= 460) return 4;
  return 3;
}
const VIEW_MODE_KEY = 'snapit.snapsViewMode';
const MAX_BATCH_SIZE = 5;

type ViewMode = 'grid' | 'list' | 'map' | 'favourites';
const VIEW_MODES: ViewMode[] = ['grid', 'list', 'map', 'favourites'];
const VIEW_MODE_LABELS: Record<ViewMode, string> = {
  grid: 'Grid',
  list: 'List',
  map: 'Map',
  favourites: '★ Favourites',
};

function loadViewMode(): ViewMode {
  try {
    const saved = globalThis.localStorage?.getItem(VIEW_MODE_KEY) as ViewMode | null;
    return saved && VIEW_MODES.includes(saved) ? saved : 'grid';
  } catch {
    return 'grid';
  }
}

function saveViewMode(mode: ViewMode) {
  try {
    globalThis.localStorage?.setItem(VIEW_MODE_KEY, mode);
  } catch {
    // Not critical if it can't be remembered.
  }
}

function openSnap(snap: Snap) {
  router.push(`/snap/${snap.id}` as Href);
}
const GAP = Spacing.one;

/** Turns any thrown value (Error, Supabase error object, string) into readable text. */
function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === 'object') {
    const { message, details, hint } = e as { message?: unknown; details?: unknown; hint?: unknown };
    const parts = [message, details, hint].filter(
      (part): part is string => typeof part === 'string' && part.length > 0
    );
    if (parts.length) return parts.join('\n');
  }
  return String(e);
}

function showError(title: string, message: string) {
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

function confirm(title: string, message: string, action: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: action, style: 'destructive', onPress: () => resolve(true) },
    ])
  );
}

export default function SnapsScreen() {
  const theme = useTheme();
  const { session } = useSession();
  const userId = session?.user.id;
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  const [snaps, setSnaps] = useState<Snap[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(loadViewMode);

  const changeViewMode = (mode: ViewMode) => {
    setViewMode(mode);
    saveViewMode(mode);
  };

  const contentWidth = Math.min(width, MaxContentWidth) - Spacing.four * 2;
  const columns = columnsFor(contentWidth);
  const tileSize = (contentWidth - GAP * (columns - 1)) / columns;

  // Album filter: null shows every snap. Can be preset with /snaps?album=<id>.
  const { album: albumParam } = useLocalSearchParams<{ album?: string }>();
  const [albums, setAlbums] = useState<Album[]>([]);
  const [albumFilter, setAlbumFilter] = useState<string | null>(albumParam ?? null);
  const [albumSnapIds, setAlbumSnapIds] = useState<Set<string> | null>(null);

  useEffect(() => {
    if (albumParam) {
      // Keep deep links in sync without replacing the user's chip selection.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAlbumFilter(albumParam);
    }
  }, [albumParam]);

  const loadSnaps = useCallback(async () => {
    try {
      const [allSnaps, allAlbums, inAlbum] = await Promise.all([
        listSnaps(),
        listAlbums(),
        albumFilter ? listAlbumSnapIds(albumFilter) : Promise.resolve(null),
      ]);
      setSnaps(allSnaps);
      setAlbums(allAlbums);
      setAlbumSnapIds(inAlbum ? new Set(inAlbum) : null);
      // The album may have been deleted elsewhere.
      if (albumFilter && !allAlbums.some((a) => a.id === albumFilter)) setAlbumFilter(null);
    } catch (e) {
      showError('Could not load snaps', errorMessage(e));
    }
  }, [albumFilter]);

  const currentAlbum = albums.find((a) => a.id === albumFilter) ?? null;

  /** Stars or unstars a snap straight away, undoing the change if saving fails. */
  const toggleFavourite = async (snap: Snap) => {
    const next = !snap.isFavourite;
    const apply = (value: boolean) =>
      setSnaps((current) => current.map((s) => (s.id === snap.id ? { ...s, isFavourite: value } : s)));
    apply(next);
    try {
      await setFavourite(snap.id, next);
    } catch (e) {
      apply(!next);
      showError('Could not update favourite', errorMessage(e));
    }
  };
  const visibleSnaps = useMemo(
    () => (albumSnapIds ? snaps.filter((s) => albumSnapIds.has(s.id)) : snaps),
    [snaps, albumSnapIds]
  );
  const favouriteSnaps = useMemo(() => visibleSnaps.filter((s) => s.isFavourite), [visibleSnaps]);

  // Reload whenever the screen comes back into view (e.g. after editing a snap).
  useFocusEffect(
    useCallback(() => {
      loadSnaps().finally(() => setIsLoading(false));
    }, [loadSnaps])
  );

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadSnaps();
    setIsRefreshing(false);
  };

  const addSnap = async (source: 'camera' | 'library') => {
    if (!userId) return;

    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        showError('Camera access needed', 'Allow camera access in Settings to take snaps.');
        return;
      }
    }

    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 0.8,
      exif: true, // includes GPS, when the photo has it
      allowsMultipleSelection: source === 'library',
      selectionLimit: source === 'library' ? MAX_BATCH_SIZE : 1,
    };

    let result: ImagePicker.ImagePickerResult;
    try {
      result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);
    } catch (e) {
      showError('Could not choose photos', errorMessage(e));
      return;
    }

    if (result.canceled || !result.assets.length) return;

    // Keep the limit enforced even if a platform picker returns more than requested.
    const assets = result.assets.slice(0, MAX_BATCH_SIZE);
    const targetAlbumId = albumFilter;
    const uploadedSnapIds: string[] = [];
    const snapIdsNeedingExtraction: string[] = [];
    const uploadErrors: string[] = [];
    const albumErrors: string[] = [];

    setIsUploading(true);
    setUploadProgress({ current: 0, total: assets.length });
    try {
      for (const [index, asset] of assets.entries()) {
        setUploadProgress({ current: index + 1, total: assets.length });
        try {
          const uploadResult = await uploadSnap(
            userId,
            asset.uri,
            asset.mimeType ?? undefined,
            locationFromExif(asset.exif)
          );
          const snapId = uploadResult.snapId;
          uploadedSnapIds.push(snapId);
          if (uploadResult.needsExtraction) snapIdsNeedingExtraction.push(snapId);

          // A failed album link should not prevent the snap from being processed.
          if (targetAlbumId) {
            try {
              await addSnapToAlbum(snapId, targetAlbumId);
            } catch (e) {
              albumErrors.push(errorMessage(e));
            }
          }
        } catch (e) {
          uploadErrors.push(errorMessage(e));
        }
      }

      if (uploadedSnapIds.length) await loadSnaps();
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
    }

    if (!uploadedSnapIds.length) {
      showError('Upload failed', `None of the ${assets.length} photos could be uploaded.`);
      return;
    }

    // Mark every successful upload as processing before extraction starts in the background.
    const processingStartedAt = new Date().toISOString();
    const snapIdsToProcess = [...new Set(snapIdsNeedingExtraction)];
    const uploadedIds = new Set(snapIdsToProcess);
    if (snapIdsToProcess.length) {
      setSnaps((current) =>
      current.map((snap) =>
        uploadedIds.has(snap.id)
          ? { ...snap, extractionStatus: 'processing', updatedAt: processingStartedAt }
          : snap
      )
    );

    // Read all successful uploads independently so one extraction failure does not stop the batch.
    void Promise.allSettled(
      snapIdsToProcess.map((snapId) =>
        extractSnapDetails(snapId).catch((e) =>
          console.warn('Could not read snap details', errorMessage(e))
        )
      )
    ).then(() => loadSnaps());
    }

    if (uploadErrors.length || albumErrors.length) {
      const summary = [`${uploadedSnapIds.length} of ${assets.length} photos uploaded.`];
      if (uploadErrors.length) {
        summary.push(`${uploadErrors.length} photo${uploadErrors.length === 1 ? '' : 's'} failed to upload.`);
      }
      if (albumErrors.length) {
        summary.push(
          `${albumErrors.length} uploaded photo${albumErrors.length === 1 ? '' : 's'} could not be added to the selected album.`
        );
      }
      showError('Some photos could not be added', summary.join('\n'));
    }
  };

  const handleDelete = async (snap: Snap) => {
    const ok = await confirm('Delete snap?', 'This can’t be undone.', 'Delete');
    if (!ok) return;
    try {
      await deleteSnap(snap);
      setSnaps((current) => current.filter((s) => s.id !== snap.id));
    } catch (e) {
      showError('Could not delete snap', errorMessage(e));
    }
  };

  const handleSignOut = async () => {
    setIsSigningOut(true);
    const { error } = await supabase.auth.signOut();
    setIsSigningOut(false);
    if (error) showError('Sign out failed', error.message);
    // On success the root layout redirects back to the login screen.
  };

  const emptyState = currentAlbum ? (
    <ThemedView type="backgroundElement" style={styles.emptyState}>
      <ThemedText type="smallBold">No snaps in “{currentAlbum.name}” yet</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
        Photos you add while this album is selected go into it. You can also add existing snaps
        from their details screen.
      </ThemedText>
    </ThemedView>
  ) : (
    <ThemedView type="backgroundElement" style={styles.emptyState}>
      <ThemedText type="smallBold">No snaps yet</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
        Take or choose a photo to add your first snap.
      </ThemedText>
    </ThemedView>
  );

  const favouritesEmptyState = (
    <ThemedView type="backgroundElement" style={styles.emptyState}>
      <ThemedText type="smallBold">
        {currentAlbum ? `No favourites in “${currentAlbum.name}”` : 'No favourites yet'}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
        Tap the ☆ on any snap to add it to your favourites.
      </ThemedText>
    </ThemedView>
  );

  const chip = (key: string, label: string, selected: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.albumChip,
        {
          backgroundColor: selected ? theme.primary : theme.backgroundElement,
          opacity: pressed ? 0.7 : 1,
        },
      ]}>
      <ThemedText type="small" style={{ color: selected ? theme.onPrimary : theme.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );

  /** The table used by the List and Favourites views. */
  const renderList = (key: string, data: Snap[], empty: ReactElement) => (
    <FlatList
      key={key}
      data={data}
      keyExtractor={(item) => item.id}
      contentContainerStyle={!data.length && styles.centerFill}
      refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />}
      ListEmptyComponent={empty}
      stickyHeaderIndices={data.length ? [0] : undefined}
      ListHeaderComponent={
        data.length ? (
          <ThemedView style={[styles.listRow, styles.listHeader, { borderColor: theme.backgroundSelected }]}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.colName}>
              Company
            </ThemedText>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.colType}>
              Type
            </ThemedText>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.colPhone}>
              Phone
            </ThemedText>
            <ThemedView style={styles.colStar} />
            <ThemedView style={styles.chevron} />
          </ThemedView>
        ) : undefined
      }
      renderItem={({ item }) => {
        const reading = isExtractionRunning(item);
        return (
          <Pressable
            onPress={() => openSnap(item)}
            onLongPress={() => handleDelete(item)}
            delayLongPress={400}
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.companyName ?? 'snap'}`}
            style={({ pressed }) => [
              styles.listRow,
              { borderColor: theme.backgroundSelected },
              pressed && { backgroundColor: theme.backgroundElement },
            ]}>
            <ThemedView style={styles.colName}>
              <ThemedText
                type="small"
                themeColor={item.companyName ? 'text' : 'textSecondary'}
                numberOfLines={1}>
                {item.companyName ?? (reading ? 'Reading…' : 'Unknown company')}
              </ThemedText>
            </ThemedView>
            <ThemedText
              type="small"
              themeColor={item.companyType ? 'text' : 'textSecondary'}
              numberOfLines={1}
              style={styles.colType}>
              {item.companyType ?? '—'}
            </ThemedText>
            <ThemedText
              type="small"
              themeColor={item.companyPhone ? 'text' : 'textSecondary'}
              numberOfLines={1}
              style={styles.colPhone}>
              {item.companyPhone ?? '—'}
            </ThemedText>
            <FavouriteStar
              isFavourite={item.isFavourite}
              onToggle={() => toggleFavourite(item)}
              size={18}
              style={styles.colStar}
            />
            <ThemedText type="small" themeColor="textSecondary" style={styles.chevron}>
              ›
            </ThemedText>
          </Pressable>
        );
      }}
    />
  );

  const buttonStyle = (disabled: boolean) =>
    ({ pressed }: { pressed: boolean }) => [
      styles.button,
      { backgroundColor: theme.primary, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
    ];

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.header}>
          <ThemedView style={styles.headerText}>
            <ThemedText type="subtitle">Snaps</ThemedText>
            {!isLandscape && (
              <ThemedText type="small" themeColor="textSecondary">
                Signed in as {session?.user.email}
              </ThemedText>
            )}
          </ThemedView>
          <ThemedView style={styles.headerActions}>
            <Pressable onPress={() => router.push('/companies' as Href)} hitSlop={8}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                Companies
              </ThemedText>
            </Pressable>
            <Pressable onPress={handleSignOut} disabled={isSigningOut} hitSlop={8}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                {isSigningOut ? 'Signing out…' : 'Sign out'}
              </ThemedText>
            </Pressable>
          </ThemedView>
        </ThemedView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.albumBar}
          contentContainerStyle={styles.albumBarContent}>
          {chip('all', 'All snaps', !albumFilter, () => setAlbumFilter(null))}
          {albums.map((a) =>
            chip(a.id, `${a.name} · ${a.snapCount}`, a.id === albumFilter, () => setAlbumFilter(a.id))
          )}
          <Pressable
            onPress={() => router.push('/albums' as Href)}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.albumChip,
              styles.albumChipOutline,
              { borderColor: theme.backgroundSelected, opacity: pressed ? 0.7 : 1 },
            ]}>
            <ThemedText type="small" themeColor="textSecondary">
              {albums.length ? 'Manage albums' : '+ New album'}
            </ThemedText>
          </Pressable>
        </ScrollView>
        {currentAlbum?.description && (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {currentAlbum.description}
          </ThemedText>
        )}

        <ThemedView type="backgroundElement" style={styles.viewSwitch}>
          {VIEW_MODES.map((mode) => {
            const selected = viewMode === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => changeViewMode(mode)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  styles.viewSwitchOption,
                  selected && { backgroundColor: theme.primary },
                ]}>
                <ThemedText
                  type="smallBold"
                  themeColor={selected ? 'onPrimary' : 'textSecondary'}>
                  {VIEW_MODE_LABELS[mode]}
                </ThemedText>
              </Pressable>
            );
          })}
        </ThemedView>

        {isLoading ? (
          <ThemedView style={styles.centerFill}>
            <ActivityIndicator color={theme.textSecondary} />
          </ThemedView>
        ) : (
          viewMode === 'map' ? (
            <SnapsMap snaps={visibleSnaps} onOpenSnap={openSnap} />
          ) : viewMode === 'grid' ? (
            <FlatList
              // numColumns can't change on the fly, so remount when it does.
              key={`grid-${columns}`}
              data={visibleSnaps}
              keyExtractor={(item) => item.id}
              numColumns={columns}
              columnWrapperStyle={{ gap: GAP }}
              contentContainerStyle={[styles.grid, !visibleSnaps.length && styles.centerFill]}
              refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />}
              ListEmptyComponent={emptyState}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => openSnap(item)}
                  onLongPress={() => handleDelete(item)}
                  delayLongPress={400}>
                  <Image
                    source={item.url ? { uri: item.url } : undefined}
                    style={[
                      styles.tile,
                      { width: tileSize, height: tileSize, backgroundColor: theme.backgroundElement },
                    ]}
                    contentFit="cover"
                    transition={150}
                    recyclingKey={item.id}
                  />
                  <FavouriteStar
                    isFavourite={item.isFavourite}
                    onToggle={() => toggleFavourite(item)}
                    size={20}
                    onImage
                    style={styles.tileStar}
                  />
                  {isExtractionRunning(item) && (
                    <ThemedView style={styles.tileBadge}>
                      <ActivityIndicator size="small" color="#ffffff" />
                      <ThemedText type="small" style={styles.tileBadgeText}>
                        Reading…
                      </ThemedText>
                    </ThemedView>
                  )}
                  {(item.extractionStatus === 'failed' || isExtractionStuck(item)) && (
                    <ThemedView style={styles.tileBadge}>
                      <ThemedText type="small" style={styles.tileBadgeText}>
                        Couldn’t read
                      </ThemedText>
                    </ThemedView>
                  )}
                  {item.extractionStatus === 'done' && (item.companyName || item.companyType) && (
                    <ThemedView style={[styles.tileBadge, styles.tileBadgeColumn]}>
                      {item.companyName && (
                        <ThemedText type="small" style={styles.tileBadgeText} numberOfLines={1}>
                          {item.companyName}
                        </ThemedText>
                      )}
                      {item.companyType && (
                        <ThemedText type="small" style={styles.tileBadgeSubtext} numberOfLines={1}>
                          {item.companyType}
                        </ThemedText>
                      )}
                    </ThemedView>
                  )}
                </Pressable>
              )}
            />
          ) : (
            viewMode === 'favourites' ? (
              renderList('favourites', favouriteSnaps, favouritesEmptyState)
            ) : (
              renderList('list', visibleSnaps, emptyState)
            )
          )
        )}

        {!isLandscape &&
          !!(viewMode === 'favourites' ? favouriteSnaps : visibleSnaps).length &&
          viewMode !== 'map' && (
          <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
            {viewMode === 'grid' ? 'Tap a snap' : 'Tap a row'} to see its details, ☆ to favourite.
            Press and hold to delete.
          </ThemedText>
        )}

        <ThemedView style={styles.actions}>
          {Platform.OS !== 'web' && (
            <Pressable
              style={({ pressed }) => [{ flex: 1 }, ...buttonStyle(isUploading)({ pressed })]}
              onPress={() => addSnap('camera')}
              disabled={isUploading}>
              <ThemedText style={[styles.buttonText, { color: theme.onPrimary }]}>
                Take photo
              </ThemedText>
            </Pressable>
          )}
          <Pressable
            style={({ pressed }) => [{ flex: 1 }, ...buttonStyle(isUploading)({ pressed })]}
            onPress={() => addSnap('library')}
            disabled={isUploading}>
            {isUploading ? (
              <>
                <ActivityIndicator color={theme.onPrimary} />
                <ThemedText style={[styles.buttonText, { color: theme.onPrimary }]}>
                  {uploadProgress
                    ? `Uploading ${uploadProgress.current} of ${uploadProgress.total}…`
                    : 'Uploading…'}
                </ThemedText>
              </>
            ) : (
              <ThemedText style={[styles.buttonText, { color: theme.onPrimary }]}>
                Choose photos
              </ThemedText>
            )}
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
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.three,
    gap: Spacing.three,
  },
  header: {
    paddingTop: Spacing.four,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  headerText: {
    flex: 1,
    gap: Spacing.one,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  albumBar: {
    flexGrow: 0,
    marginHorizontal: -Spacing.four,
  },
  albumBarContent: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  albumChip: {
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + Spacing.half,
  },
  albumChipOutline: {
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  viewSwitch: {
    flexDirection: 'row',
    alignSelf: 'flex-start',
    borderRadius: 12,
    padding: Spacing.half,
  },
  viewSwitchOption: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + Spacing.half,
    borderRadius: 10,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.one,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  listHeader: {
    paddingVertical: Spacing.two,
  },
  colName: {
    flex: 2,
  },
  colType: {
    flex: 1.3,
  },
  colPhone: {
    flex: 1.5,
  },
  colStar: {
    width: 28,
    alignItems: 'center',
  },
  tileStar: {
    position: 'absolute',
    top: Spacing.one,
    right: Spacing.one,
  },
  chevron: {
    width: Spacing.three,
    textAlign: 'right',
  },
  grid: {
    gap: GAP,
  },
  tile: {
    borderRadius: Spacing.one,
  },
  tileBadge: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    backgroundColor: 'rgba(31, 12, 14, 0.66)',
    borderBottomLeftRadius: Spacing.one,
    borderBottomRightRadius: Spacing.one,
  },
  tileBadgeText: {
    color: '#ffffff',
    flexShrink: 1,
  },
  tileBadgeColumn: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 0,
  },
  tileBadgeSubtext: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 11,
    lineHeight: 14,
  },
  centerFill: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.four,
    padding: Spacing.five,
  },
  centered: {
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  button: {
    borderRadius: 12,
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  buttonText: {
    fontWeight: '600',
  },
});
