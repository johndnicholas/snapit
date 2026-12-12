import { router, Stack, useFocusEffect, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
} from 'react-native';

import { AlbumForm } from '@/components/album-form';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { deleteAlbum, listAlbums, type Album } from '@/lib/albums';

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
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Album | null>(null);

  const load = useCallback(async () => {
    try {
      setAlbums(await listAlbums());
    } catch (e) {
      showError('Could not load albums', errorMessage(e));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load().finally(() => setIsLoading(false));
    }, [load])
  );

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
      <Stack.Screen
        options={{
          title: 'Albums',
          headerRight: () => (
            <Pressable onPress={() => openForm(null)} hitSlop={8}>
              <ThemedText type="linkPrimary">New</ThemedText>
            </Pressable>
          ),
        }}
      />

      {isLoading ? (
        <ThemedView style={styles.centerFill}>
          <ActivityIndicator color={theme.textSecondary} />
        </ThemedView>
      ) : (
        <FlatList
          data={albums}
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
            !albums.length && styles.centerFill,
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
          ListEmptyComponent={
            <ThemedView type="backgroundElement" style={styles.empty}>
              <ThemedText type="smallBold">No albums yet</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
                Albums group your snaps, e.g. “Kitchen renovation” or “Local trades”. A snap can be in
                as many albums as you like.
              </ThemedText>
              <Pressable
                onPress={() => openForm(null)}
                style={({ pressed }) => [
                  styles.primaryButton,
                  { backgroundColor: theme.primary, opacity: pressed ? 0.7 : 1 },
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
              </Pressable>
              <ThemedView style={styles.rowActions}>
                <Pressable onPress={() => openForm(item)} hitSlop={8}>
                  <ThemedText type="linkPrimary">Edit</ThemedText>
                </Pressable>
                <Pressable onPress={() => handleDelete(item)} hitSlop={8}>
                  <ThemedText type="small" style={[styles.danger, { color: theme.danger }]}>
                    Delete
                  </ThemedText>
                </Pressable>
              </ThemedView>
            </ThemedView>
          )}
        />
      )}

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
  rowActions: { alignItems: 'flex-end', gap: Spacing.two },
  danger: {},
});
