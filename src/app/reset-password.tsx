import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { FontFamily, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

const MIN_PASSWORD_LENGTH = 6;

type RecoveryTokens = {
  accessToken: string | null;
  refreshToken: string | null;
};

function decodeParam(value: string) {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
}

/** Reads Supabase recovery tokens from either the query string or URL fragment. */
function parseRecoveryTokens(url: string): RecoveryTokens {
  const sections: string[] = [];
  const queryStart = url.indexOf('?');
  const fragmentStart = url.indexOf('#');

  if (queryStart >= 0) {
    const queryEnd = fragmentStart > queryStart ? fragmentStart : url.length;
    sections.push(url.slice(queryStart + 1, queryEnd));
  }
  if (fragmentStart >= 0) sections.push(url.slice(fragmentStart + 1));

  const params: Record<string, string> = {};
  for (const section of sections) {
    for (const part of section.split('&')) {
      const separator = part.indexOf('=');
      if (separator < 0) continue;
      params[decodeParam(part.slice(0, separator))] = decodeParam(part.slice(separator + 1));
    }
  }

  return {
    accessToken: params.access_token ?? null,
    refreshToken: params.refresh_token ?? null,
  };
}

export default function ResetPasswordScreen() {
  const theme = useTheme();
  const url = Linking.useLinkingURL();
  const [isPreparing, setIsPreparing] = useState(true);
  const [isReady, setIsReady] = useState(false);
  const [preparationError, setPreparationError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmationPassword, setConfirmationPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmationPassword, setShowConfirmationPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isComplete, setIsComplete] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const restoreRecoverySession = async () => {
      if (!url) {
        setPreparationError('Open the password reset link from your email to continue.');
        setIsPreparing(false);
        return;
      }

      const { accessToken, refreshToken } = parseRecoveryTokens(url);
      if (!accessToken || !refreshToken) {
        setPreparationError('This password reset link is missing or invalid. Request a new link.');
        setIsPreparing(false);
        return;
      }

      const { error: sessionError } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (cancelled) return;

      if (sessionError) {
        setPreparationError(sessionError.message);
      } else {
        setIsReady(true);
      }
      setIsPreparing(false);
    };

    void restoreRecoverySession();
    return () => {
      cancelled = true;
    };
  }, [url]);

  const inputStyle = [
    styles.input,
    { color: theme.text, backgroundColor: theme.background, borderColor: theme.backgroundSelected },
  ];
  const passwordsMatch = password === confirmationPassword;
  const canSave =
    isReady &&
    password.length >= MIN_PASSWORD_LENGTH &&
    passwordsMatch &&
    !isSaving;

  const updatePassword = async () => {
    if (!canSave) return;
    setIsSaving(true);
    setError(null);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(updateError.message);
    } else {
      setPassword('');
      setConfirmationPassword('');
      setIsComplete(true);
    }
    setIsSaving(false);
  };

  const goToLogin = () => router.replace('/');

  return (
    <ThemedView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.keyboardAvoider}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled">
          <SafeAreaView style={styles.safeArea}>
            <ThemedView type="backgroundElement" style={styles.card}>
              <ThemedText type="title" style={styles.title}>
                Reset password
              </ThemedText>
              {isPreparing ? (
                <ActivityIndicator color={theme.textSecondary} />
              ) : preparationError ? (
                <>
                  <ThemedText type="small" style={styles.message}>
                    {preparationError}
                  </ThemedText>
                  <Pressable
                    onPress={goToLogin}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.button,
                      { backgroundColor: theme.primary, opacity: pressed ? 0.7 : 1 },
                    ]}>
                    <ThemedText style={[styles.buttonText, { color: theme.onPrimary }]}>
                      Back to login
                    </ThemedText>
                  </Pressable>
                </>
              ) : isComplete ? (
                <>
                  <ThemedText type="small" style={styles.message}>
                    Your password has been updated.
                  </ThemedText>
                  <Pressable
                    onPress={() => router.replace('/snaps')}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.button,
                      { backgroundColor: theme.primary, opacity: pressed ? 0.7 : 1 },
                    ]}>
                    <ThemedText style={[styles.buttonText, { color: theme.onPrimary }]}>
                      Continue to SnapIt
                    </ThemedText>
                  </Pressable>
                </>
              ) : (
                <>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.message}>
                    Choose a new password with at least {MIN_PASSWORD_LENGTH} characters.
                  </ThemedText>

                  <ThemedText type="small">New password</ThemedText>
                  <ThemedView
                    type="backgroundElement"
                    style={[
                      styles.inputRow,
                      styles.passwordInputRow,
                      { backgroundColor: theme.background, borderColor: theme.backgroundSelected },
                    ]}>
                    <TextInput
                      style={[inputStyle, styles.inputFlex, styles.passwordInput]}
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Choose a new password"
                      placeholderTextColor={theme.textSecondary}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoComplete="new-password"
                      textContentType="newPassword"
                      returnKeyType="next"
                      editable={!isSaving}
                    />
                    <Pressable
                      onPress={() => setShowPassword((value) => !value)}
                      disabled={isSaving}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={showPassword ? 'Hide new password' : 'Show new password'}
                      accessibilityState={{ checked: showPassword }}
                      style={({ pressed }) => [
                        styles.visibilityButton,
                        pressed && styles.pressedButton,
                      ]}>
                      <SymbolView
                        name={{
                          ios: showPassword ? 'eye.slash' : 'eye',
                          android: showPassword ? 'visibility_off' : 'visibility',
                          web: showPassword ? 'visibility_off' : 'visibility',
                        }}
                        size={22}
                        tintColor={theme.textSecondary}
                      />
                    </Pressable>
                  </ThemedView>

                  <ThemedText type="small">Confirm new password</ThemedText>
                  <ThemedView
                    type="backgroundElement"
                    style={[
                      styles.inputRow,
                      styles.passwordInputRow,
                      { backgroundColor: theme.background, borderColor: theme.backgroundSelected },
                    ]}>
                    <TextInput
                      style={[inputStyle, styles.inputFlex, styles.passwordInput]}
                      value={confirmationPassword}
                      onChangeText={setConfirmationPassword}
                      placeholder="Re-enter your new password"
                      placeholderTextColor={theme.textSecondary}
                      secureTextEntry={!showConfirmationPassword}
                      autoCapitalize="none"
                      autoComplete="new-password"
                      textContentType="newPassword"
                      returnKeyType="go"
                      onSubmitEditing={updatePassword}
                      editable={!isSaving}
                    />
                    <Pressable
                      onPress={() => setShowConfirmationPassword((value) => !value)}
                      disabled={isSaving}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={
                        showConfirmationPassword
                          ? 'Hide confirmation password'
                          : 'Show confirmation password'
                      }
                      accessibilityState={{ checked: showConfirmationPassword }}
                      style={({ pressed }) => [
                        styles.visibilityButton,
                        pressed && styles.pressedButton,
                      ]}>
                      <SymbolView
                        name={{
                          ios: showConfirmationPassword ? 'eye.slash' : 'eye',
                          android: showConfirmationPassword ? 'visibility_off' : 'visibility',
                          web: showConfirmationPassword ? 'visibility_off' : 'visibility',
                        }}
                        size={22}
                        tintColor={theme.textSecondary}
                      />
                    </Pressable>
                  </ThemedView>

                  {confirmationPassword.length > 0 && !passwordsMatch && (
                    <ThemedText type="small" style={[styles.error, { color: theme.danger }]}>
                      Passwords do not match.
                    </ThemedText>
                  )}
                  {error && (
                    <ThemedText type="small" style={[styles.error, { color: theme.danger }]}>
                      {error}
                    </ThemedText>
                  )}
                  <Pressable
                    onPress={updatePassword}
                    disabled={!canSave}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.button,
                      {
                        backgroundColor: theme.primary,
                        opacity: !canSave ? 0.4 : pressed ? 0.7 : 1,
                      },
                    ]}>
                    {isSaving ? (
                      <ActivityIndicator color={theme.onPrimaryIcon} />
                    ) : (
                      <ThemedText style={[styles.buttonText, { color: theme.onPrimary }]}>
                        Update password
                      </ThemedText>
                    )}
                  </Pressable>
                </>
              )}
            </ThemedView>
          </SafeAreaView>
        </ScrollView>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    flexDirection: 'row',
  },
  keyboardAvoider: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
    width: '100%',
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: MaxContentWidth,
  },
  card: {
    width: '100%',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
    borderRadius: Spacing.four,
  },
  title: {
    textAlign: 'center',
    marginBottom: Spacing.two,
  },
  message: {
    textAlign: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + Spacing.one,
    fontSize: 16,
    fontFamily: FontFamily.regular,
    marginBottom: Spacing.two,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInputRow: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  inputFlex: {
    flex: 1,
  },
  passwordInput: {
    borderWidth: 0,
    borderRadius: 0,
    backgroundColor: 'transparent',
    marginBottom: 0,
    paddingRight: Spacing.one,
  },
  visibilityButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
  },
  pressedButton: {
    opacity: 0.6,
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
  error: {},
});
