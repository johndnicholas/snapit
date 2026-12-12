import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth-context';
import {
    getCompany,
    listCompanyMembers,
    listMyCompanySnapIds,
    revokeCompanyAccess,
    shareCompany,
    type Company,
    type CompanyMember,
} from '@/lib/companies';

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export default function CompanyDetailScreen() {
  const theme = useTheme();
  const { session } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [company, setCompany] = useState<Company | null>(null);
  const [members, setMembers] = useState<CompanyMember[]>([]);
  const [snapCount, setSnapCount] = useState(0);
  const [shareEmail, setShareEmail] = useState('');
  const [shareRole, setShareRole] = useState<'viewer' | 'editor'>('viewer');
  const [isLoading, setIsLoading] = useState(true);
  const [isSharing, setIsSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    setError(null);
    try {
      const [loadedCompany, loadedMembers, snapIds] = await Promise.all([
        getCompany(id),
        listCompanyMembers(id),
        listMyCompanySnapIds(id),
      ]);
      setCompany(loadedCompany);
      setMembers(loadedMembers);
      setSnapCount(snapIds.length);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    // Load the company and membership data after the route is available.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const currentMember = members.find((member) => member.userId === session?.user.id);
  const canShare = currentMember?.role === 'owner' || currentMember?.role === 'editor';

  const handleShare = async () => {
    if (!id || !shareEmail.trim()) return;
    setIsSharing(true);
    setError(null);
    try {
      await shareCompany(id, shareEmail, shareRole);
      setShareEmail('');
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setIsSharing(false);
    }
  };

  const handleRevoke = (member: CompanyMember) => {
    if (!id) return;
    const action = async () => {
      try {
        await revokeCompanyAccess(id, member.userId);
        await load();
      } catch (e) {
        setError(errorMessage(e));
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(`Remove ${member.email}'s access?`)) void action();
    } else {
      Alert.alert('Remove access?', `Remove ${member.email} from this company?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => void action() },
      ]);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: company?.displayName ?? 'Company' }} />
      <KeyboardAvoidingView
        style={styles.keyboardAvoider}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <SafeAreaView style={styles.safeArea}>
            {isLoading ? (
              <ThemedView style={styles.centerFill}>
                <ActivityIndicator color={theme.textSecondary} />
              </ThemedView>
            ) : error && !company ? (
              <ThemedText type="small" style={[styles.error, { color: theme.danger }]}>
                {error}
              </ThemedText>
            ) : company ? (
              <ThemedView style={styles.content}>
                <ThemedText type="title">{company.displayName}</ThemedText>
                {company.companyType && <ThemedText type="small">{company.companyType}</ThemedText>}
                {company.description && (
                  <ThemedText type="small" themeColor="textSecondary">
                    {company.description}
                  </ThemedText>
                )}

                <ThemedView type="backgroundElement" style={styles.card}>
                  <ThemedText type="smallBold">Company details</ThemedText>
                  {company.phone && <ThemedText type="small">Phone: {company.phone}</ThemedText>}
                  {company.email && <ThemedText type="small">Email: {company.email}</ThemedText>}
                  {company.website && <ThemedText type="small">Website: {company.website}</ThemedText>}
                  <ThemedText type="small" themeColor="textSecondary">
                    Your linked snaps: {snapCount}
                  </ThemedText>
                </ThemedView>

                {error && (
                  <ThemedText type="small" style={[styles.error, { color: theme.danger }]}>
                    {error}
                  </ThemedText>
                )}

                <ThemedView type="backgroundElement" style={styles.card}>
                  <ThemedText type="smallBold">People with access</ThemedText>
                  {members.map((member) => (
                    <ThemedView key={member.userId} style={styles.memberRow}>
                      <ThemedView style={styles.memberText}>
                        <ThemedText type="small">{member.email}</ThemedText>
                        <ThemedText type="small" themeColor="textSecondary">
                          {member.role}
                        </ThemedText>
                      </ThemedView>
                      {canShare && member.userId !== session?.user.id && (
                        <Pressable onPress={() => handleRevoke(member)} hitSlop={8}>
                          <ThemedText type="linkPrimary">Remove</ThemedText>
                        </Pressable>
                      )}
                    </ThemedView>
                  ))}
                </ThemedView>

                {canShare && (
                  <ThemedView type="backgroundElement" style={styles.card}>
                    <ThemedText type="smallBold">Share company details</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      This shares the master company metadata, not your private images, notes, albums, or favourites.
                    </ThemedText>
                    <TextInput
                      value={shareEmail}
                      onChangeText={setShareEmail}
                      placeholder="Existing SnapIt account email"
                      placeholderTextColor={theme.textSecondary}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      style={[
                        styles.input,
                        { color: theme.text, backgroundColor: theme.background, borderColor: theme.backgroundSelected },
                      ]}
                    />
                    <ThemedView style={styles.roleRow}>
                      {(['viewer', 'editor'] as const).map((role) => (
                        <Pressable
                          key={role}
                          onPress={() => setShareRole(role)}
                          style={[
                            styles.roleButton,
                            {
                              backgroundColor: shareRole === role ? theme.primary : theme.background,
                              borderColor: theme.backgroundSelected,
                            },
                          ]}>
                          <ThemedText style={{ color: shareRole === role ? theme.onPrimary : theme.text }}>
                            {role}
                          </ThemedText>
                        </Pressable>
                      ))}
                    </ThemedView>
                    <Pressable
                      onPress={handleShare}
                      disabled={isSharing || !shareEmail.trim()}
                      style={({ pressed }) => [
                        styles.button,
                        { backgroundColor: theme.primary, opacity: isSharing || !shareEmail.trim() ? 0.4 : pressed ? 0.7 : 1 },
                      ]}>
                      {isSharing ? (
                        <ActivityIndicator color={theme.onPrimary} />
                      ) : (
                        <ThemedText style={{ color: theme.onPrimary }}>Share details</ThemedText>
                      )}
                    </Pressable>
                  </ThemedView>
                )}
              </ThemedView>
            ) : (
              <ThemedText type="small">Company not found.</ThemedText>
            )}
          </SafeAreaView>
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  keyboardAvoider: { flex: 1 },
  scrollContent: { flexGrow: 1, alignItems: 'center' },
  safeArea: { flex: 1, width: '100%', maxWidth: MaxContentWidth, padding: Spacing.four },
  content: { width: '100%', gap: Spacing.three },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { gap: Spacing.two, padding: Spacing.three, borderRadius: Spacing.four },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  memberText: { flex: 1, gap: Spacing.half },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + Spacing.one,
    fontSize: 16,
  },
  roleRow: { flexDirection: 'row', gap: Spacing.two },
  roleButton: { flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: 12, paddingVertical: Spacing.two },
  button: { alignItems: 'center', borderRadius: 12, paddingVertical: Spacing.three },
  error: {},
});
