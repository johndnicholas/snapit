import { router, Stack } from 'expo-router';
import { useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountButton } from '@/components/account-button';
import { AppFooter } from '@/components/app-footer';
import { ChoicePicker } from '@/components/choice-picker';
import { SnapitBrand } from '@/components/snapit-brand';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TradePicker } from '@/components/trade-picker';
import { FontFamily, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { validEmail, validPhone } from '@/lib/contact';
import {
    createManualSnap,
    type RecommendationSource,
    type WouldUseAgain,
} from '@/lib/snaps';

function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object') {
    const value = error as { message?: unknown; details?: unknown; hint?: unknown; code?: unknown };
    const parts = [value.message, value.details, value.hint, value.code]
      .filter((part): part is string => typeof part === 'string' && part.length > 0);
    if (parts.length) {
      const message = parts.join('\n');
      if (message.toLowerCase().includes('storage_path') && message.toLowerCase().includes('not-null')) {
        return 'Manual snaps are not enabled in the database yet. Run the manual snaps migration in Supabase.';
      }
      return message;
    }
  }
  return String(error);
}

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

const EMPTY_FORM: Form = {
  companyName: '',
  companyType: 'Other',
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

export default function NewManualSnapScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setText = (field: keyof Pick<Form, 'companyName' | 'companyType' | 'companyWebsite' | 'companyPhone' | 'companyEmail' | 'description' | 'notes'>) =>
    (value: string) => setForm((current) => ({ ...current, [field]: value }));

  const inputProps = (field: keyof Pick<Form, 'companyName' | 'companyWebsite' | 'companyPhone' | 'companyEmail' | 'description' | 'notes'>) => ({
    value: form[field],
    onChangeText: setText(field),
    placeholderTextColor: theme.textSecondary,
    editable: !isSaving,
    style: [styles.input, { color: theme.text, backgroundColor: theme.background, borderColor: theme.backgroundSelected }],
  });

  const save = async () => {
    if (isSaving) return;
    if (!form.companyName.trim()) {
      setError('Company name is required.');
      return;
    }
    if (form.companyPhone.trim() && !validPhone(form.companyPhone)) {
      setError('Enter a valid telephone number, including only digits, spaces and standard separators.');
      return;
    }
    if (form.companyEmail.trim() && !validEmail(form.companyEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const value = (text: string) => text.trim() || null;
      await createManualSnap({
        companyName: value(form.companyName),
        companyType: value(form.companyType) ?? 'Other',
        companyWebsite: value(form.companyWebsite),
        companyPhone: value(form.companyPhone),
        companyEmail: value(form.companyEmail),
        description: value(form.description),
        notes: value(form.notes),
        personallyUsed: form.personallyUsed,
        wouldUseAgain: form.wouldUseAgain,
        recommendationSource: form.recommendationSource,
      });
      router.replace('/snaps');
    } catch (saveError) {
      setError(errorMessage(saveError));
      setIsSaving(false);
    }
  };

  const canSave = !isSaving;

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <ThemedView style={[styles.header, { paddingTop: insets.top + Spacing.one }]}> 
        <SnapitBrand title="New snap" onPress={() => router.replace('/snaps')} />
        <AccountButton />
      </ThemedView>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.five }]}
          keyboardShouldPersistTaps="handled">
          <ThemedView type="backgroundElement" style={styles.form}>
            <ThemedText type="smallBold">Company name *</ThemedText>
            <TextInput {...inputProps('companyName')} placeholder="Company name" autoCapitalize="words" />

            <ThemedText type="smallBold">Type</ThemedText>
            <TradePicker value={form.companyType} onChange={setText('companyType')} disabled={isSaving} />

            <ThemedText type="smallBold">Website</ThemedText>
            <TextInput {...inputProps('companyWebsite')} placeholder="Website" autoCapitalize="none" autoCorrect={false} keyboardType="url" />

            <ThemedText type="smallBold">Phone number</ThemedText>
            <TextInput {...inputProps('companyPhone')} placeholder="Phone number" keyboardType="phone-pad" />

            <ThemedText type="smallBold">Email</ThemedText>
            <TextInput {...inputProps('companyEmail')} placeholder="Email" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />

            <ThemedText type="smallBold">Description</ThemedText>
            <TextInput {...inputProps('description')} placeholder="Description" multiline style={[inputProps('description').style, styles.multiline]} />

            <ThemedText type="smallBold">Notes</ThemedText>
            <TextInput {...inputProps('notes')} placeholder="Notes" multiline style={[inputProps('notes').style, styles.multiline]} />

            <ThemedText type="smallBold">I&apos;ve used them</ThemedText>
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
                  <ThemedText type="smallBold" style={{ color: form.personallyUsed === option.value ? theme.onPrimaryIcon : theme.text }}>
                    {option.label}
                  </ThemedText>
                </Pressable>
              ))}
            </ThemedView>

            <ThemedText type="smallBold">Would you use them again?</ThemedText>
            <ThemedView style={[styles.binaryRow, styles.segmentedContainer, { borderColor: theme.backgroundSelected }]}>
              {WOULD_USE_AGAIN_OPTIONS.map((option, index) => (
                <Pressable
                  key={option.value}
                  onPress={() => setForm((current) => ({ ...current, wouldUseAgain: option.value }))}
                  style={({ pressed }) => [
                    styles.binaryOption,
                    styles.wouldUseOption,
                    styles.segmentedOption,
                    index < WOULD_USE_AGAIN_OPTIONS.length - 1 && {
                      borderRightWidth: 1,
                      borderRightColor: theme.backgroundSelected,
                    },
                    { backgroundColor: form.wouldUseAgain === option.value ? theme.highlight : theme.background, opacity: pressed ? 0.7 : 1 },
                  ]}>
                  <ThemedText type="smallBold" style={{ color: form.wouldUseAgain === option.value ? theme.onPrimaryIcon : theme.text }}>
                    {option.label}
                  </ThemedText>
                </Pressable>
              ))}
            </ThemedView>

            <ThemedText type="smallBold">How did I find them?</ThemedText>
            <ChoicePicker
              label="How did I find them?"
              value={form.recommendationSource}
              options={RECOMMENDATION_SOURCE_OPTIONS}
              onChange={(value) => setForm((current) => ({ ...current, recommendationSource: value }))}
              disabled={isSaving}
            />

            {error && <ThemedText type="small" style={{ color: theme.danger }}>{error}</ThemedText>}

            <Pressable
              onPress={() => void save()}
              disabled={!canSave}
              style={({ pressed }) => [
                styles.saveButton,
                { backgroundColor: theme.highlight, opacity: !canSave ? 0.4 : pressed ? 0.7 : 1 },
              ]}>
              {isSaving ? <ActivityIndicator color={theme.onPrimaryIcon} /> : <ThemedText type="smallBold" style={{ color: theme.onPrimaryIcon }}>Save snap</ThemedText>}
            </Pressable>
          </ThemedView>
        </ScrollView>
      </KeyboardAvoidingView>
      <AppFooter active="snaps" />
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
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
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
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  binaryRow: { flexDirection: 'row', gap: 0 },
  binaryOption: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedContainer: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  segmentedOption: {
    borderWidth: 0,
    borderRadius: 0,
  },
  wouldUseOption: {
    minHeight: 36,
    paddingVertical: 0,
  },
  segmentedJoin: {
    marginLeft: -1,
  },
  segmentedFirst: {
    borderTopLeftRadius: 12,
    borderBottomLeftRadius: 12,
  },
  segmentedLast: {
    borderTopRightRadius: 12,
    borderBottomRightRadius: 12,
  },
  saveButton: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.two,
  },
});
