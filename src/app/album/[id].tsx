import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    TextInput,
} from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountButton } from '@/components/account-button';
import { AppFooter } from '@/components/app-footer';
import { SnapitBrand } from '@/components/snapit-brand';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FontFamily, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
    ALBUM_DESCRIPTION_MAX,
    ALBUM_NAME_MAX,
    getAlbum,
    listAlbumSnaps,
    removeSnapFromAlbum,
    updateAlbum,
    type Album,
    type AlbumSnap
} from '@/lib/albums';

function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return String(error);
}

export default function AlbumEditScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [album, setAlbum] = useState<Album | null>(null);
  const [snaps, setSnaps] = useState<AlbumSnap[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [removingSnapId, setRemovingSnapId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    setError(null);
    try {
      const [loadedAlbum, loadedSnaps] = await Promise.all([getAlbum(id), listAlbumSnaps(id)]);
      if (!loadedAlbum) {
        setError('This album could not be found.');
        return;
      }
      setAlbum(loadedAlbum);
      setName(loadedAlbum.name);
      setDescription(loadedAlbum.description ?? '');
      setSnaps(loadedSnaps);
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const canSave = name.trim().length > 0 && !isSaving;

  const save = async () => {
    if (!id || !canSave) return;
    setIsSaving(true);
    setError(null);
    try {
      const cleanedName = name.trim();
      const cleanedDescription = description.trim();
      await updateAlbum(id, { name: cleanedName, description: cleanedDescription });
      setAlbum((current) =>
        current
          ? {
              ...current,
              name: cleanedName,
              description: cleanedDescription || null,
              updatedAt: new Date().toISOString(),
            }
          : current
      );
      setName(cleanedName);
      setDescription(cleanedDescription);
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  const removeSnap = async (snapId: string) => {
    if (!id || removingSnapId) return;
    setRemovingSnapId(snapId);
    setError(null);
    try {
      await removeSnapFromAlbum(snapId, id);
      setSnaps((current) => current.filter((snap) => snap.id !== snapId));
      setAlbum((current) =>
        current ? { ...current, snapCount: Math.max(0, current.snapCount - 1) } : current
      );
    } catch (removeError) {
      setError(errorMessage(removeError));
    } finally {
      setRemovingSnapId(null);
    }
  };

  const inputStyle = [
    styles.input,
    { color: theme.text, backgroundColor: theme.background, borderColor: theme.backgroundSelected },
  ];

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <ThemedView style={[styles.header, { paddingTop: insets.top + Spacing.one }]}> 
        <SnapitBrand title={album?.name ?? 'Album'} onPress={() => router.replace('/snaps')} />
        <AccountButton />
      </ThemedView>

      {isLoading ? (
        <ThemedView style={styles.loading}>
          <ActivityIndicator color={theme.textSecondary} />
        </ThemedView>
      ) : error && !album ? (
        <ThemedView style={styles.message}>
          <ThemedText type="small" style={{ color: theme.danger }}>
            {error}
          </ThemedText>
          <Pressable
            onPress={() => router.replace('/albums')}
            style={({ pressed }) => [styles.secondaryButton, { borderColor: theme.backgroundSelected, opacity: pressed ? 0.7 : 1 }]}>
            <ThemedText type="smallBold">Back to albums</ThemedText>
          </Pressable>
        </ThemedView>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}
            keyboardShouldPersistTaps="handled">
            <ThemedView type="backgroundElement" style={styles.form}>
              <ThemedText type="smallBold">Name</ThemedText>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Kitchen renovation, Local trades"
                placeholderTextColor={theme.textSecondary}
                maxLength={ALBUM_NAME_MAX}
                autoCapitalize="sentences"
                returnKeyType="next"
                editable={!isSaving}
                style={inputStyle}
              />

              <ThemedText type="smallBold">Description</ThemedText>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder="What’s this album for? (optional)"
                placeholderTextColor={theme.textSecondary}
                maxLength={ALBUM_DESCRIPTION_MAX}
                multiline
                editable={!isSaving}
                style={[inputStyle, styles.multiline]}
              />

              {error && (
                <ThemedText type="small" style={[styles.error, { color: theme.danger }]}>
                  {error}
                </ThemedText>
              )}

              <Pressable
                onPress={() => void save()}
                disabled={!canSave}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.primaryButton,
                  { backgroundColor: theme.primary, opacity: !canSave ? 0.4 : pressed ? 0.7 : 1 },
                ]}>
                {isSaving ? (
                  <ActivityIndicator color={theme.onPrimaryIcon} />
                ) : (
                  <ThemedText type="smallBold" style={{ color: theme.onPrimaryIcon }}>
                    Save changes
                  </ThemedText>
                )}
              </Pressable>
            </ThemedView>

            <ThemedView style={styles.snapsSection}>
              <ThemedText type="smallBold">Snaps</ThemedText>
              {snaps.length ? (
                <ThemedView style={styles.snapList}>
                  {snaps.map((snap) => {
                    const snapName = snap.name?.trim() || 'Untitled snap';
                    const row = (
                      <Pressable
                        key={snap.id}
                        onPress={() => router.push(`/snap/${snap.id}`)}
                        accessibilityRole="button"
                        accessibilityLabel={`Open snap ${snapName}`}
                        style={[styles.snapRow, { backgroundColor: theme.background }]}>
                        <ThemedText type="smallBold" numberOfLines={2} style={styles.snapName}>
                          {snapName}
                        </ThemedText>
                      </Pressable>
                    );

                    if (Platform.OS === 'web') return row;

                    return (
                      <Swipeable
                        key={snap.id}
                        renderRightActions={() => (
                          <Pressable
                            onPress={() => void removeSnap(snap.id)}
                            disabled={!!removingSnapId}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${snapName} from album`}
                            style={({ pressed }) => [
                              styles.swipeRemoveAction,
                              { opacity: removingSnapId || pressed ? 0.75 : 1 },
                            ]}>
                            {removingSnapId === snap.id ? (
                              <ActivityIndicator color="#FFFFFF" />
                            ) : (
                              <SymbolView
                                name={{ ios: 'trash', android: 'delete', web: 'delete' }}
                                size={22}
                                tintColor="#FFFFFF"
                              />
                            )}
                          </Pressable>
                        )}
                        overshootRight={false}
                        rightThreshold={40}>
                        {row}
                      </Swipeable>
                    );
                  })}
                </ThemedView>
              ) : (
                <ThemedText type="small" themeColor="textSecondary">
                  No snaps added yet.
                </ThemedText>
              )}
            </ThemedView>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
      <AppFooter active="albums" />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  header: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    gap: Spacing.four,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  message: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    padding: Spacing.four,
  },
  form: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
    borderRadius: Spacing.four,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + Spacing.one,
    fontSize: 16,
    fontFamily: FontFamily.regular,
    marginBottom: Spacing.one,
  },
  multiline: { minHeight: 100, textAlignVertical: 'top' },
  error: {},
  primaryButton: {
    marginTop: Spacing.two,
    borderRadius: 12,
    paddingVertical: Spacing.three,
    alignItems: 'center',
    minHeight: 48,
    justifyContent: 'center',
  },
  snapsSection: { gap: Spacing.two },
  snapList: { width: '100%', overflow: 'hidden' },
  snapRow: {
    width: '100%',
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.one + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E8E0DB',
  },
  snapName: { flex: 1, minWidth: 0 },
  swipeRemoveAction: {
    width: 56,
    minHeight: 76,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    backgroundColor: '#B3261E',
  },
  secondaryButton: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
