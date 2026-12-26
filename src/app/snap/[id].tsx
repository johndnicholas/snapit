import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Linking,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    TextInput,
    type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountButton } from '@/components/account-button';
import { AlbumPicker } from '@/components/album-picker';
import { AppFooter } from '@/components/app-footer';
import { ChoicePicker } from '@/components/choice-picker';
import { FavouriteStar } from '@/components/favourite-star';
import { SnapitBrand } from '@/components/snapit-brand';
import { SnapsMap } from '@/components/snaps-map';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TradePicker } from '@/components/trade-picker';
import { FontFamily, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { listAlbums, listSnapAlbumIds, type Album } from '@/lib/albums';
import {
    callCompany,
    dialableNumber,
    emailCompany,
    isUkMobile,
    textCompany,
    validEmail,
    validPhone
} from '@/lib/contact';
import { shareSnap } from '@/lib/share';
import {
    deleteSnap,
    extractSnapDetails,
    getSnap,
    isExtractionRunning,
    linkExtractedCompany,
    setFavourite,
    updateSnapDetails,
    type RecommendationSource,
    type Snap,
    type WouldUseAgain
} from '@/lib/snaps';

type Form = {
  companyName: string;
  companyType: string;
  companyWebsite: string;
  companyPhone: string;
  companyEmail: string;
  description: string;
  notes: string;
  personallyUsed: boolean;
  wouldUseAgain: WouldUseAgain | null;
  recommendationSource: RecommendationSource | null;
};

type TextField = Exclude<keyof Form, 'personallyUsed' | 'wouldUseAgain' | 'recommendationSource'>;

const EMPTY_FORM: Form = {
  companyName: '',
  companyType: '',
  companyWebsite: '',
  companyPhone: '',
  companyEmail: '',
  description: '',
  notes: '',
  personallyUsed: false,
  wouldUseAgain: null,
  recommendationSource: null,
};

const WOULD_USE_AGAIN_OPTIONS: readonly { value: WouldUseAgain; label: string }[] = [
  { value: 0, label: 'No' },
  { value: 2, label: 'Unsure' },
  { value: 3, label: 'Yes' },
];

const RECOMMENDATION_SOURCE_OPTIONS: readonly { value: RecommendationSource; label: string }[] = [
  { value: 0, label: 'Recommendation' },
  { value: 1, label: 'Personal network' },
  { value: 2, label: 'Snapped' },
  { value: 3, label: 'Found online' },
  { value: 4, label: 'Advert' },
  { value: 5, label: 'Other' },
];

function toForm(snap: Snap): Form {
  return {
    companyName: snap.companyName ?? '',
    companyType: snap.companyType ?? '',
    companyWebsite: snap.companyWebsite ?? '',
    companyPhone: snap.companyPhone ?? '',
    companyEmail: snap.companyEmail ?? '',
    description: snap.description ?? '',
    notes: snap.notes ?? '',
    personallyUsed: snap.personallyUsed,
    wouldUseAgain: snap.wouldUseAgain,
    recommendationSource: snap.recommendationSource,
  };
}

function errorMessage(e: unknown): string {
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

function confirmDelete(): Promise<boolean> {
  const message = 'This permanently deletes the snap and its image.';
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`Delete snap?\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert('Delete snap?', message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Delete', style: 'destructive', onPress: () => resolve(true) },
    ])
  );
}

function websiteUrl(website: string) {
  return /^https?:\/\//i.test(website) ? website : `https://${website}`;
}

export default function SnapDetailScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [snap, setSnap] = useState<Snap | null>(null);
  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [albumIds, setAlbumIds] = useState<string[]>([]);
  const [pickingAlbums, setPickingAlbums] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const loadAlbums = useCallback(async () => {
    if (!id) return;
    try {
      const [all, mine] = await Promise.all([listAlbums(), listSnapAlbumIds(id)]);
      setAlbums(all);
      setAlbumIds(mine);
    } catch (e) {
      console.warn('Could not load albums', errorMessage(e));
    }
  }, [id]);

  useEffect(() => {
    // This effect intentionally starts the async album load for the current snap.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAlbums();
  }, [loadAlbums]);

  const snapAlbums = albums.filter((a) => albumIds.includes(a.id));

  /** Stars or unstars the snap straight away, undoing the change if saving fails. */
  const toggleFavourite = async () => {
    if (!snap) return;
    const next = !snap.isFavourite;
    setSnap((current) => (current ? { ...current, isFavourite: next } : current));
    try {
      await setFavourite(snap.id, next);
    } catch (e) {
      setSnap((current) => (current ? { ...current, isFavourite: !next } : current));
      showError('Could not update favourite', errorMessage(e));
    }
  };

  const contactAction = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch (e) {
      showError('Couldn’t open that app', errorMessage(e));
    }
  };

  const handleShare = async () => {
    if (!snap) return;
    if (isDirty) {
      showError('Unsaved changes', 'Save your changes first so they’re included when you share.');
      return;
    }
    setIsSharing(true);
    try {
      await shareSnap(snap);
    } catch (e) {
      showError('Could not share', errorMessage(e));
    } finally {
      setIsSharing(false);
    }
  };

  const handleDelete = async () => {
    if (!snap || !(await confirmDelete())) return;
    setIsDeleting(true);
    try {
      await deleteSnap(snap);
      router.back();
    } catch (e) {
      showError('Could not delete snap', errorMessage(e));
      setIsDeleting(false);
    }
  };

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const loaded = await getSnap(id);
      setSnap(loaded);
      if (loaded) setForm(toForm(loaded));
    } catch (e) {
      showError('Could not load snap', errorMessage(e));
    }
  }, [id]);

  useEffect(() => {
    // Keep the initial loading state until the async snap request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().finally(() => setIsLoading(false));
  }, [load]);

  const isDirty = !!snap && JSON.stringify(form) !== JSON.stringify(toForm(snap));
  const isBusy = isSaving || isReading;
  const extractionRunning = isReading || (!!snap && isExtractionRunning(snap));

  const setField = (field: TextField) => (value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setSavedMessage(null);
  };

  const handleCancelEdit = () => {
    if (snap) setForm(toForm(snap));
    setSavedMessage(null);
    setIsEditing(false);
  };

  const handleSave = async () => {
    if (!snap || !isDirty) return;
    if (form.companyPhone.trim() && !validPhone(form.companyPhone)) {
      showError('Invalid telephone number', 'Enter a valid number using digits, spaces and standard separators.');
      return;
    }
    if (form.companyEmail.trim() && !validEmail(form.companyEmail)) {
      showError('Invalid email address', 'Enter a valid email address.');
      return;
    }
    setIsSaving(true);
    try {
      const value = (text: string) => text.trim() || null;
      const details = {
        company_name: value(form.companyName),
        company_type: value(form.companyType),
        company_website: value(form.companyWebsite),
        company_phone: value(form.companyPhone),
        company_email: value(form.companyEmail),
        description: value(form.description),
      };
      await updateSnapDetails(snap.id, {
        companyName: details.company_name,
        companyType: details.company_type,
        companyWebsite: details.company_website,
        companyPhone: details.company_phone,
        companyEmail: details.company_email,
        description: details.description,
        notes: value(form.notes),
        personallyUsed: form.personallyUsed,
        wouldUseAgain: form.wouldUseAgain,
        recommendationSource: form.recommendationSource,
      });
      if (details.company_name || details.company_phone || details.company_email) {
        await linkExtractedCompany(snap.id, details);
      }
      await load();
      setSavedMessage('Saved.');
      setIsEditing(false);
    } catch (e) {
      showError('Could not save', errorMessage(e));
    } finally {
      setIsSaving(false);
    }
  };

  const handleReadAgain = async () => {
    if (!snap) return;
    if (isDirty) {
      showError('Unsaved changes', 'Save or undo your changes before reading the photo again.');
      return;
    }
    setIsReading(true);
    setSavedMessage(null);
    try {
      await extractSnapDetails(snap.id);
    } catch (e) {
      showError('Could not read the photo', errorMessage(e));
    } finally {
      await load();
      setIsReading(false);
    }
  };

  const inputProps = (field: TextField): TextInputProps => ({
    value: form[field],
    onChangeText: setField(field),
    editable: isEditing && !isBusy,
    placeholderTextColor: theme.textSecondary,
    style: [
      styles.input,
      {
        color: theme.text,
        backgroundColor: theme.background,
        borderColor: theme.backgroundSelected,
      },
    ],
  });

  const showStatusCard = extractionRunning || snap?.extractionStatus === 'failed';

  // Contact buttons appear only when the saved details support them.
  const rawEmail = snap?.companyEmail?.trim().replace(/^mailto:/i, '') || null;
  const email = validEmail(rawEmail) ?? rawEmail;
  const phone = dialableNumber(snap?.companyPhone);
  const contactOptions = [
    {
      key: 'email',
      label: 'Email',
      available: !!email,
      accessibilityLabel: `Email ${snap?.companyName ?? 'the company'}`,
      onPress: email ? () => emailCompany(email) : undefined,
    },
    {
      key: 'text',
      label: 'SMS',
      available: !!phone && isUkMobile(phone),
      accessibilityLabel: `Send SMS to ${snap?.companyName ?? 'the company'}`,
      onPress: phone && isUkMobile(phone) ? () => textCompany(phone) : undefined,
    },
    {
      key: 'call',
      label: 'Call',
      available: !!phone,
      accessibilityLabel: `Call ${snap?.companyName ?? 'the company'}`,
      onPress: phone ? () => callCompany(phone) : undefined,
    },
  ];
  const contactButtons = contactOptions.filter(
    (button): button is typeof button & { onPress: () => Promise<void> } => !!button.onPress
  );

  if (isLoading) {
    return (
      <ThemedView style={styles.centerFill}>
        <ActivityIndicator color={theme.textSecondary} />
      </ThemedView>
    );
  }

  if (!snap) {
    return (
      <ThemedView style={styles.centerFill}>
        <ThemedText>This snap could not be found.</ThemedText>
      </ThemedView>
    );
  }

  const uploaded = new Date(snap.uploadedAt).toLocaleString();

  return (
    <ThemedView style={styles.container}>
      <ThemedView
        style={[
          styles.header,
          {
            paddingTop: insets.top + Spacing.one,
            paddingLeft: insets.left + Spacing.four,
            paddingRight: insets.right + Spacing.four,
          },
        ]}>
        <SnapitBrand title={snap.companyName ?? 'Snap'} onPress={() => router.replace('/snaps')} />
        <ThemedView style={styles.headerRight}>
          <ThemedView style={styles.headerContactRow}>
            {contactOptions.map((button) => (
              <Pressable
                key={button.key}
                onPress={button.onPress}
                disabled={!button.available}
                accessibilityRole="button"
                accessibilityLabel={button.accessibilityLabel}
                style={({ pressed }) => [
                  styles.headerContactButton,
                  {
                    backgroundColor: theme.accentSoft,
                    opacity: !button.available ? 0.35 : pressed ? 0.65 : 1,
                  },
                ]}>
                <SymbolView
                  name={
                    button.key === 'email'
                      ? { ios: 'envelope.fill', android: 'email', web: 'email' }
                      : button.key === 'text'
                        ? { ios: 'message.fill', android: 'sms', web: 'sms' }
                        : { ios: 'phone.fill', android: 'phone', web: 'phone' }
                  }
                  size={18}
                  tintColor={button.available ? theme.highlight : theme.textSecondary}
                />
              </Pressable>
            ))}
          </ThemedView>
          <AccountButton />
        </ThemedView>
      </ThemedView>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={[
            styles.scroll,
            { paddingLeft: insets.left, paddingRight: insets.right, paddingBottom: Spacing.four },
          ]}
          keyboardShouldPersistTaps="handled">
          <ThemedView style={styles.content}>
            <ThemedView style={styles.actionRow}>
              <Pressable
                onPress={handleShare}
                disabled={isSharing}
                accessibilityRole="button"
                accessibilityLabel="Share snap"
                style={({ pressed }) => [
                  styles.actionButton,
                  { borderColor: theme.backgroundSelected, opacity: isSharing ? 0.4 : pressed ? 0.7 : 1 },
                ]}>
                {isSharing ? (
                  <ActivityIndicator size="small" color={theme.textSecondary} />
                ) : (
                  <SymbolView
                    name={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }}
                    size={20}
                    tintColor={theme.accent}
                  />
                )}
              </Pressable>
              {contactButtons.map((button) => (
                <Pressable
                  key={button.key}
                  onPress={() => contactAction(button.onPress)}
                  accessibilityRole="button"
                  accessibilityLabel={button.accessibilityLabel}
                  style={({ pressed }) => [
                    styles.actionButton,
                    { backgroundColor: theme.highlight, borderColor: theme.highlight, opacity: pressed ? 0.7 : 1 },
                  ]}>
                  <SymbolView
                    name={
                      button.key === 'email'
                        ? { ios: 'envelope.fill', android: 'email', web: 'email' }
                        : button.key === 'text'
                          ? { ios: 'message.fill', android: 'sms', web: 'sms' }
                          : { ios: 'phone.fill', android: 'phone', web: 'phone' }
                    }
                    size={20}
                    tintColor={theme.onPrimaryIcon}
                  />
                </Pressable>
              ))}
              <Pressable
                onPress={handleDelete}
                disabled={isDeleting || isSaving || isReading || isSharing}
                accessibilityRole="button"
                accessibilityLabel="Delete snap"
                style={({ pressed }) => [
                  styles.actionButton,
                  { backgroundColor: theme.danger, borderColor: theme.danger, opacity: isDeleting ? 0.4 : pressed ? 0.7 : 1 },
                ]}>
                {isDeleting ? (
                  <ActivityIndicator size="small" color={theme.onPrimaryIcon} />
                ) : (
                  <SymbolView
                    name={{ ios: 'trash.fill', android: 'delete', web: 'delete' }}
                    size={20}
                    tintColor={theme.onPrimaryIcon}
                  />
                )}
              </Pressable>
            </ThemedView>

            <ThemedView type="backgroundElement" style={styles.statusCard}>
              <ThemedView type="backgroundElement" style={styles.albumsHeader}>
                <ThemedText type="smallBold" style={styles.flex}>
                  Albums
                </ThemedText>
                <Pressable
                  onPress={() => setPickingAlbums(true)}
                  hitSlop={8}
                  style={styles.albumAction}>
                  <SymbolView
                    name={{ ios: 'plus', android: 'add', web: 'add' }}
                    size={16}
                    tintColor={theme.accent}
                  />
                  <ThemedText type="linkPrimary">
                    {snapAlbums.length ? 'Change' : 'Add to album'}
                  </ThemedText>
                </Pressable>
              </ThemedView>
              {snapAlbums.length ? (
                <ThemedView type="backgroundElement" style={styles.chips}>
                  {snapAlbums.map((album) => (
                    <ThemedView
                      key={album.id}
                      style={[styles.chip, { backgroundColor: theme.accentSoft }]}>
                      <ThemedText type="smallBold" themeColor="accent">
                        {album.name}
                      </ThemedText>
                    </ThemedView>
                  ))}
                </ThemedView>
              ) : (
                <ThemedText type="small" themeColor="textSecondary">
                  Not in any albums.
                </ThemedText>
              )}
            </ThemedView>

            {showStatusCard && (
              <ThemedView type="backgroundElement" style={styles.statusCard}>
                {extractionRunning ? (
                  <ThemedView type="backgroundElement" style={styles.statusRow}>
                    <ActivityIndicator size="small" color={theme.textSecondary} />
                    <ThemedText type="small">Reading company details from the photo…</ThemedText>
                  </ThemedView>
                ) : snap.extractionStatus === 'failed' ? (
                  <>
                    <ThemedText type="smallBold">Couldn’t read the photo</ThemedText>
                    {snap.extractionError && (
                      <ThemedText type="small" themeColor="textSecondary">
                        {snap.extractionError}
                      </ThemedText>
                    )}
                    <ThemedText type="small" themeColor="textSecondary">
                      Tap ↻ on the photo to try again.
                    </ThemedText>
                  </>
                ) : null}
              </ThemedView>
            )}

            <ThemedView type="backgroundElement" style={styles.form}>
              <ThemedView
                type="backgroundElement"
                style={[styles.formHeader, { borderBottomColor: theme.highlight }]}>
                <ThemedText type="smallBold">Details</ThemedText>
                {!isEditing && (
                  <Pressable
                    onPress={() => setIsEditing(true)}
                    disabled={isBusy}
                    accessibilityRole="button"
                    accessibilityLabel="Edit snap details"
                    style={({ pressed }) => [styles.editButton, { opacity: pressed ? 0.7 : 1 }]}>
                    <SymbolView
                      name={{ ios: 'pencil', android: 'edit', web: 'edit' }}
                      size={18}
                      tintColor={theme.highlight}
                    />
                    <ThemedText type="smallBold" themeColor="accent">
                      Edit
                    </ThemedText>
                  </Pressable>
                )}
                {isEditing && (
                  <Pressable
                    onPress={handleCancelEdit}
                    disabled={isSaving}
                    accessibilityRole="button"
                    accessibilityLabel="Cancel editing snap details"
                    style={({ pressed }) => [styles.editButton, { opacity: pressed ? 0.7 : 1 }] }>
                    <SymbolView
                      name={{ ios: 'xmark', android: 'close', web: 'close' }}
                      size={18}
                      tintColor={theme.highlight}
                    />
                    <ThemedText type="smallBold" themeColor="accent">
                      Cancel
                    </ThemedText>
                  </Pressable>
                )}
              </ThemedView>
              <ThemedText type="smallBold">Company name</ThemedText>
              {isEditing ? (
                <TextInput {...inputProps('companyName')} placeholder="Not found yet" />
              ) : (
                <ThemedText type="small" themeColor={form.companyName ? 'text' : 'textSecondary'}>
                  {form.companyName || 'Not found yet'}
                </ThemedText>
              )}

              <ThemedText type="smallBold">Type</ThemedText>
              {isEditing ? (
                <TradePicker value={form.companyType} onChange={setField('companyType')} disabled={isBusy} />
              ) : (
                <ThemedText type="small" themeColor={form.companyType ? 'text' : 'textSecondary'}>
                  {form.companyType || 'Not found yet'}
                </ThemedText>
              )}

              <ThemedText type="smallBold">Website</ThemedText>
              {isEditing ? (
                <ThemedView style={styles.websiteRow}>
                  <TextInput
                    {...inputProps('companyWebsite')}
                    placeholder="Not found yet"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    style={[inputProps('companyWebsite').style, styles.websiteInput]}
                  />
                  {!!snap.companyWebsite && (
                    <Pressable
                      onPress={() => Linking.openURL(websiteUrl(snap.companyWebsite!))}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Open website in browser"
                      style={({ pressed }) => [styles.websiteButton, { opacity: pressed ? 0.7 : 1 }]}>
                      <SymbolView
                        name={{ ios: 'safari', android: 'open_in_browser', web: 'open_in_browser' }}
                        size={20}
                        tintColor={theme.highlight}
                      />
                    </Pressable>
                  )}
                </ThemedView>
              ) : (
                <ThemedView style={styles.websiteRow}>
                  <ThemedText
                    type="small"
                    themeColor={form.companyWebsite ? 'text' : 'textSecondary'}
                    style={styles.websiteText}>
                    {form.companyWebsite || 'Not found yet'}
                  </ThemedText>
                  {!!snap.companyWebsite && (
                    <Pressable
                      onPress={() => Linking.openURL(websiteUrl(snap.companyWebsite!))}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel="Open website in browser"
                      style={({ pressed }) => [styles.websiteButton, { opacity: pressed ? 0.7 : 1 }]}>
                      <SymbolView
                        name={{ ios: 'safari', android: 'open_in_browser', web: 'open_in_browser' }}
                        size={20}
                        tintColor={theme.highlight}
                      />
                    </Pressable>
                  )}
                </ThemedView>
              )}

              <ThemedText type="smallBold">Phone number</ThemedText>
              {isEditing ? (
                <TextInput {...inputProps('companyPhone')} placeholder="Not found yet" keyboardType="phone-pad" />
              ) : (
                <ThemedText type="small" themeColor={form.companyPhone ? 'text' : 'textSecondary'}>
                  {form.companyPhone || 'Not found yet'}
                </ThemedText>
              )}

              <ThemedText type="smallBold">Email</ThemedText>
              {isEditing ? (
                <TextInput
                  {...inputProps('companyEmail')}
                  placeholder="Not found yet"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  autoComplete="email"
                />
              ) : (
                <ThemedText type="small" themeColor={form.companyEmail ? 'text' : 'textSecondary'}>
                  {form.companyEmail || 'Not found yet'}
                </ThemedText>
              )}

              <ThemedText type="smallBold">Description</ThemedText>
              {isEditing ? (
                <TextInput
                  {...inputProps('description')}
                  placeholder="Not found yet"
                  multiline
                  style={[inputProps('description').style, styles.multiline]}
                />
              ) : (
                <ThemedText type="small" themeColor={form.description ? 'text' : 'textSecondary'}>
                  {form.description || 'Not found yet'}
                </ThemedText>
              )}

              <ThemedText type="smallBold">Notes</ThemedText>
              {isEditing ? (
                <TextInput
                  {...inputProps('notes')}
                  placeholder="Add your own notes"
                  multiline
                  style={[inputProps('notes').style, styles.multiline]}
                />
              ) : (
                <ThemedText type="small" themeColor={form.notes ? 'text' : 'textSecondary'}>
                  {form.notes || 'No notes'}
                </ThemedText>
              )}

              <ThemedView style={[styles.favouriteRow, { backgroundColor: 'transparent' }]}>
                <ThemedText type="smallBold">Favourite</ThemedText>
                <FavouriteStar
                  isFavourite={snap.isFavourite}
                  onToggle={toggleFavourite}
                  size={28}
                />
              </ThemedView>

              <ThemedText type="smallBold">I&apos;ve used them</ThemedText>
              {isEditing ? (
                <ThemedView style={styles.binaryRow}>
                  {[{ value: false, label: 'No' }, { value: true, label: 'Yes' }].map((option) => (
                    <Pressable
                      key={option.label}
                      onPress={() => setForm((current) => ({ ...current, personallyUsed: option.value }))}
                      style={({ pressed }) => [
                        styles.binaryOption,
                        {
                          backgroundColor: form.personallyUsed === option.value ? theme.highlight : theme.background,
                          borderColor: theme.backgroundSelected,
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}>
                      <ThemedText
                        type="smallBold"
                        style={{ color: form.personallyUsed === option.value ? theme.onPrimaryIcon : theme.text }}>
                        {option.label}
                      </ThemedText>
                    </Pressable>
                  ))}
                </ThemedView>
              ) : (
                <ThemedText type="small">{form.personallyUsed ? 'Yes' : 'No'}</ThemedText>
              )}

              <ThemedText type="smallBold">Would you use them again?</ThemedText>
              {isEditing ? (
                <ThemedView style={styles.binaryRow}>
                  {WOULD_USE_AGAIN_OPTIONS.map((option) => (
                    <Pressable
                      key={option.value}
                      onPress={() => setForm((current) => ({ ...current, wouldUseAgain: option.value }))}
                      style={({ pressed }) => [
                        styles.binaryOption,
                        {
                          backgroundColor: form.wouldUseAgain === option.value ? theme.highlight : theme.background,
                          borderColor: theme.backgroundSelected,
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}>
                      <ThemedText type="smallBold" style={{ color: form.wouldUseAgain === option.value ? theme.onPrimaryIcon : theme.text }}>
                        {option.label}
                      </ThemedText>
                    </Pressable>
                  ))}
                </ThemedView>
              ) : (
                <ThemedText type="small">
                  {WOULD_USE_AGAIN_OPTIONS.find((option) => option.value === form.wouldUseAgain)?.label ?? 'Not set'}
                </ThemedText>
              )}

              <ThemedText type="smallBold">How did I find them?</ThemedText>
              {isEditing ? (
                <ChoicePicker
                  label="How did I find them?"
                  value={form.recommendationSource}
                  options={RECOMMENDATION_SOURCE_OPTIONS}
                  onChange={(value) => setForm((current) => ({ ...current, recommendationSource: value }))}
                  disabled={isBusy}
                />
              ) : (
                <ThemedText type="small">
                  {RECOMMENDATION_SOURCE_OPTIONS.find((option) => option.value === form.recommendationSource)?.label ?? 'Not set'}
                </ThemedText>
              )}

              <ThemedText type="smallBold">Uploaded at</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {uploaded}
              </ThemedText>

              <ThemedText type="smallBold">Location</ThemedText>
              {snap.location ? (
                <SnapsMap compact snaps={[snap]} onOpenSnap={() => undefined} />
              ) : (
                <ThemedText type="small" themeColor="textSecondary">
                  No location saved for this photo.
                </ThemedText>
              )}

              {savedMessage && <ThemedText type="small">{savedMessage}</ThemedText>}

              {isEditing && (
                <Pressable
                  onPress={handleSave}
                  disabled={!isDirty || isBusy}
                style={({ pressed }) => [
                  styles.button,
                  {
                    backgroundColor: theme.highlight,
                    opacity: !isDirty || isBusy ? 0.4 : pressed ? 0.7 : 1,
                  },
                ]}>
                {isSaving ? (
                  <ActivityIndicator color={theme.onPrimaryIcon} />
                ) : (
                  <ThemedText type="smallBold" style={{ color: theme.onPrimaryIcon }}>
                    Save Changes
                  </ThemedText>
                  )}
                </Pressable>
              )}
            </ThemedView>

            <ThemedView style={styles.photoWrap}>
              <Image
                source={snap.url ? { uri: snap.url } : undefined}
                style={[styles.photo, { backgroundColor: theme.backgroundElement }]}
                contentFit="contain"
                transition={150}
              />
              <Pressable
                onPress={handleReadAgain}
                disabled={isBusy || extractionRunning}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Read details from photo again"
                accessibilityHint="Replaces company name, type, website, phone, email and description. Notes are kept."
                style={({ pressed }) => [
                  styles.refreshButton,
                  {
                    backgroundColor: theme.highlight,
                    opacity: isBusy && !extractionRunning ? 0.5 : pressed ? 0.7 : 1,
                  },
                ]}>
                {extractionRunning ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <ThemedText style={styles.refreshIcon}>↻</ThemedText>
                )}
              </Pressable>
            </ThemedView>

          </ThemedView>
        </ScrollView>
      </KeyboardAvoidingView>

      <AppFooter active="snaps" />

      <AlbumPicker
        visible={pickingAlbums}
        snapId={snap.id}
        selectedIds={albumIds}
        onClose={() => setPickingAlbums(false)}
        onSaved={async () => {
          setPickingAlbums(false);
          await loadAlbums();
        }}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  photoFavouriteButton: {
    position: 'absolute',
    top: Spacing.two + 52,
    right: Spacing.two + 6,
  },
  container: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  centerFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  scroll: {
    alignItems: 'center',
    paddingVertical: Spacing.four,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    backgroundColor: 'transparent',
  },
  headerContactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    backgroundColor: 'transparent',
  },
  headerContactButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  photoWrap: {
    width: '100%',
  },
  refreshButton: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshIcon: {
    color: '#ffffff',
    fontSize: 22,
    lineHeight: 26,
  },
  photo: {
    width: '100%',
    height: 200,
    borderRadius: Spacing.three,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  actionButton: {
    flex: 0,
    width: 48,
    height: 48,
    aspectRatio: 1,
    borderRadius: 24,
    borderWidth: 1,
    padding: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  albumsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  albumAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  binaryRow: {
    flexDirection: 'row',
    gap: 0,
  },
  binaryOption: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusCard: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  websiteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    backgroundColor: 'transparent',
  },
  websiteInput: {
    flex: 1,
    marginBottom: 0,
  },
  websiteText: {
    flex: 1,
  },
  websiteButton: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    paddingBottom: Spacing.two,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  favouriteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  multiline: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  button: {
    marginTop: Spacing.two,
    borderRadius: 12,
    paddingVertical: Spacing.three,
    alignItems: 'center',
  },
  buttonText: {
    fontWeight: '600',
  },
});
