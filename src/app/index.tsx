import { SymbolView } from 'expo-symbols';
import { useRef, useState, type ComponentRef } from 'react';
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

import { AnimatedIcon } from '@/components/animated-icon';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WebBadge } from '@/components/web-badge';
import { FontFamily, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { checkEmailExists, isValidEmail, sendPasswordReset } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { logUserAction } from '@/lib/user-logs';

type Mode = 'signIn' | 'signUp';
type EmailStatus = 'unchecked' | 'checking' | 'checked';
type EmailCheckResult = { mode: Mode; exists: boolean | null };

const MIN_PASSWORD_LENGTH = 6;

export default function HomeScreen() {
  const theme = useTheme();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const confirmationPasswordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmationPassword, setConfirmationPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmationPassword, setShowConfirmationPassword] = useState(false);
  const [mode, setMode] = useState<Mode>('signIn');
  const [emailStatus, setEmailStatus] = useState<EmailStatus>('unchecked');
  const [emailExists, setEmailExists] = useState<boolean | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [canResetPassword, setCanResetPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Ignore results from an older check if the email has changed since.
  const latestCheck = useRef(0);

  const isSignUp = mode === 'signUp';
  const emailValid = isValidEmail(email);
  const passwordValid = isSignUp ? password.length >= MIN_PASSWORD_LENGTH : password.length > 0;
  const passwordsMatch = !isSignUp || password === confirmationPassword;
  const canSubmit =
    emailValid &&
    passwordValid &&
    passwordsMatch &&
    emailStatus !== 'checking' &&
    !isSubmitting &&
    !isSendingReset;

  const handleEmailChange = (value: string) => {
    setEmail(value);
    latestCheck.current += 1;
    setEmailStatus('unchecked');
    setEmailExists(null);
    setMode('signIn');
    setConfirmationPassword('');
    setCanResetPassword(false);
    setEmailError(null);
    setError(null);
    setNotice(null);
  };

  /** Called once the user has finished the email field. Returns the resulting mode and lookup result. */
  const checkEmail = async (): Promise<EmailCheckResult | null> => {
    const trimmed = email.trim();
    if (!trimmed) return null;
    if (!isValidEmail(trimmed)) {
      setEmailError('Enter a valid email address.');
      return null;
    }
    if (emailStatus === 'checked') return { mode, exists: emailExists };

    const checkId = ++latestCheck.current;
    setEmailStatus('checking');
    try {
      const exists = await checkEmailExists(trimmed);
      if (checkId !== latestCheck.current) return null;
      const nextMode: Mode = exists ? 'signIn' : 'signUp';
      setEmailExists(exists);
      setMode(nextMode);
      setEmailStatus('checked');
      return { mode: nextMode, exists };
    } catch (e) {
      if (checkId !== latestCheck.current) return null;
      // If the check isn't available, fall back to a normal login.
      console.warn('Could not check email', e);
      setEmailExists(null);
      setMode('signIn');
      setEmailStatus('checked');
      return { mode: 'signIn', exists: null };
    }
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const checkResult =
      emailStatus === 'checked' ? { mode, exists: emailExists } : await checkEmail();
    if (!checkResult) return;
    const currentMode = checkResult.mode;
    // The check may have just switched us to sign-up; re-check the password rules.
    if (currentMode === 'signUp' && password.length < MIN_PASSWORD_LENGTH) return;
    if (currentMode === 'signUp' && password !== confirmationPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    setCanResetPassword(false);
    setError(null);
    setNotice(null);

    if (currentMode === 'signIn') {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(signInError.message);
        setCanResetPassword(checkResult.exists === true && signInError.code === 'invalid_credentials');
      } else {
        void logUserAction(0).catch((loggingError) => console.warn('Could not record login', loggingError));
      }
    } else {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (signUpError) {
        setError(signUpError.message);
      } else if (data.session) {
        void logUserAction(0).catch((loggingError) => console.warn('Could not record login', loggingError));
      } else if (!data.session) {
        // Email confirmation is on: no session until the user clicks the link.
        setNotice(`Account created. Check ${email.trim()} for a confirmation link, then log in.`);
        setPassword('');
        setConfirmationPassword('');
        setMode('signIn');
      }
    }

    setIsSubmitting(false);
    // With a session, the root layout routes to /snaps automatically.
  };

  const handlePasswordReset = async () => {
    if (emailExists !== true || isSendingReset || !isValidEmail(email)) return;

    setIsSendingReset(true);
    setError(null);
    setNotice(null);
    try {
      await sendPasswordReset(email);
      setCanResetPassword(false);
      setNotice('If this email has an account, check your email for a password reset link.');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setCanResetPassword(true);
    } finally {
      setIsSendingReset(false);
    }
  };

  const inputStyle = [
    styles.input,
    { color: theme.text, backgroundColor: theme.background, borderColor: theme.backgroundSelected },
  ];

  const buttonLabel = isSignUp ? 'Create account' : 'Log in';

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
            <ThemedView style={styles.heroSection}>
              <AnimatedIcon />
              <ThemedText type="title" style={styles.title}>
                Welcome to{'\u00A0'}
                <ThemedText type="title" style={{ color: theme.primary }}>
                  SnapIt
                </ThemedText>
              </ThemedText>
            </ThemedView>

            <ThemedView type="backgroundElement" style={styles.formContainer}>
              <ThemedText type="small">Email</ThemedText>
              <ThemedView type="backgroundElement" style={styles.inputRow}>
                <TextInput
                  style={[inputStyle, styles.inputFlex]}
                  value={email}
                  onChangeText={handleEmailChange}
                  onBlur={checkEmail}
                  onSubmitEditing={async () => {
                    if (await checkEmail()) passwordRef.current?.focus();
                  }}
                  placeholder="you@example.com"
                  placeholderTextColor={theme.textSecondary}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  returnKeyType="next"
                  submitBehavior="submit"
                  editable={!isSubmitting}
                />
                {emailStatus === 'checking' && (
                  <ActivityIndicator style={styles.inputSpinner} color={theme.textSecondary} />
                )}
              </ThemedView>
              {emailError ? (
                <ThemedText type="small" style={[styles.error, { color: theme.danger }]}>
                  {emailError}
                </ThemedText>
              ) : (
                isSignUp && (
                  <ThemedText type="small" themeColor="textSecondary">
                    No account found for this email. Choose a password to create one.
                  </ThemedText>
                )
              )}

              <ThemedText type="small">Password</ThemedText>
              <ThemedView
                type="backgroundElement"
                style={[
                  styles.inputRow,
                  styles.passwordInputRow,
                  { backgroundColor: theme.background, borderColor: theme.backgroundSelected },
                ]}>
                <TextInput
                  ref={passwordRef}
                  style={[inputStyle, styles.inputFlex, styles.passwordInput]}
                  value={password}
                  onChangeText={setPassword}
                  placeholder={isSignUp ? 'Choose a password' : 'Enter your password'}
                  placeholderTextColor={theme.textSecondary}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete={isSignUp ? 'new-password' : 'current-password'}
                  textContentType={isSignUp ? 'newPassword' : 'password'}
                  onSubmitEditing={
                    isSignUp ? () => confirmationPasswordRef.current?.focus() : handleSubmit
                  }
                  editable={!isSubmitting}
                />
                <Pressable
                  onPress={() => setShowPassword((value) => !value)}
                  disabled={isSubmitting}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  accessibilityState={{ checked: showPassword }}
                  style={({ pressed }) => [styles.visibilityButton, pressed && styles.pressedButton]}>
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
              {isSignUp && (
                <>
                  <ThemedText type="small">Confirm password</ThemedText>
                  <ThemedView
                    type="backgroundElement"
                    style={[
                      styles.inputRow,
                      styles.passwordInputRow,
                      { backgroundColor: theme.background, borderColor: theme.backgroundSelected },
                    ]}>
                    <TextInput
                      ref={confirmationPasswordRef}
                      style={[inputStyle, styles.inputFlex, styles.passwordInput]}
                      value={confirmationPassword}
                      onChangeText={setConfirmationPassword}
                      placeholder="Re-enter your password"
                      placeholderTextColor={theme.textSecondary}
                      secureTextEntry={!showConfirmationPassword}
                      autoCapitalize="none"
                      autoComplete="new-password"
                      textContentType="newPassword"
                      returnKeyType="go"
                      onSubmitEditing={handleSubmit}
                      editable={!isSubmitting}
                    />
                    <Pressable
                      onPress={() => setShowConfirmationPassword((value) => !value)}
                      disabled={isSubmitting}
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
                  <ThemedText type="small" themeColor="textSecondary">
                    At least {MIN_PASSWORD_LENGTH} characters.
                  </ThemedText>
                </>
              )}

              {error && (
                <ThemedText type="small" style={[styles.error, { color: theme.danger }]}>
                  {error}
                </ThemedText>
              )}
              {!isSignUp && canResetPassword && (
                <Pressable
                  onPress={handlePasswordReset}
                  disabled={isSendingReset}
                  accessibilityRole="button"
                  accessibilityLabel="Send a password reset link"
                  style={({ pressed }) => [styles.resetLink, pressed && styles.pressedButton]}>
                  {isSendingReset ? (
                    <ActivityIndicator size="small" color={theme.accent} />
                  ) : (
                    <ThemedText type="linkPrimary">Forgot your password? Send a reset link</ThemedText>
                  )}
                </Pressable>
              )}
              {notice && <ThemedText type="small">{notice}</ThemedText>}

              <Pressable
                onPress={handleSubmit}
                disabled={!canSubmit}
                style={({ pressed }) => [
                  styles.button,
                  { backgroundColor: theme.primary, opacity: !canSubmit ? 0.4 : pressed ? 0.7 : 1 },
                ]}>
                {isSubmitting ? (
                  <ActivityIndicator color={theme.onPrimaryIcon} />
                ) : (
                  <ThemedText style={[styles.buttonText, { color: theme.onPrimary }]}>
                    {buttonLabel}
                  </ThemedText>
                )}
              </Pressable>
            </ThemedView>

            {Platform.OS === 'web' && <WebBadge />}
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
  // Fills the screen when there's room, and scrolls when there isn't (e.g. landscape).
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
  },
  safeArea: {
    flex: 1,
    width: '100%',
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    gap: Spacing.three,
    paddingBottom: Spacing.three,
    maxWidth: MaxContentWidth,
  },
  heroSection: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
  title: {
    textAlign: 'center',
  },
  formContainer: {
    gap: Spacing.two,
    alignSelf: 'stretch',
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
    marginBottom: Spacing.two,
  },
  button: {
    marginTop: Spacing.two,
    borderRadius: 12,
    paddingVertical: Spacing.three,
    alignItems: 'center',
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
  resetLink: {
    alignSelf: 'flex-start',
    paddingVertical: Spacing.one,
  },
  inputSpinner: {
    position: 'absolute',
    right: Spacing.three,
    top: 0,
    bottom: Spacing.two,
  },
  error: {},
  buttonText: {
    fontWeight: '600',
  },
});
