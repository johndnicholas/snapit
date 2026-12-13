import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Linking,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    SectionList,
    StyleSheet,
    TextInput
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FavouriteStar } from '@/components/favourite-star';
import { SnapsMap } from '@/components/snaps-map';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FontFamily, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addSnapToAlbum, listAlbums, listAlbumSnapIds, type Album } from '@/lib/albums';
import { useSession } from '@/lib/auth-context';
import { listMySnapCompanies, searchCompanies, type Company } from '@/lib/companies';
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
import { supabase } from '@/lib/supabase';

const MAX_BATCH_SIZE = 5;
const AVATAR_COLORS = ['#F7D0BD', '#CDE4D0', '#F6E2B8', '#C9E1F0', '#DEC9EA', '#F3C5CE'];

type DirectoryTab = 'directory' | 'favourites' | 'map';
type FilterMenu = 'trade' | 'area' | 'sort' | null;
type SnapSection = { title: string; data: Snap[] };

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

function companyInitials(name: string | null) {
  const words = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (!words.length) return '?';
  if (words.length > 1) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return words[0].slice(0, 2).toUpperCase();
}

function avatarColor(name: string | null) {
  const value = name ?? '?';
  const score = [...value].reduce((total, character) => total + character.charCodeAt(0), 0);
  return AVATAR_COLORS[score % AVATAR_COLORS.length];
}

function sectionTitle(snap: Snap, company?: Company) {
  const first = (company?.displayName ?? snap.companyName)?.trim().charAt(0).toUpperCase() ?? '';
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
  if (company?.displayName) return company.displayName;
  if (snap.companyName) return snap.companyName;
  return isExtractionRunning(snap) ? 'Reading…' : 'Unknown company';
}

function SnapRow({
  snap,
  company,
  onOpen,
  onToggleFavourite,
  onCall,
  onDelete,
}: {
  snap: Snap;
  company?: Company;
  onOpen: () => void;
  onToggleFavourite: () => void;
  onCall: () => void;
  onDelete: () => void;
}) {
  const theme = useTheme();
  const phone = snap.companyPhone?.trim() || company?.phone?.trim();
  const companyName = displayCompanyName(snap, company);
  const companyType = snap.companyType || company?.companyType;
  const area = snap.location ? 'Located' : 'Area not set';

  return (
    <Pressable
      onPress={onOpen}
      onLongPress={onDelete}
      delayLongPress={400}
      accessibilityRole="button"
      accessibilityLabel={`Open ${companyName}`}
      style={({ pressed }) => [styles.snapRow, pressed && { backgroundColor: theme.backgroundElement }]}>
      <ThemedView style={[styles.avatar, { backgroundColor: avatarColor(companyName) }]}>
        <ThemedText style={styles.avatarText}>{companyInitials(companyName)}</ThemedText>
      </ThemedView>

      <ThemedView style={styles.snapDetails}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {companyName}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {[companyType || 'Trade not set', area].join(' · ')}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {phone || 'No phone number'}
        </ThemedText>
      </ThemedView>

      <FavouriteStar isFavourite={snap.isFavourite} onToggle={onToggleFavourite} size={27} style={styles.rowStar} />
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
        <ThemedText style={[styles.callIcon, { color: theme.highlight }]}>☎</ThemedText>
      </Pressable>
    </Pressable>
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
      <ThemedView style={[styles.avatar, { backgroundColor: avatarColor(company.displayName) }]}>
        <ThemedText style={styles.avatarText}>{companyInitials(company.displayName)}</ThemedText>
      </ThemedView>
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
  const { album: albumParam } = useLocalSearchParams<{ album?: string }>();

  const [snaps, setSnaps] = useState<Snap[]>([]);
  const [linkedCompanies, setLinkedCompanies] = useState<Map<string, Company>>(new Map());
  const [albums, setAlbums] = useState<Album[]>([]);
  const [albumFilter, setAlbumFilter] = useState<string | null>(albumParam ?? null);
  const [albumSnapIds, setAlbumSnapIds] = useState<Set<string> | null>(null);
  const [query, setQuery] = useState('');
  const [companyResults, setCompanyResults] = useState<Company[]>([]);
  const [isSearchingCompanies, setIsSearchingCompanies] = useState(false);
  const [companySearchError, setCompanySearchError] = useState<string | null>(null);
  const [tradeFilter, setTradeFilter] = useState<string | null>(null);
  const [locationOnly, setLocationOnly] = useState(false);
  const [sortAscending, setSortAscending] = useState(true);
  const [filterMenu, setFilterMenu] = useState<FilterMenu>(null);
  const [activeTab, setActiveTab] = useState<DirectoryTab>('directory');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);

  useEffect(() => {
    if (albumParam) {
      // Keep deep links in sync without replacing the user's chip selection.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAlbumFilter(albumParam);
    }
  }, [albumParam]);

  useEffect(() => {
    const search = query.trim();
    if (search.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCompanyResults([]);
      setCompanySearchError(null);
      setIsSearchingCompanies(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearchingCompanies(true);
      setCompanySearchError(null);
      try {
        const results = await searchCompanies(search);
        if (!cancelled) setCompanyResults(results);
      } catch (e) {
        if (!cancelled) {
          setCompanyResults([]);
          setCompanySearchError(errorMessage(e));
        }
      } finally {
        if (!cancelled) setIsSearchingCompanies(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const loadSnaps = useCallback(async () => {
    try {
      const [allSnaps, allAlbums, inAlbum] = await Promise.all([
        listSnaps(),
        listAlbums(),
        albumFilter ? listAlbumSnapIds(albumFilter) : Promise.resolve(null),
      ]);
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
      .filter((snap) => !locationOnly || !!snap.location)
      .filter((snap) => activeTab !== 'favourites' || snap.isFavourite)
      .slice();

    filtered.sort((a, b) => {
      const first = displayCompanyName(a, linkedCompanies.get(a.id)).toLocaleLowerCase();
      const second = displayCompanyName(b, linkedCompanies.get(b.id)).toLocaleLowerCase();
      return sortAscending ? first.localeCompare(second) : second.localeCompare(first);
    });
    return filtered;
  }, [activeTab, albumSnapIds, linkedCompanies, locationOnly, query, snaps, sortAscending, tradeFilter]);

  const sections = useMemo<SnapSection[]>(() => {
    const grouped = new Map<string, Snap[]>();
    for (const snap of filteredSnaps) {
      const title = sectionTitle(snap, linkedCompanies.get(snap.id));
      const group = grouped.get(title) ?? [];
      group.push(snap);
      grouped.set(title, group);
    }
    return [...grouped.entries()]
      .sort(([first], [second]) => (first === '#' ? 1 : second === '#' ? -1 : first.localeCompare(second)))
      .map(([title, data]) => ({ title, data }));
  }, [filteredSnaps, linkedCompanies]);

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
      setUploadProgress(null);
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

  const handleSignOut = async () => {
    setIsSigningOut(true);
    const { error } = await supabase.auth.signOut();
    setIsSigningOut(false);
    if (error) showError('Sign out failed', error.message);
  };

  const openAddMenu = () => {
    if (Platform.OS === 'web') {
      void addSnap('library');
      return;
    }

    Alert.alert('Add snap', 'Take a new photo or choose an existing one.', [
      { text: 'Take photo', onPress: () => void addSnap('camera') },
      { text: 'Choose from library', onPress: () => void addSnap('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const emptyState = (
    <ThemedView style={styles.emptyState}>
      <ThemedText type="smallBold">
        {activeTab === 'favourites'
          ? currentAlbum
            ? `No favourites in “${currentAlbum.name}”`
            : 'No favourites yet'
          : currentAlbum
            ? `No snaps in “${currentAlbum.name}” yet`
            : query.trim() || tradeFilter || locationOnly
              ? 'No matching snaps'
              : 'No snaps yet'}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
        {activeTab === 'favourites'
          ? 'Tap the star on any snap to add it to your favourites.'
          : query.trim() || tradeFilter || locationOnly
            ? 'Try changing your search or filters.'
            : 'Take or choose a photo to add your first snap.'}
      </ThemedText>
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

  const albumChip = (key: string, label: string, selected: boolean, onPress: () => void) => (
    <Pressable
      key={key}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.albumChip,
        {
          backgroundColor: selected ? theme.highlight : theme.backgroundElement,
          borderColor: selected ? theme.highlight : theme.backgroundSelected,
          opacity: pressed ? 0.65 : 1,
        },
      ]}>
      <ThemedText type="small" style={{ color: selected ? theme.onPrimary : theme.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );


  const menuOptions =
    filterMenu === 'trade'
      ? ['All trades', ...tradeOptions]
      : filterMenu === 'area'
        ? ['All areas', 'Located only']
        : ['A–Z', 'Z–A'];

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.header}>
          <ThemedView style={styles.brandRow}>
            <Image source={require('@/assets/snapit.png')} style={styles.brandMark} contentFit="contain" />
            <ThemedText style={styles.brandName}>Snapit</ThemedText>
          </ThemedView>
          <Pressable
            onPress={handleSignOut}
            disabled={isSigningOut}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            style={({ pressed }) => [styles.userBadge, { opacity: isSigningOut ? 0.45 : pressed ? 0.7 : 1 }]}>
            <ThemedText type="smallBold">
              {(session?.user.email?.trim().charAt(0) || 'S').toUpperCase()}
            </ThemedText>
          </Pressable>
        </ThemedView>

        <ThemedView style={styles.titleRow}>
          <ThemedText type="title" style={styles.pageTitle}>
            My snaps
          </ThemedText>
          <Pressable
            onPress={openAddMenu}
            disabled={isUploading}
            accessibilityRole="button"
            accessibilityLabel="Add snap: take a photo or choose from the photo library"
            style={({ pressed }) => [
              styles.addButton,
              { backgroundColor: theme.highlight, opacity: isUploading ? 0.45 : pressed ? 0.7 : 1 },
            ]}>
            <ThemedText style={[styles.addIcon, { color: theme.onPrimary }]}>+</ThemedText>
          </Pressable>
        </ThemedView>

        <ThemedView style={[styles.searchBox, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText style={styles.searchIcon} themeColor="textSecondary">
            ⌕
          </ThemedText>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search company, trade or area"
            placeholderTextColor={theme.textSecondary}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.searchInput, { color: theme.text }]}
          />
        </ThemedView>

        <ThemedView style={styles.filterRow}>
          {filterButton(tradeFilter ?? 'All trades', filterMenu === 'trade' || !!tradeFilter, () =>
            setFilterMenu(filterMenu === 'trade' ? null : 'trade')
          )}
          {filterButton(locationOnly ? 'Located only' : 'All areas', filterMenu === 'area' || locationOnly, () =>
            setFilterMenu(filterMenu === 'area' ? null : 'area')
          )}
          {filterButton(sortAscending ? 'A–Z' : 'Z–A', filterMenu === 'sort' || !sortAscending, () =>
            setFilterMenu(filterMenu === 'sort' ? null : 'sort')
          )}
        </ThemedView>

        {filterMenu && (
          <ThemedView type="backgroundElement" style={styles.filterMenu}>
            {menuOptions.map((option) => {
              const selected =
                filterMenu === 'trade'
                  ? (tradeFilter ?? 'All trades') === option
                  : filterMenu === 'area'
                    ? (locationOnly ? 'Located only' : 'All areas') === option
                    : (sortAscending ? 'A–Z' : 'Z–A') === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => {
                    if (filterMenu === 'trade') setTradeFilter(option === 'All trades' ? null : option);
                    if (filterMenu === 'area') setLocationOnly(option === 'Located only');
                    if (filterMenu === 'sort') setSortAscending(option === 'A–Z');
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

        <ThemedView style={styles.albumSection}>
          <ThemedView style={styles.albumSectionHeader}>
            <ThemedText type="smallBold">Albums</ThemedText>
            <Pressable
              onPress={() => router.push('/albums' as Href)}
              accessibilityRole="button"
              style={({ pressed }) => ({ opacity: pressed ? 0.65 : 1 })}>
              <ThemedText type="smallBold" themeColor="accent">
                Manage albums
              </ThemedText>
            </Pressable>
          </ThemedView>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.albumBarContent}>
            {albumChip('all', 'All snaps', !albumFilter, () => setAlbumFilter(null))}
            {albums.map((album) =>
              albumChip(
                album.id,
                `${album.name} · ${album.snapCount}`,
                album.id === albumFilter,
                () => setAlbumFilter(album.id)
              )
            )}
          </ScrollView>
        </ThemedView>

        {query.trim().length >= 2 && !isLoading && (
          <ThemedView type="backgroundElement" style={styles.companySearchResults}>
            <ThemedView style={styles.companyResultsHeading}>
              <ThemedText type="smallBold">Companies</ThemedText>
              {isSearchingCompanies && <ActivityIndicator size="small" color={theme.highlight} />}
            </ThemedView>
            {companySearchError ? (
              <ThemedText type="small" style={{ color: theme.danger }}>
                Company search unavailable: {companySearchError}
              </ThemedText>
            ) : companyResults.length ? (
              companyResults.map((company) => <CompanyRow key={company.id} company={company} />)
            ) : (
              !isSearchingCompanies && (
                <ThemedText type="small" themeColor="textSecondary">
                  No matching companies.
                </ThemedText>
              )
            )}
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
            contentContainerStyle={!sections.length ? styles.centerFill : styles.listContent}
            refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} />}
            stickySectionHeadersEnabled={false}
            ListEmptyComponent={
              companyResults.length ? (
                <ThemedText type="small" themeColor="textSecondary" style={styles.companyResultsEmpty}>
                  No matching private snaps.
                </ThemedText>
              ) : (
                emptyState
              )
            }
            renderSectionHeader={({ section }) => (
              <ThemedView type="backgroundElement" style={styles.sectionHeader}>
                <ThemedText type="smallBold">{section.title}</ThemedText>
              </ThemedView>
            )}
            renderItem={({ item }) => (
              <SnapRow
                snap={item}
                company={linkedCompanies.get(item.id)}
                onOpen={() => openSnap(item)}
                onToggleFavourite={() => void toggleFavourite(item)}
                onCall={() => void handleCall(item)}
                onDelete={() => void handleDelete(item)}
              />
            )}
          />
        )}

        <ThemedView style={styles.bottomBar}>
          <BottomTab
            icon="▤"
            label="Directory"
            selected={activeTab === 'directory'}
            onPress={() => setActiveTab('directory')}
          />
          <BottomTab
            icon="☆"
            label="Favourites"
            selected={activeTab === 'favourites'}
            onPress={() => setActiveTab('favourites')}
          />
          <Pressable
            onPress={() => void addSnap(Platform.OS === 'web' ? 'library' : 'camera')}
            disabled={isUploading}
            accessibilityRole="button"
            accessibilityLabel="Scan van"
            style={({ pressed }) => [
              styles.scanButton,
              { backgroundColor: theme.highlight, opacity: isUploading ? 0.45 : pressed ? 0.7 : 1 },
            ]}>
            <ThemedText style={[styles.scanIcon, { color: theme.onPrimary }]}>◎</ThemedText>
            <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
              {isUploading && uploadProgress ? `${uploadProgress.current}/${uploadProgress.total}` : 'Scan snap'}
            </ThemedText>
          </Pressable>
          <BottomTab
            icon="⌖"
            label="Map"
            selected={activeTab === 'map'}
            onPress={() => setActiveTab('map')}
          />
        </ThemedView>
      </SafeAreaView>
    </ThemedView>
  );
}

function BottomTab({
  icon,
  label,
  selected,
  onPress,
}: {
  icon: string;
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
      style={({ pressed }) => [styles.bottomTab, { opacity: pressed ? 0.65 : 1 }]}>
      <ThemedText style={[styles.bottomTabIcon, { color: selected ? theme.highlight : theme.textSecondary }]}>
        {icon}
      </ThemedText>
      <ThemedText
        type="smallBold"
        style={[styles.bottomTabLabel, { color: selected ? theme.highlight : theme.textSecondary }]}>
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
  },
  userBadge: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FBE6D7',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.four,
    marginBottom: Spacing.two,
  },
  pageTitle: {
    fontSize: 42,
    lineHeight: 48,
    letterSpacing: -1.8,
  },
  addButton: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addIcon: {
    fontFamily: FontFamily.regular,
    fontSize: 42,
    lineHeight: 48,
    marginTop: -2,
  },
  searchBox: {
    height: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.three,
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
  albumSection: {
    marginTop: Spacing.two,
  },
  albumSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.one,
  },
  albumBarContent: {
    gap: Spacing.two,
    paddingRight: Spacing.four,
  },
  albumChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + Spacing.half,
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
  snapDetails: {
    flex: 1,
    minWidth: 0,
    gap: 0,
  },
  rowStar: {
    width: 31,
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
    justifyContent: 'center',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    borderRadius: Spacing.four,
    padding: Spacing.five,
    marginTop: Spacing.four,
  },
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
  bottomTabIcon: {
    fontSize: 29,
    lineHeight: 31,
  },
  bottomTabLabel: {
    fontSize: 12,
    lineHeight: 17,
  },
  scanButton: {
    flex: 1.35,
    height: 60,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0,
  },
  scanIcon: {
    fontSize: 29,
    lineHeight: 29,
  },
});
