import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountButton } from '@/components/account-button';
import { SnapitBrand } from '@/components/snapit-brand';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { deleteAccount } from '@/lib/account';
import { useSession } from '@/lib/auth-context';
import { getUserProfile, updateProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';
import { logUserAction } from '@/lib/user-logs';

export default function ProfileScreen() {
  const theme = useTheme();
  const { session } = useSession();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isDeleteModalVisible, setIsDeleteModalVisible] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [postcodeFirst, setPostcodeFirst] = useState('');
  const [nickname, setNickname] = useState('');
  const [isSavingPostcode, setIsSavingPostcode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session?.user.id) return;
    // Load the optional profile preference when the account panel opens.
    getUserProfile(session.user.id)
      .then((profile) => {
        setNickname(profile?.nickname ?? '');
        setPostcodeFirst(profile?.postcodeFirst ?? '');
      })
      .catch((profileError) => setError(profileError instanceof Error ? profileError.message : String(profileError)));
  }, [session?.user.id]);

  const savePostcode = async () => {
    if (!session?.user.id) return;
    setIsSavingPostcode(true);
    setError(null);
    try {
      await updateProfile(session.user.id, { nickname, postcodeFirst });
      setNickname((value) => value.trim());
      setPostcodeFirst((value) => value.trim().toUpperCase());
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
    } finally {
      setIsSavingPostcode(false);
    }
  };

  const handleSignOut = async () => {
    setIsSigningOut(true);
    setError(null);
    await logUserAction(1).catch((loggingError) => console.warn('Could not record logout', loggingError));
    const { error: signOutError } = await supabase.auth.signOut();
    setIsSigningOut(false);
    if (signOutError) {
      setError(signOutError.message);
      return;
    }
    router.replace('/');
  };

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    setError(null);
    try {
      await deleteAccount();
      await supabase.auth.signOut();
      router.replace('/');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : String(deleteError));
      setIsDeleting(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <ThemedView style={[styles.panel, { backgroundColor: theme.background, borderLeftColor: theme.backgroundSelected }]}>
        <SafeAreaView style={styles.safeArea}>
        <ThemedView style={styles.header}>
          <SnapitBrand title="Your account" onPress={() => router.replace('/snaps')} />
          <AccountButton close />
        </ThemedView>
        <ThemedView style={styles.content}>
          <ThemedView style={styles.iconCircle}>
            <SymbolView
              name={{ ios: 'person.fill', android: 'person', web: 'person' }}
              size={84}
              tintColor={theme.highlight}
            />
          </ThemedView>
          <ThemedText type="title" style={styles.title}>
            Your account
          </ThemedText>

          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedView style={styles.usernameRow}>
              <ThemedView style={styles.usernameDetails}>
                <ThemedText type="small" themeColor="textSecondary">
                  Signed in as
                </ThemedText>
                <ThemedText type="smallBold" numberOfLines={1}>
                  {session?.user.email ?? 'Unknown email'}
                </ThemedText>
              </ThemedView>
              <Pressable
                onPress={handleSignOut}
                disabled={isSigningOut || isDeleting}
                accessibilityRole="button"
                accessibilityLabel="Log out"
                style={({ pressed }) => [
                  styles.logoutButton,
                  { backgroundColor: theme.highlight, opacity: isSigningOut || isDeleting ? 0.4 : pressed ? 0.7 : 1 },
                ]}>
                {isSigningOut ? (
                  <ActivityIndicator size="small" color={theme.onPrimaryIcon} />
                ) : (
                  <SymbolView
                    name={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' }}
                    size={18}
                    tintColor={theme.onPrimaryIcon}
                  />
                )}
              </Pressable>
            </ThemedView>
          </ThemedView>

          <ThemedView type="backgroundElement" style={styles.card}>
            <ThemedText type="small" themeColor="textSecondary">
              Nickname
            </ThemedText>
            <TextInput
              value={nickname}
              onChangeText={setNickname}
              placeholder="What should we call you?"
              placeholderTextColor={theme.textSecondary}
              maxLength={100}
              autoCapitalize="words"
              style={[styles.postcodeInput, { color: theme.text, backgroundColor: '#FFFFFF', borderColor: theme.backgroundSelected }]}
            />
            <ThemedText type="small" themeColor="textSecondary">
              Postcode (first half)
            </ThemedText>
            <TextInput
              value={postcodeFirst}
              onChangeText={(value) => setPostcodeFirst(value.toUpperCase().slice(0, 4))}
              placeholder="e.g. SW1A"
              placeholderTextColor={theme.textSecondary}
              maxLength={4}
              autoCapitalize="characters"
              autoCorrect={false}
              style={[styles.postcodeInput, { color: theme.text, backgroundColor: '#FFFFFF', borderColor: theme.backgroundSelected }]}
            />
            <Pressable
              onPress={() => void savePostcode()}
              disabled={isSavingPostcode}
              style={({ pressed }) => [
                styles.saveProfileButton,
                { backgroundColor: theme.highlight, opacity: isSavingPostcode ? 0.4 : pressed ? 0.7 : 1 },
              ]}>
              {isSavingPostcode ? (
                <ActivityIndicator color={theme.onPrimaryIcon} />
              ) : (
                <ThemedText type="smallBold" style={{ color: theme.onPrimaryIcon }}>
                  Save details
                </ThemedText>
              )}
            </Pressable>
          </ThemedView>

          {error && (
            <ThemedText type="small" style={[styles.error, { color: theme.danger }]}>
              {error}
            </ThemedText>
          )}

          <Pressable
            onPress={() => router.push('/terms')}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.closeAccountButton,
              { borderColor: theme.danger, opacity: pressed ? 0.7 : 1 },
            ]}>
            <ThemedText type="smallBold" style={{ color: theme.danger }}>
              Terms and Conditions
            </ThemedText>
          </Pressable>

          <Pressable
            onPress={() => setIsDeleteModalVisible(true)}
            disabled={isSigningOut || isDeleting}
            accessibilityRole="button"
            accessibilityLabel="Close my account"
            style={({ pressed }) => [
              styles.closeAccountButton,
              { borderColor: theme.danger, opacity: isSigningOut || isDeleting ? 0.4 : pressed ? 0.7 : 1 },
            ]}>
            <ThemedText type="smallBold" style={{ color: theme.danger }}>
              Close my account
            </ThemedText>
          </Pressable>
        </ThemedView>
        </SafeAreaView>
      </ThemedView>

      <Modal
        visible={isDeleteModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isDeleting) setIsDeleteModalVisible(false);
        }}>
        <ThemedView style={styles.modalBackdrop}>
          <ThemedView type="backgroundElement" style={styles.modalCard}>
            <ThemedText type="subtitle">Are you sure?</ThemedText>
            <ThemedText type="small">
              This permanently deletes your login account, all of your snaps and stored images, your albums and album links. Shared company records are kept for other users.
            </ThemedText>
            <ThemedView style={styles.modalActions}>
              <Pressable
                onPress={() => setIsDeleteModalVisible(false)}
                disabled={isDeleting}
                style={({ pressed }) => [styles.modalButton, { opacity: isDeleting ? 0.4 : pressed ? 0.7 : 1 }]}>
                <ThemedText type="smallBold">Cancel</ThemedText>
              </Pressable>
              <Pressable
                onPress={handleDeleteAccount}
                disabled={isDeleting}
                style={({ pressed }) => [
                  styles.modalButton,
                  styles.destructiveButton,
                  { backgroundColor: theme.danger, opacity: isDeleting ? 0.4 : pressed ? 0.7 : 1 },
                ]}>
                {isDeleting ? (
                  <ActivityIndicator color={theme.onPrimaryIcon} />
                ) : (
                  <ThemedText type="smallBold" style={{ color: theme.onPrimaryIcon }}>
                    Close account
                  </ThemedText>
                )}
              </Pressable>
            </ThemedView>
          </ThemedView>
        </ThemedView>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', backgroundColor: 'transparent' },
  panel: {
    flex: 1,
    width: '92%',
    maxWidth: 560,
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
  safeArea: {
    flex: 1,
    width: '100%',
    paddingHorizontal: Spacing.four,
  },
  header: {
    paddingTop: Spacing.one,
    paddingBottom: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  iconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { textAlign: 'center' },
  card: { width: '100%', borderRadius: Spacing.four, padding: Spacing.four, gap: Spacing.one },
  postcodeInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 15,
  },
  saveProfileButton: {
    marginTop: 10,
    minHeight: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  usernameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    backgroundColor: 'transparent',
  },
  usernameDetails: {
    flex: 1,
    gap: Spacing.one,
    backgroundColor: 'transparent',
  },
  logoutButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: { fontSize: 17, lineHeight: 24 },
  termsButton: {
    width: '100%',
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeAccountButton: {
    width: '100%',
    height: 48,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    padding: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(31, 20, 18, 0.45)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    borderRadius: Spacing.four,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.two,
    justifyContent: 'flex-end',
  },
  modalButton: {
    minWidth: 100,
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  destructiveButton: {},
  error: { textAlign: 'center' },
});
