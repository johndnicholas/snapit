import * as Linking from 'expo-linking';

import { supabase } from '@/lib/supabase';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string) {
  return EMAIL_PATTERN.test(email.trim());
}

/**
 * Asks Supabase whether an account already exists for this email.
 * Uses the `email_exists` database function (supabase/migrations/*_email_exists.sql).
 */
export async function checkEmailExists(email: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('email_exists', { p_email: email.trim() });
  if (error) throw error;
  return data === true;
}

/** Sends a password recovery email that returns to the app's reset screen. */
export async function sendPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: Linking.createURL('reset-password'),
  });
  if (error) throw error;
}
