import { Linking } from 'react-native';

/** Strips everything except digits and a leading +, and drops the UK "(0)" in "+44 (0)7…". */
function normalisePhone(raw: string): string {
  const withoutTrunk = raw.replace(/\(\s*0\s*\)/g, '');
  const plus = withoutTrunk.trim().startsWith('+') ? '+' : '';
  return plus + withoutTrunk.replace(/\D/g, '');
}

const PHONE_PATTERN = /^\+?[0-9\s().-]+$/;

/** A trimmed telephone number containing 6–15 digits, or null if invalid. */
export function validPhone(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value || !PHONE_PATTERN.test(value)) return null;
  const number = normalisePhone(value);
  const digits = number.replace('+', '');
  return digits.length >= 6 && digits.length <= 15 ? number : null;
}

/** The number in a form the phone dialler accepts, or null if it doesn't look like a number. */
export function dialableNumber(raw: string | null | undefined): string | null {
  return validPhone(raw);
}

/**
 * True for UK mobile numbers, which start 07 (or +44 7 / 0044 7 / 44 7) and have
 * 11 digits in national format. Other numbers (landlines, 0800, etc.) can't take texts.
 */
export function isUkMobile(raw: string | null | undefined): boolean {
  const number = dialableNumber(raw);
  if (!number) return false;
  return /^(?:07|\+447|00447|447)\d{9}$/.test(number);
}

const EMAIL_PATTERN = /^[^\s@<>()]+@[^\s@<>()]+\.[^\s@<>()]+$/;

/** A trimmed email address, or null if it doesn't look like one. */
export function validEmail(raw: string | null | undefined): string | null {
  const email = raw?.trim().replace(/^mailto:/i, '');
  return email && EMAIL_PATTERN.test(email) ? email : null;
}

async function open(url: string, what: string) {
  try {
    await Linking.openURL(url);
  } catch {
    throw new Error(`Couldn’t open ${what} on this device. (The iOS Simulator can’t make calls, send texts or open Mail.)`);
  }
}

/** Opens the email app with a new message to this address. */
export function emailCompany(email: string, subject?: string) {
  const query = subject ? `?subject=${encodeURIComponent(subject)}` : '';
  return open(`mailto:${email}${query}`, 'your email app');
}

/** Opens Messages with a new text to this number. */
export function textCompany(number: string) {
  return open(`sms:${number}`, 'Messages');
}

/** Opens the phone's call screen for this number. */
export function callCompany(number: string) {
  return open(`tel:${number}`, 'the phone app');
}
