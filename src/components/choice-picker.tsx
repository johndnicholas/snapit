import { useState } from 'react';
import { Modal, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Option<T extends number> = { value: T; label: string };

type Props<T extends number> = {
  label: string;
  value: T | null;
  options: readonly Option<T>[];
  onChange: (value: T | null) => void;
  disabled?: boolean;
  placeholder?: string;
};

export function ChoicePicker<T extends number>({
  label,
  value,
  options,
  onChange,
  disabled,
  placeholder = 'Not set',
}: Props<T>) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value)?.label;

  const close = () => setOpen(false);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected ?? placeholder}. Change ${label.toLowerCase()}`}
        style={({ pressed }) => [
          styles.field,
          {
            backgroundColor: theme.background,
            borderColor: theme.backgroundSelected,
            opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
          },
        ]}>
        <ThemedText themeColor={selected ? 'text' : 'textSecondary'} style={styles.fieldText}>
          {selected ?? placeholder}
        </ThemedText>
        <ThemedText themeColor="textSecondary">▾</ThemedText>
      </Pressable>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
        <ThemedView style={styles.modal}>
          <SafeAreaView style={styles.modalInner} edges={['top', 'bottom', 'left', 'right']}>
            <ThemedView style={styles.header}>
              <ThemedText type="subtitle">{label}</ThemedText>
              <Pressable onPress={close} hitSlop={8}>
                <ThemedText type="linkPrimary">Cancel</ThemedText>
              </Pressable>
            </ThemedView>
            {value !== null && (
              <OptionRow label="Clear" selected={false} onPress={() => { onChange(null); close(); }} />
            )}
            {options.map((option) => (
              <OptionRow
                key={option.value}
                label={option.label}
                selected={option.value === value}
                onPress={() => { onChange(option.value); close(); }}
              />
            ))}
          </SafeAreaView>
        </ThemedView>
      </Modal>
    </>
  );
}

function OptionRow({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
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
      <ThemedText type={selected ? 'smallBold' : 'small'}>{label}</ThemedText>
      {selected && <ThemedText type="smallBold" style={{ color: theme.highlight }}>✓</ThemedText>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldText: { fontSize: 16 },
  modal: { flex: 1, alignItems: 'center' },
  modalInner: { flex: 1, width: '100%', maxWidth: MaxContentWidth, paddingHorizontal: Spacing.four },
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  option: {
    minHeight: 48,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
