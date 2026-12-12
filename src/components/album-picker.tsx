import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AlbumForm } from '@/components/album-form';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { listAlbums, setSnapAlbums, type Album } from '@/lib/albums';

type Props = {
  visible: boolean;
  snapId: string;
  /** Albums the snap is currently in. */
  selectedIds: string[];
  onClose: () => void;
  /** Called after the snap's albums have been saved. */
  onSaved: () => void;
};

/** Choose which albums a snap belongs to (any number), or create a new album. */
export function AlbumPicker({ visible, snapId, selectedIds, onClose, onSaved }: Props) {
  const theme = useTheme();
  const [albums, setAlbums] = useState<Album[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      setAlbums(await listAlbums());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Snapshot the current selection and reload albums each time the picker opens.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (visible) {
      setSelected(new Set(selectedIds));
      setError(null);
      setIsLoading(true);
      load();
    }
    // selectedIds is read once when the picker opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, load]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const save = async () => {
    setIsSaving(true);
    setError(null);
    try {
      await setSnapAlbums(snapId, [...selected]);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ThemedView style={styles.modal}>
        <SafeAreaView style={styles.inner} edges={['top', 'bottom', 'left', 'right']}>
          <ThemedView style={styles.header}>
            <Pressable onPress={onClose} hitSlop={8} disabled={isSaving}>
              <ThemedText type="linkPrimary">Cancel</ThemedText>
            </Pressable>
            <ThemedText type="smallBold" style={styles.title}>
              Albums
            </ThemedText>
            <Pressable onPress={save} hitSlop={8} disabled={isSaving || isLoading}>
              {isSaving ? (
                <ActivityIndicator size="small" color={theme.textSecondary} />
              ) : (
                <ThemedText type="linkPrimary">Done</ThemedText>
              )}
            </Pressable>
          </ThemedView>

          <ThemedText type="small" themeColor="textSecondary">
            Choose every album this snap belongs to.
          </ThemedText>

          <Pressable
            onPress={() => setCreating(true)}
            style={({ pressed }) => [
              styles.newButton,
              { borderColor: theme.backgroundSelected, opacity: pressed ? 0.7 : 1 },
            ]}>
            <ThemedText type="smallBold">+ New album</ThemedText>
          </Pressable>

          {error && (
            <ThemedText type="small" style={[styles.error, { color: theme.danger }]}>
              {error}
            </ThemedText>
          )}

          {isLoading ? (
            <ActivityIndicator style={styles.loading} color={theme.textSecondary} />
          ) : (
            <FlatList
              data={albums}
              keyExtractor={(a) => a.id}
              ListEmptyComponent={
                <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
                  No albums yet. Create one above.
                </ThemedText>
              }
              renderItem={({ item }) => {
                const isOn = selected.has(item.id);
                return (
                  <Pressable
                    onPress={() => toggle(item.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isOn }}
                    style={({ pressed }) => [
                      styles.row,
                      { borderColor: theme.backgroundSelected },
                      pressed && { backgroundColor: theme.backgroundElement },
                    ]}>
                    <ThemedView
                      style={[
                        styles.checkbox,
                        { borderColor: theme.textSecondary },
                        isOn && { backgroundColor: theme.primary, borderColor: theme.primary },
                      ]}>
                      {isOn && (
                        <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
                          ✓
                        </ThemedText>
                      )}
                    </ThemedView>
                    <ThemedView style={styles.rowText}>
                      <ThemedText>{item.name}</ThemedText>
                      {!!item.description && (
                        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                          {item.description}
                        </ThemedText>
                      )}
                    </ThemedView>
                    <ThemedText type="small" themeColor="textSecondary">
                      {item.snapCount}
                    </ThemedText>
                  </Pressable>
                );
              }}
            />
          )}
        </SafeAreaView>
      </ThemedView>

      <AlbumForm
        visible={creating}
        onClose={() => setCreating(false)}
        onSaved={async (albumId) => {
          setCreating(false);
          await load();
          // New albums are ticked straight away.
          setSelected((current) => new Set(current).add(albumId));
        }}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  modal: { flex: 1, alignItems: 'center' },
  inner: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.three,
    minHeight: 44,
  },
  title: { flex: 1, textAlign: 'center' },
  newButton: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  error: {},
  loading: { marginTop: Spacing.five },
  empty: { textAlign: 'center', paddingVertical: Spacing.five },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: Spacing.half },
});
