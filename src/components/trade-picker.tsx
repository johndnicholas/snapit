import { useMemo, useState } from 'react';
import { Modal, Pressable, SectionList, StyleSheet, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FontFamily, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { findTrade, searchTrades, TRADE_CATEGORIES } from '@/lib/trades';

type Props = {
  /** Current value: a trade name, a custom type, or empty. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

/** A field that opens a searchable list of trades. Custom types can be typed in. */
export function TradePicker({ value, onChange, disabled }: Props) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const sections = useMemo(() => {
    const matches = searchTrades(query);
    return TRADE_CATEGORIES.map((category) => ({
      title: category,
      data: matches.filter((t) => t.category === category),
    })).filter((s) => s.data.length);
  }, [query]);

  const trimmed = query.trim();
  const canUseCustom = !!trimmed && !findTrade(trimmed);
  const isCustomValue = !!value && !findTrade(value);

  const close = () => {
    setOpen(false);
    setQuery('');
  };
  const choose = (next: string) => {
    onChange(next);
    close();
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`Type: ${value || 'not set'}. Change type`}
        style={({ pressed }) => [
          styles.field,
          {
            backgroundColor: theme.background,
            borderColor: theme.backgroundSelected,
            opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
          },
        ]}>
        <ThemedText themeColor={value ? 'text' : 'textSecondary'} style={styles.fieldText}>
          {value || 'Choose a type'}
        </ThemedText>
        <ThemedText themeColor="textSecondary">▾</ThemedText>
      </Pressable>
      {isCustomValue && (
        <ThemedText type="small" themeColor="textSecondary">
          Custom type (not in the list).
        </ThemedText>
      )}

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
        <ThemedView style={styles.modal}>
          <SafeAreaView style={styles.modalInner} edges={['top', 'bottom', 'left', 'right']}>
            <ThemedView style={styles.modalHeader}>
              <ThemedText type="subtitle" style={styles.modalTitle}>
                Type
              </ThemedText>
              <Pressable onPress={close} hitSlop={8}>
                <ThemedText type="linkPrimary">Cancel</ThemedText>
              </Pressable>
            </ThemedView>

            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search, e.g. plumber, boiler, nails"
              placeholderTextColor={theme.textSecondary}
              autoFocus
              autoCorrect={false}
              clearButtonMode="while-editing"
              returnKeyType="done"
              style={[
                styles.search,
                {
                  color: theme.text,
                  backgroundColor: theme.backgroundElement,
                },
              ]}
            />

            <SectionList
              sections={sections}
              keyExtractor={(t) => t.id}
              keyboardShouldPersistTaps="handled"
              stickySectionHeadersEnabled
              ListHeaderComponent={
                <>
                  {canUseCustom && (
                    <OptionRow label={`Use “${trimmed}”`} hint="Custom type" onPress={() => choose(trimmed)} />
                  )}
                  {!!value && !query && (
                    <OptionRow label="Clear type" hint="Leave it empty" onPress={() => choose('')} />
                  )}
                </>
              }
              ListEmptyComponent={
                !canUseCustom ? (
                  <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
                    No matching types.
                  </ThemedText>
                ) : undefined
              }
              renderSectionHeader={({ section }) => (
                <ThemedView style={styles.sectionHeader}>
                  <ThemedText type="smallBold" themeColor="textSecondary">
                    {section.title}
                  </ThemedText>
                </ThemedView>
              )}
              renderItem={({ item }) => (
                <OptionRow
                  label={item.name}
                  selected={item.name === value}
                  onPress={() => choose(item.name)}
                />
              )}
            />
          </SafeAreaView>
        </ThemedView>
      </Modal>
    </>
  );
}

function OptionRow({
  label,
  hint,
  selected,
  onPress,
}: {
  label: string;
  hint?: string;
  selected?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.option,
        { borderColor: theme.backgroundSelected },
        pressed && { backgroundColor: theme.backgroundElement },
      ]}>
      <ThemedView style={styles.optionText}>
        <ThemedText type={selected ? 'smallBold' : 'default'}>{label}</ThemedText>
        {hint && (
          <ThemedText type="small" themeColor="textSecondary">
            {hint}
          </ThemedText>
        )}
      </ThemedView>
      {selected && <ThemedText type="smallBold">✓</ThemedText>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + Spacing.one,
    marginBottom: Spacing.one,
  },
  fieldText: {
    flex: 1,
    fontSize: 16,
    fontFamily: FontFamily.regular,
  },
  modal: {
    flex: 1,
    alignItems: 'center',
  },
  modalInner: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: Spacing.three,
  },
  modalTitle: {
    flex: 1,
  },
  search: {
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + Spacing.one,
    fontSize: 16,
    fontFamily: FontFamily.regular,
  },
  sectionHeader: {
    paddingTop: Spacing.three,
    paddingBottom: Spacing.one,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionText: {
    flex: 1,
    gap: Spacing.half,
  },
  empty: {
    paddingVertical: Spacing.four,
    textAlign: 'center',
  },
});
