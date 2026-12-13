import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppFooter } from '@/components/app-footer';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TradeImage } from '@/components/trade-image';
import { FontFamily, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addCompanyToAlbum, listAlbums, listCompanyAlbumIds, type Album } from '@/lib/albums';
import { useSession } from '@/lib/auth-context';
import {
    getCompany,
    listCompanyMembers,
    listMyCompanySnapIds,
    shareCompany,
    type Company,
    type CompanyMember,
} from '@/lib/companies';
import { callCompany, dialableNumber, emailCompany, isUkMobile, textCompany, validEmail } from '@/lib/contact';

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export default function CompanyDetailScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [company, setCompany] = useState<Company | null>(null);
  const [members, setMembers] = useState<CompanyMember[]>([]);
  const [snapCount, setSnapCount] = useState(0);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null);
  const [associatedAlbumIds, setAssociatedAlbumIds] = useState<Set<string>>(new Set());
  const [albumMenuOpen, setAlbumMenuOpen] = useState(false);
  const [isAddingToAlbum, setIsAddingToAlbum] = useState(false);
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
      const loadedCompany = await getCompany(id);
      setCompany(loadedCompany);

      const [membersResult, snapIdsResult, albumsResult, associatedAlbumsResult] = await Promise.allSettled([
        listCompanyMembers(id),
        listMyCompanySnapIds(id),
        listAlbums(),
        listCompanyAlbumIds(id),
      ]);
      if (membersResult.status === 'fulfilled') setMembers(membersResult.value);
      else setMembers([]);
      if (snapIdsResult.status === 'fulfilled') setSnapCount(snapIdsResult.value.length);
      else setSnapCount(0);
      if (albumsResult.status === 'fulfilled') setAlbums(albumsResult.value);
      if (associatedAlbumsResult.status === 'fulfilled') {
        setAssociatedAlbumIds(new Set(associatedAlbumsResult.value));
      } else {
        setAssociatedAlbumIds(new Set());
      }

      if (!loadedCompany) setError('Company not found.');
    } catch (e) {
      setCompany(null);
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

  const handleContact = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const handleShareCompany = async () => {
    if (!company) return;
    const lines = [
      company.displayName,
      company.companyType,
      company.description,
      company.phone ? `Phone: ${company.phone}` : null,
      company.email ? `Email: ${company.email}` : null,
      company.website ? `Website: ${company.website}` : null,
      'Shared from SnapIt',
    ].filter(Boolean).join('\\n\\n');
    try {
      await Share.share(
        Platform.OS === 'ios' ? { message: lines } : { message: lines, title: `${company.displayName} — from SnapIt` },
        { subject: `${company.displayName} — from SnapIt`, dialogTitle: 'Share company' }
      );
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const companyPhone = dialableNumber(company?.phone);
  const companyEmail = validEmail(company?.email);
  const selectedAlbum = albums.find((album) => album.id === selectedAlbumId) ?? null;

  const handleAddCompanyToAlbum = async () => {
    if (!selectedAlbumId || !id) return;
    setIsAddingToAlbum(true);
    setError(null);
    try {
      await addCompanyToAlbum(selectedAlbumId, id);
      setAssociatedAlbumIds((current) => new Set(current).add(selectedAlbumId));
      setAlbumMenuOpen(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setIsAddingToAlbum(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <Pressable
        onPress={() => router.replace('/menu')}
        accessibilityRole="button"
        accessibilityLabel="Go to main menu"
        style={({ pressed }) => [
          styles.topHeader,
          { paddingTop: insets.top + Spacing.one, opacity: pressed ? 0.7 : 1 },
        ]}>
        <ThemedView style={styles.brandRow}>
          <Image source={require('@/assets/snapit.png')} style={styles.brandMark} contentFit="contain" />
          <ThemedText style={styles.brandName}>Company</ThemedText>
        </ThemedView>
      </Pressable>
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
                {company.companyType && (
                  <ThemedView style={styles.tradeRow}>
                    <TradeImage trade={company.companyType} size={56} style={styles.tradeImage} />
                    <ThemedText style={styles.tradeName}>{company.companyType}</ThemedText>
                  </ThemedView>
                )}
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

                <ThemedView style={styles.albumAssociation}>
                  <Pressable
                    onPress={() => setAlbumMenuOpen((open) => !open)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: albumMenuOpen }}
                    style={({ pressed }) => [styles.albumSelect, { backgroundColor: theme.backgroundElement, opacity: pressed ? 0.7 : 1 }]}>
                    <ThemedText numberOfLines={1} style={styles.albumSelectText}>
                      {selectedAlbum?.name ?? 'Choose album'}
                    </ThemedText>
                    <ThemedText style={styles.albumChevron}>⌄</ThemedText>
                  </Pressable>
                  <Pressable
                    onPress={() => void handleAddCompanyToAlbum()}
                    disabled={!selectedAlbumId || isAddingToAlbum || !!(selectedAlbumId && associatedAlbumIds.has(selectedAlbumId))}
                    accessibilityRole="button"
                    accessibilityLabel={selectedAlbumId && associatedAlbumIds.has(selectedAlbumId) ? 'Company already in album' : 'Add company to album'}
                    style={({ pressed }) => [
                      styles.albumAddButton,
                      {
                        backgroundColor: selectedAlbumId && associatedAlbumIds.has(selectedAlbumId) ? theme.accentSoft : theme.highlight,
                        opacity: !selectedAlbumId || isAddingToAlbum ? 0.4 : pressed ? 0.7 : 1,
                      },
                    ]}>
                    <ThemedText
                      style={{
                        color: selectedAlbumId && associatedAlbumIds.has(selectedAlbumId) ? theme.accent : theme.onPrimary,
                        fontSize: 25,
                        lineHeight: 28,
                      }}>
                      {selectedAlbumId && associatedAlbumIds.has(selectedAlbumId) ? '✓' : '+'}
                    </ThemedText>
                  </Pressable>
                </ThemedView>
                {albumMenuOpen && (
                  <ThemedView type="backgroundElement" style={styles.albumMenu}>
                    {albums.map((album) => (
                      <Pressable
                        key={album.id}
                        onPress={() => {
                          setSelectedAlbumId(album.id);
                          setAlbumMenuOpen(false);
                        }}
                        style={({ pressed }) => [styles.albumOption, pressed && { backgroundColor: theme.backgroundSelected }]}>
                        <ThemedText type={album.id === selectedAlbumId ? 'smallBold' : 'small'}>
                          {album.name}
                        </ThemedText>
                        {album.id === selectedAlbumId && <ThemedText style={{ color: theme.highlight }}>✓</ThemedText>}
                      </Pressable>
                    ))}
                    {!albums.length && (
                      <ThemedText type="small" themeColor="textSecondary" style={styles.albumEmpty}>
                        No albums available.
                      </ThemedText>
                    )}
                  </ThemedView>
                )}
                <ThemedView style={styles.actionRow}>
                  <Pressable
                    onPress={() => void handleShareCompany()}
                    accessibilityRole="button"
                    accessibilityLabel={`Share ${company.displayName}`}
                    style={({ pressed }) => [styles.actionButton, { borderColor: theme.backgroundSelected, opacity: pressed ? 0.7 : 1 }]}>
                    <SymbolView name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }} size={20} tintColor={theme.accent} />
                  </Pressable>
                  {companyEmail && (
                    <Pressable
                      onPress={() => void handleContact(() => emailCompany(companyEmail))}
                      accessibilityRole="button"
                      accessibilityLabel={`Email ${company.displayName}`}
                      style={({ pressed }) => [styles.actionButton, styles.filledActionButton, { backgroundColor: theme.highlight, borderColor: theme.highlight, opacity: pressed ? 0.7 : 1 }]}>
                      <SymbolView name={{ ios: 'envelope.fill', android: 'email', web: 'email' }} size={20} tintColor={theme.onPrimary} />
                    </Pressable>
                  )}
                  {companyPhone && isUkMobile(companyPhone) && (
                    <Pressable
                      onPress={() => void handleContact(() => textCompany(companyPhone))}
                      accessibilityRole="button"
                      accessibilityLabel={`Text ${company.displayName}`}
                      style={({ pressed }) => [styles.actionButton, styles.filledActionButton, { backgroundColor: theme.highlight, borderColor: theme.highlight, opacity: pressed ? 0.7 : 1 }]}>
                      <SymbolView name={{ ios: 'message.fill', android: 'sms', web: 'sms' }} size={20} tintColor={theme.onPrimary} />
                    </Pressable>
                  )}
                  {companyPhone && (
                    <Pressable
                      onPress={() => void handleContact(() => callCompany(companyPhone))}
                      accessibilityRole="button"
                      accessibilityLabel={`Call ${company.displayName}`}
                      style={({ pressed }) => [styles.actionButton, styles.filledActionButton, { backgroundColor: theme.highlight, borderColor: theme.highlight, opacity: pressed ? 0.7 : 1 }]}>
                      <SymbolView name={{ ios: 'phone.fill', android: 'phone', web: 'phone' }} size={20} tintColor={theme.onPrimary} />
                    </Pressable>
                  )}
                </ThemedView>

                {error && (
                  <ThemedText type="small" style={[styles.error, { color: theme.danger }]}>
                    {error}
                  </ThemedText>
                )}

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
      <AppFooter active="search" />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  keyboardAvoider: { flex: 1 },
  scrollContent: { flexGrow: 1, alignItems: 'center' },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.four,
  },
  topHeader: {
    paddingTop: 12,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.half,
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

  content: { width: '100%', gap: Spacing.three },
  tradeRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  tradeImage: { width: 56, height: 56, borderRadius: 28 },
  tradeName: { fontFamily: FontFamily.bold, fontSize: 28, lineHeight: 34 },

  card: { gap: Spacing.two, padding: Spacing.three, borderRadius: Spacing.three },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  albumAssociation: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  albumSelect: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  albumSelectText: { flex: 1 },
  albumChevron: { fontSize: 22, lineHeight: 18, marginLeft: Spacing.two },
  albumAddButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  albumMenu: { borderRadius: 12, overflow: 'hidden' },
  albumOption: {
    minHeight: 42,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#D9D0CA',
  },
  albumEmpty: { padding: Spacing.three },

  actionRow: { flexDirection: 'row', gap: Spacing.two },
  actionButton: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filledActionButton: {
    borderWidth: 0,
  },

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
