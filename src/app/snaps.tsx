import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  TextInput
} from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountButton } from '@/components/account-button';
import { FavouriteStar } from '@/components/favourite-star';
import { SnapitBrand } from '@/components/snapit-brand';
import { SnapsMap } from '@/components/snaps-map';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TradeImage } from '@/components/trade-image';
import { FontFamily, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addSnapToAlbum, listAlbumCompanies, listAlbums, listAlbumSnapIds, type Album } from '@/lib/albums';
import { useSession } from '@/lib/auth-context';
import { listMySnapCompanies, type Company } from '@/lib/companies';
import { locationFromExif } from '@/lib/photo-location';
import {
  deleteSnap,
  extractSnapDetails,
  isExtractionRunning,
  listSnaps,
  setFavourite,
  uploadSnap,
  type Snap,
} from '@/lib/snaps';

const MAX_BATCH_SIZE = 5;
const NEW_SNAP_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

type DirectoryTab = 'directory' | 'favourites' | 'map';
type FilterMenu = 'trade' | 'album' | 'sort' | null;
type SortOrder = 'date-desc' | 'date-asc' | 'title-asc' | 'title-desc';
type SnapSection = { title: string; data: Snap[] };

const SORT_OPTIONS: { value: SortOrder; label: string }[] = [
  { value: 'title-asc', label: 'Title A–Z' },
  { value: 'title-desc', label: 'Title Z–A' },
  { value: 'date-desc', label: 'Date newest first' },
  { value: 'date-asc', label: 'Date oldest first' },
];

const SORT_LABELS = Object.fromEntries(SORT_OPTIONS.map((option) => [option.value, option.label])) as Record<SortOrder, string>;

/** Turns any thrown value into readable text for the user. */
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

function openSnap(snap: Snap) {
  router.push(`/snap/${snap.id}` as Href);
}

function sectionTitle(snap: Snap, company?: Company) {
  const first = (snap.companyName ?? company?.displayName)?.trim().charAt(0).toUpperCase() ?? '';
  return /^[A-Z]$/.test(first) ? first : '#';
}

function snapSearchText(snap: Snap, company?: Company) {
  return [
    snap.companyName,
    snap.companyType,
    snap.companyPhone,
    snap.companyEmail,
    snap.companyWebsite,
    snap.description,
    snap.notes,
    company?.displayName,
    company?.companyType,
    company?.phone,
    company?.email,
    company?.website,
    company?.description,
    snap.location ? 'located' : 'area not set',
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase();
}

function displayCompanyName(snap: Snap, company?: Company) {
  if (snap.companyName) return snap.companyName;
  if (company?.displayName) return company.displayName;
  return isExtractionRunning(snap) ? 'Reading…' : 'Unknown company';
}

function isNewSnap(snap: Pick<Snap, 'uploadedAt'>) {
  const age = Date.now() - new Date(snap.uploadedAt).getTime();
  return age >= 0 && age < NEW_SNAP_WINDOW_MS;
}

function SnapRow({
  snap,
  company,
  onOpen,
  onToggleFavourite,
  onCall,
  onDelete,
  showBottomBorder,
}: {
  snap: Snap;
  company?: Company;
  onOpen: () => void;
  onToggleFavourite: () => void;
  onCall: () => void;
  onDelete: () => void;
  showBottomBorder: boolean;
}) {
  const theme = useTheme();
  const phone = snap.companyPhone?.trim() || company?.phone?.trim();
  const companyName = displayCompanyName(snap, company);
  const companyType = snap.companyType || company?.companyType;

  const row = (
    <Pressable
      onPress={onOpen}
      onLongPress={onDelete}
      delayLongPress={400}
      accessibilityRole="button"
      accessibilityLabel={`Open ${companyName}`}
      style={[
        styles.snapRow,
        {
          backgroundColor: '#FFFFFF',
          borderBottomColor: theme.highlight,
          borderBottomWidth: showBottomBorder ? StyleSheet.hairlineWidth : 0,
        },
      ]}>
      <TradeImage trade={companyType} size={42} style={styles.snapAvatar} />

      <ThemedView style={[styles.snapDetails, { backgroundColor: 'transparent' }]}>
        <ThemedView style={styles.titleRow}>
          <ThemedText type="smallBold" numberOfLines={1} style={[styles.titleText, { color: theme.highlight }]}>
            {companyName}
          </ThemedText>
        </ThemedView>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {companyType || 'Trade not set'}
        </ThemedText>
      </ThemedView>

      {isNewSnap(snap) && (
        <ThemedView style={[styles.newPill, { backgroundColor: theme.accentSoft }]}>
          <ThemedText type="smallBold" style={{ color: theme.highlight }}>
            new
          </ThemedText>
        </ThemedView>
      )}

      <FavouriteStar
        isFavourite={snap.isFavourite}
        onToggle={onToggleFavourite}
        size={27}
        useIdleImage
        style={styles.rowStar}
      />
      <Pressable
        onPress={onCall}
        disabled={!phone}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={phone ? `Call ${companyName}` : 'No phone number available'}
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

  if (Platform.OS === 'web') return row;

  return (
    <Swipeable
      renderRightActions={() => (
        <Pressable
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${companyName}`}
          style={({ pressed }) => [styles.swipeDeleteAction, { opacity: pressed ? 0.75 : 1 }]}>
          <SymbolView name={{ ios: 'trash', android: 'delete', web: 'delete' }} size={22} tintColor="#FFFFFF" />
        </Pressable>
      )}
      overshootRight={false}
      rightThreshold={40}>
      {row}
    </Swipeable>
  );
}

function CompanyRow({ company }: { company: Company }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={() => router.push(`/company/${company.id}` as Href)}
      accessibilityRole="button"
      accessibilityLabel={`Open company ${company.displayName}`}
      style={({ pressed }) => [styles.companyRow, pressed && { backgroundColor: theme.backgroundElement }]}>
      <TradeImage trade={company.companyType} size={56} style={styles.avatar} />
      <ThemedView style={styles.snapDetails}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {company.displayName}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {company.companyType || 'Trade not set'}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {company.phone || company.email || 'Shared company details'}
        </ThemedText>
      </ThemedView>
      <ThemedText type="small" themeColor="accent">›</ThemedText>
    </Pressable>
  );
}

export default function SnapsScreen() {
  const theme = useTheme();
  const { session } = useSession();
  const userId = session?.user.id;
  const { album: albumParam, view: viewParam, add: addParam } = useLocalSearchParams<{ album?: string; view?: string; add?: string }>();

  const [snaps, setSnaps] = useState<Snap[]>([]);
  const [linkedCompanies, setLinkedCompanies] = useState<Map<string, Company>>(new Map());
  const [albums, setAlbums] = useState<Album[]>([]);
  const [albumFilter, setAlbumFilter] = useState<string | null>(albumParam ?? null);
  const [albumSnapIds, setAlbumSnapIds] = useState<Set<string> | null>(null);
  const [albumCompanies, setAlbumCompanies] = useState<Company[]>([]);
  const [query, setQuery] = useState('');
  const [tradeFilter, setTradeFilter] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<SortOrder>('title-asc');
  const [filterMenu, setFilterMenu] = useState<FilterMenu>(null);
  const [activeTab, setActiveTab] = useState<DirectoryTab>(() =>
    viewParam === 'favourites' ? 'favourites' : viewParam === 'map' ? 'map' : 'directory'
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const addParamHandled = useRef(false);

  useEffect(() => {
    if (albumParam) {
      // Keep deep links in sync without replacing the user's chip selection.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAlbumFilter(albumParam);
    }
    if (viewParam === 'favourites' || viewParam === 'map') {
      setActiveTab(viewParam);
    }
  }, [albumParam, viewParam]);

  const loadSnaps = useCallback(async () => {
    try {
      const [allSnaps, allAlbums, inAlbum] = await Promise.all([
        listSnaps(),
        listAlbums(),
        albumFilter ? listAlbumSnapIds(albumFilter) : Promise.resolve(null),
      ]);
      let albumCompaniesForFilter: Company[] = [];
      if (albumFilter) {
        try {
          albumCompaniesForFilter = await listAlbumCompanies(albumFilter);
        } catch (e) {
          console.warn('Could not load companies associated with album', errorMessage(e));
        }
      }
      let companyLinks: { snapId: string; company: Company }[] = [];
      try {
        companyLinks = await listMySnapCompanies(allSnaps.map((snap) => snap.id));
      } catch (e) {
        // Shared-company metadata is optional for older databases; private snaps still load.
        console.warn('Could not load linked company metadata', errorMessage(e));
      }
      setSnaps(allSnaps);
      setLinkedCompanies(new Map(companyLinks.map(({ snapId, company }) => [snapId, company])));
      setAlbums(allAlbums);
      setAlbumSnapIds(inAlbum ? new Set(inAlbum) : null);
      setAlbumCompanies(albumCompaniesForFilter);
      if (albumFilter && !allAlbums.some((album) => album.id === albumFilter)) setAlbumFilter(null);
    } catch (e) {
      showError('Could not load snaps', errorMessage(e));
    }
  }, [albumFilter]);

  const currentAlbum = albums.find((album) => album.id === albumFilter) ?? null;

  const toggleFavourite = async (snap: Snap) => {
    const next = !snap.isFavourite;
    const apply = (value: boolean) =>
      setSnaps((current) => current.map((item) => (item.id === snap.id ? { ...item, isFavourite: value } : item)));
    apply(next);
    try {
      await setFavourite(snap.id, next);
    } catch (e) {
      apply(!next);
      showError('Could not update favourite', errorMessage(e));
    }
  };

  const tradeOptions = useMemo(
    () =>
      Array.from(
        new Set(
          snaps
            .map((snap) => snap.companyType?.trim() || linkedCompanies.get(snap.id)?.companyType?.trim())
            .filter((trade): trade is string => !!trade)
        )
      ).sort((a, b) => a.localeCompare(b)),
    [linkedCompanies, snaps]
  );

  const filteredSnaps = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const filtered = snaps
      .filter((snap) => !albumSnapIds || albumSnapIds.has(snap.id))
      .filter((snap) => !normalizedQuery || snapSearchText(snap, linkedCompanies.get(snap.id)).includes(normalizedQuery))
      .filter(
        (snap) =>
          !tradeFilter ||
          (snap.companyType?.trim() || linkedCompanies.get(snap.id)?.companyType?.trim()) === tradeFilter
      )
      .filter((snap) => activeTab !== 'favourites' || snap.isFavourite)
      .slice();

    filtered.sort((a, b) => {
      if (sortOrder === 'date-desc' || sortOrder === 'date-asc') {
        const first = new Date(a.uploadedAt).getTime();
        const second = new Date(b.uploadedAt).getTime();
        return sortOrder === 'date-desc' ? second - first : first - second;
      }

      const first = displayCompanyName(a, linkedCompanies.get(a.id)).toLocaleLowerCase();
      const second = displayCompanyName(b, linkedCompanies.get(b.id)).toLocaleLowerCase();
      return sortOrder === 'title-asc' ? first.localeCompare(second) : second.localeCompare(first);
    });
    return filtered;
  }, [activeTab, albumSnapIds, linkedCompanies, query, snaps, sortOrder, tradeFilter]);

  const sections = useMemo<SnapSection[]>(() => {
    if (sortOrder === 'date-desc' || sortOrder === 'date-asc') {
      return filteredSnaps.length ? [{ title: '', data: filteredSnaps }] : [];
    }

    if (activeTab === 'directory') {
      if (!filteredSnaps.length) return [];

      const recentIds = new Set(
        [...filteredSnaps]
          .sort((first, second) => new Date(second.uploadedAt).getTime() - new Date(first.uploadedAt).getTime())
          .slice(0, 3)
          .map((snap) => snap.id)
      );
      const recent = filteredSnaps.filter((snap) => recentIds.has(snap.id));
      const contacts = filteredSnaps.filter((snap) => !recentIds.has(snap.id));
      if (!contacts.length) return [{ title: 'Recently added', data: recent }];

      const contactsByLetter = new Map<string, Snap[]>();
      for (const snap of contacts) {
        const letter = sectionTitle(snap, linkedCompanies.get(snap.id));
        const group = contactsByLetter.get(letter) ?? [];
        group.push(snap);
        contactsByLetter.set(letter, group);
      }

      return [
        { title: 'Recently added', data: recent },
        { title: 'Contacts', data: [] },
        ...[...contactsByLetter.entries()]
          .sort(([first], [second]) => {
            if (first === '#') return 1;
            if (second === '#') return -1;
            const comparison = first.localeCompare(second);
            return sortOrder === 'title-desc' ? -comparison : comparison;
          })
          .map(([title, data]) => ({ title, data })),
      ];
    }

    const grouped = new Map<string, Snap[]>();
    for (const snap of filteredSnaps) {
      const title = sectionTitle(snap, linkedCompanies.get(snap.id));
      const group = grouped.get(title) ?? [];
      group.push(snap);
      grouped.set(title, group);
    }
    return [...grouped.entries()]
      .sort(([first], [second]) => {
        if (first === '#') return 1;
        if (second === '#') return -1;
        const comparison = first.localeCompare(second);
        return sortOrder === 'title-asc' ? comparison : -comparison;
      })
      .map(([title, data]) => ({ title, data }));
  }, [activeTab, filteredSnaps, linkedCompanies, sortOrder]);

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
      exif: true,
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

    const assets = result.assets.slice(0, MAX_BATCH_SIZE);
    const targetAlbumId = albumFilter;
    const uploadedSnapIds: string[] = [];
    const snapIdsNeedingExtraction: string[] = [];
    const uploadErrors: string[] = [];
    const albumErrors: string[] = [];

    setIsUploading(true);
    try {
      for (const asset of assets) {
        try {
          const uploadResult = await uploadSnap(
            userId,
            asset.uri,
            asset.mimeType ?? undefined,
            locationFromExif(asset.exif)
          );
          uploadedSnapIds.push(uploadResult.snapId);
          if (uploadResult.needsExtraction) snapIdsNeedingExtraction.push(uploadResult.snapId);

          if (targetAlbumId) {
            try {
              await addSnapToAlbum(uploadResult.snapId, targetAlbumId);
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
    }

    if (!uploadedSnapIds.length) {
      showError('Upload failed', `None of the ${assets.length} photos could be uploaded.`);
      return;
    }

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
    }

    void Promise.allSettled(
      snapIdsToProcess.map((snapId) =>
        extractSnapDetails(snapId).catch((e) => console.warn('Could not read snap details', errorMessage(e)))
      )
    ).then(() => loadSnaps());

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
      setSnaps((current) => current.filter((item) => item.id !== snap.id));
    } catch (e) {
      showError('Could not delete snap', errorMessage(e));
    }
  };

  const handleCall = async (snap: Snap) => {
    if (!snap.companyPhone) return;
    try {
      await Linking.openURL(`tel:${snap.companyPhone}`);
    } catch (e) {
      showError('Could not start call', errorMessage(e));
    }
  };

  const openAddMenu = () => {
    if (Platform.OS === 'web') {
      void addSnap('library');
      return;
    }

    Alert.alert('Add snap', 'Take a new photo or choose an existing one.', [
      { text: 'Take photo', onPress: () => void addSnap('camera') },
      { text: 'Choose from library', onPress: () => void addSnap('library') },
      { text: 'Add manually', onPress: () => router.push('/snap/new') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  useEffect(() => {
    if (addParam !== '1' || isLoading || addParamHandled.current) return;
    addParamHandled.current = true;
    const timer = setTimeout(openAddMenu, 0);
    return () => clearTimeout(timer);
    // openAddMenu intentionally uses the current screen's upload handler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addParam, isLoading]);

  const emptyState = (
    <ThemedView style={[styles.emptyState, activeTab === 'favourites' && styles.favouritesEmptyState]}>
      <ThemedText
        type="smallBold"
        style={[
          styles.emptyTitle,
          activeTab === 'favourites'
            ? styles.favouritesText
            : activeTab === 'directory'
              ? styles.snapsText
              : null,
          { color: theme.text },
        ]}>
        {activeTab === 'favourites'
          ? currentAlbum
            ? `No favourites in “${currentAlbum.name}”`
            : 'No favourites yet'
          : currentAlbum
            ? albumCompanies.length
              ? `No private snaps in “${currentAlbum.name}”`
              : `No snaps in “${currentAlbum.name}” yet`
            : query.trim() || tradeFilter
              ? 'No matches'
              : 'No snaps yet'}
      </ThemedText>
      <ThemedText
        type="small"
        style={[
          styles.centered,
          styles.emptyDescription,
          activeTab === 'favourites'
            ? styles.favouritesText
            : activeTab === 'directory'
              ? styles.snapsText
              : null,
          { color: theme.textSecondary },
        ]}>
        {activeTab === 'favourites'
          ? 'Tap the star on any snap to add it to your favourites.'
          : currentAlbum && albumCompanies.length
            ? 'Associated companies are shown above.'
            : query.trim() || tradeFilter
              ? 'Try changing your search or filters.'
              : 'Take or choose a photo to add your first snap.'}
      </ThemedText>
      {(activeTab === 'favourites' || activeTab === 'directory') && (
        <Image
          source={
            activeTab === 'favourites'
              ? require('@/assets/images/favourites-bg-transparent.png')
              : require('@/assets/images/snaps-bg-transparent.png')
          }
          contentFit="contain"
          style={styles.emptyImage}
        />
      )}
    </ThemedView>
  );

  const filterButton = (label: string, selected: boolean, onPress: () => void) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.filterButton, { opacity: pressed ? 0.65 : 1 }]}>
      <ThemedText numberOfLines={1} style={styles.filterLabel}>
        {label}
      </ThemedText>
      <ThemedText style={styles.filterChevron}>⌄</ThemedText>
    </Pressable>
  );

  const closeMenu = () => setFilterMenu(null);

  const menuOptions =
    filterMenu === 'trade'
      ? ['All trades', ...tradeOptions]
      : filterMenu === 'album'
        ? ['All albums', ...albums.map((album) => album.name)]
        : SORT_OPTIONS.map((option) => option.label);

  const pageTitle = activeTab === 'favourites' ? 'Favourites' : activeTab === 'map' ? 'Locations' : 'Snaps';

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.header}>
          <SnapitBrand title={pageTitle} onPress={() => router.replace('/snaps')} />
          <AccountButton />
        </ThemedView>

        <ThemedView style={styles.searchRow}>
          <ThemedView style={[styles.searchBox, { backgroundColor: theme.backgroundElement }]}>
            <ThemedText style={styles.searchIcon} themeColor="textSecondary">
              ⌕
            </ThemedText>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search company or trade..."
              placeholderTextColor={theme.textSecondary}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.searchInput, { color: theme.text }]}
            />
          </ThemedView>
          <Pressable
            onPress={openAddMenu}
            disabled={isUploading}
            accessibilityRole="button"
            accessibilityLabel="Add snap: take a photo or choose from the photo library"
            style={({ pressed }) => [
              styles.searchCameraButton,
              { backgroundColor: theme.highlight, opacity: isUploading ? 0.45 : pressed ? 0.7 : 1 },
            ]}>
            <Image
              source={require('@/assets/images/tabIcons/camera.png')}
              contentFit="contain"
              style={[styles.cameraButtonImage, { tintColor: theme.onPrimaryIcon }]}
            />
          </Pressable>
        </ThemedView>

        <ThemedView style={styles.filterRow}>
          {filterButton(tradeFilter ?? 'All trades', filterMenu === 'trade' || !!tradeFilter, () =>
            setFilterMenu(filterMenu === 'trade' ? null : 'trade')
          )}
          {filterButton(currentAlbum?.name ?? 'All albums', filterMenu === 'album' || !!albumFilter, () =>
            setFilterMenu(filterMenu === 'album' ? null : 'album')
          )}
          {filterButton(SORT_LABELS[sortOrder], filterMenu === 'sort', () =>
            setFilterMenu(filterMenu === 'sort' ? null : 'sort')
          )}
        </ThemedView>

        {filterMenu && (
          <ThemedView type="backgroundElement" style={styles.filterMenu}>
            {menuOptions.map((option) => {
              const selected =
                filterMenu === 'trade'
                  ? (tradeFilter ?? 'All trades') === option
                  : filterMenu === 'album'
                    ? (currentAlbum?.name ?? 'All albums') === option
                    : SORT_LABELS[sortOrder] === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => {
                    if (filterMenu === 'trade') setTradeFilter(option === 'All trades' ? null : option);
                    if (filterMenu === 'album') {
                      setAlbumFilter(albums.find((album) => album.name === option)?.id ?? null);
                    }
                    if (filterMenu === 'sort') {
                      const selectedSort = SORT_OPTIONS.find((sort) => sort.label === option);
                      if (selectedSort) setSortOrder(selectedSort.value);
                    }
                    closeMenu();
                  }}
                  style={({ pressed }) => [styles.filterOption, pressed && { backgroundColor: theme.backgroundSelected }]}>
                  <ThemedText type={selected ? 'smallBold' : 'small'}>{option}</ThemedText>
                  {selected && <ThemedText style={{ color: theme.highlight }}>✓</ThemedText>}
                </Pressable>
              );
            })}
          </ThemedView>
        )}

        {currentAlbum && albumCompanies.length > 0 && (
          <ThemedView type="backgroundElement" style={styles.companySearchResults}>
            <ThemedView style={styles.companyResultsHeading}>
              <ThemedText type="smallBold">Companies in album</ThemedText>
            </ThemedView>
            {albumCompanies.map((company) => <CompanyRow key={company.id} company={company} />)}
          </ThemedView>
        )}

        {isLoading ? (
          <ThemedView style={styles.centerFill}>
            <ActivityIndicator color={theme.textSecondary} />
          </ThemedView>
        ) : activeTab === 'map' ? (
          <ThemedView style={styles.mapContainer}>
            <SnapsMap snaps={filteredSnaps} onOpenSnap={openSnap} />
          </ThemedView>
        ) : (
          <SectionList
            sections={sections}
            keyExtractor={(item) => item.id}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />}
            stickySectionHeadersEnabled={false}
            ListEmptyComponent={emptyState}
            renderSectionHeader={({ section }) =>
              section.title ? (
                <ThemedView type="backgroundElement" style={styles.sectionHeader}>
                  <ThemedText type="smallBold">{section.title}</ThemedText>
                </ThemedView>
              ) : null
            }
            renderItem={({ item, index, section }) => (
              <SnapRow
                snap={item}
                company={linkedCompanies.get(item.id)}
                onOpen={() => openSnap(item)}
                onToggleFavourite={() => void toggleFavourite(item)}
                onCall={() => void handleCall(item)}
                onDelete={() => void handleDelete(item)}
                showBottomBorder={index < section.data.length - 1}
              />
            )}
          />
        )}

        <ThemedView style={styles.bottomBar}>
          <BottomTab
            iconSource={require('@/assets/images/tabIcons/list.png')}
            label="Contacts"
            selected={activeTab === 'directory'}
            onPress={() => setActiveTab('directory')}
          />
          <BottomTab
            iconSource={require('@/assets/images/tabIcons/favourites.png')}
            label="Favourites"
            selected={activeTab === 'favourites'}
            onPress={() => setActiveTab('favourites')}
          />
          <BottomTab
            iconSource={require('@/assets/images/tabIcons/albums.png')}
            label="Albums"
            selected={false}
            onPress={() => router.push('/albums' as Href)}
          />
          <Pressable
            onPress={openAddMenu}
            disabled={isUploading}
            accessibilityRole="button"
            accessibilityLabel="Take snap"
            style={({ pressed }) => [
              styles.bottomTab,
              { opacity: isUploading ? 0.45 : pressed ? 0.7 : 1 },
            ]}>
            <Image
              source={require('@/assets/images/tabIcons/camera.png')}
              contentFit="contain"
              style={[styles.scanIconImage, { tintColor: theme.highlight }]}
            />
            <ThemedText type="small" style={[styles.footerTabLabel, { color: theme.textSecondary }]}>Add Snap</ThemedText>
          </Pressable>
        </ThemedView>
      </SafeAreaView>
    </ThemedView>
  );
}

function BottomTab({
  icon,
  iconSource,
  label,
  selected,
  onPress,
}: {
  icon?: string;
  iconSource?: number;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.bottomTab,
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
      {iconSource ? (
        <Image
          source={iconSource}
          contentFit="contain"
          style={styles.bottomTabImage}
        />
      ) : (
        <ThemedText
          style={[styles.bottomTabIcon, { color: selected ? theme.text : theme.textSecondary }]}>
          {icon}
        </ThemedText>
      )}
      <ThemedText type="small" style={[styles.footerTabLabel, { color: selected ? theme.text : theme.textSecondary }]}>
        {label}
      </ThemedText>
    </Pressable>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.one,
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
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.four,
  },
  searchBox: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
  },
  searchCameraButton: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraButtonImage: {
    width: 28,
    height: 28,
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
  filterRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginTop: Spacing.two + Spacing.one,
  },
  filterButton: {
    flex: 1,
    height: 43,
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
    fontSize: 15,
  },
  filterChevron: {
    fontSize: 23,
    lineHeight: 18,
    marginLeft: Spacing.one,
  },
  filterMenu: {
    borderRadius: 10,
    marginTop: Spacing.one,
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
    marginTop: Spacing.two,
  },
  companySearchResults: {
    borderRadius: 12,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    marginBottom: Spacing.two,
  },
  companyResultsHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.one,
    paddingBottom: Spacing.one,
  },
  companyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E8E0DB',
  },
  companyResultsEmpty: {
    paddingHorizontal: Spacing.one,
    paddingVertical: Spacing.one,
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
  snapRow: {
    width: '100%',
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E8E0DB',
  },
  snapAvatar: {
    marginLeft: 6,
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  titleText: { flex: 1, minWidth: 0 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    minWidth: 0,
    backgroundColor: 'transparent',
  },
  newPill: {
    alignSelf: 'center',
    borderRadius: 999,
    paddingHorizontal: Spacing.one,
    paddingVertical: 1,
  },
  snapDetails: {
    flex: 1,
    minWidth: 0,
    gap: 0,
  },
  rowStar: {
    width: 31,
  },
  swipeDeleteAction: {
    width: 56,
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    backgroundColor: '#B3261E',
  },
  callButton: {
    marginRight: 5,
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerFill: {
    flex: 1,
    justifyContent: 'center',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    minHeight: 220,
    borderRadius: Spacing.four,
    padding: Spacing.five,
    marginTop: Spacing.four,
    overflow: 'hidden',
  },
  favouritesEmptyState: {
    justifyContent: 'flex-start',
    paddingTop: Spacing.four,
  },
  emptyImage: {
    width: 390,
    height: 286,
    marginTop: Spacing.two,
  },
  snapsText: {
    transform: [{ translateY: -36 }],
  },
  favouritesText: {
    transform: [{ translateY: -27 }],
  },
  emptyTitle: {
    textAlign: 'center',
  },
  emptyDescription: {},
  centered: {
    textAlign: 'center',
  },
  mapContainer: {
    flex: 1,
    marginTop: Spacing.two,
  },
  bottomBar: {
    height: 74,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2DAD5',
    marginTop: Spacing.one,
    paddingBottom: Spacing.one,
  },
  bottomTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0,
  },
  footerTabLabel: {
    marginTop: 2,
    textAlign: 'center',
  },
  bottomTabIcon: {
    fontSize: 29,
    lineHeight: 31,
  },
  bottomTabImage: {
    width: 29,
    height: 29,
  },
  scanIconImage: {
    width: 29,
    height: 29,
  },
});
