import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    StyleSheet,
    TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FontFamily, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
    ALBUM_DESCRIPTION_MAX,
    ALBUM_NAME_MAX,
    createAlbum,
    updateAlbum,
    type Album,
} from '@/lib/albums';

type Props = {
  visible: boolean;
  /** Album to edit; omit to create a new one. */
  album?: Album | null;
  onClose: () => void;
  /** Called after a successful save with the album's ID. */
  onSaved: (albumId: string) => void;
};

/** Create or edit an album's name and description. */
export function AlbumForm({ visible, album, onClose, onSaved }: Props) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset the editable draft whenever the modal opens or its target album changes.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (visible) {
      setName(album?.name ?? '');
      setDescription(album?.description ?? '');
      setError(null);
    }
  }, [visible, album]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const canSave = name.trim().length > 0 && !isSaving;

  const save = async () => {
    if (!canSave) return;
    setIsSaving(true);
    setError(null);
    try {
      if (album) {
        await updateAlbum(album.id, { name, description });
        onSaved(album.id);
      } else {
        const created = await createAlbum({ name, description });
        onSaved(created.id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setIsSaving(false);
    }
  };

  const inputStyle = [
    styles.input,
    { color: theme.text, backgroundColor: theme.background, borderColor: theme.backgroundSelected },
  ];

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ThemedView style={styles.modal}>
        <SafeAreaView style={styles.inner} edges={['top', 'bottom', 'left', 'right']}>
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ThemedView style={styles.header}>
              <Pressable onPress={onClose} hitSlop={8} disabled={isSaving}>
                <ThemedText type="linkPrimary">Cancel</ThemedText>
              </Pressable>
              <ThemedText type="smallBold" style={styles.title}>
                {album ? 'Edit album' : 'New album'}
              </ThemedText>
              <Pressable onPress={save} hitSlop={8} disabled={!canSave}>
                {isSaving ? (
                  <ActivityIndicator size="small" color={theme.textSecondary} />
                ) : (
                  <ThemedText type="linkPrimary" style={!canSave && styles.disabled}>
                    {album ? 'Save' : 'Create'}
                  </ThemedText>
                )}
              </Pressable>
            </ThemedView>

            <ThemedView type="backgroundElement" style={styles.form}>
              <ThemedText type="small">Name</ThemedText>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Kitchen renovation, Local trades"
                placeholderTextColor={theme.textSecondary}
                maxLength={ALBUM_NAME_MAX}
                autoFocus
                autoCapitalize="sentences"
                returnKeyType="next"
                editable={!isSaving}
                style={inputStyle}
              />

              <ThemedText type="small">Description</ThemedText>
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
                onPress={save}
                disabled={!canSave}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.button,
                  { backgroundColor: theme.primary, opacity: !canSave ? 0.4 : pressed ? 0.7 : 1 },
                ]}>
                {isSaving ? (
                  <ActivityIndicator color={theme.onPrimary} />
                ) : (
                  <ThemedText type="smallBold" style={{ color: theme.onPrimary }}>
                    {album ? 'Save changes' : 'Create album'}
                  </ThemedText>
                )}
              </Pressable>
              {!name.trim() && (
                <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
                  Enter a name to {album ? 'save' : 'create'} the album.
                </ThemedText>
              )}
            </ThemedView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modal: { flex: 1, alignItems: 'center' },
  inner: { flex: 1, width: '100%', maxWidth: MaxContentWidth, paddingHorizontal: Spacing.four },
  flex: { flex: 1, gap: Spacing.four },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.three,
    minHeight: 44,
  },
  title: { flex: 1, textAlign: 'center' },
  disabled: { opacity: 0.4 },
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
  button: {
    marginTop: Spacing.two,
    borderRadius: 12,
    paddingVertical: Spacing.three,
    alignItems: 'center',
    minHeight: 48,
    justifyContent: 'center',
  },
  hint: { textAlign: 'center' },
});
