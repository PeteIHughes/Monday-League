import type { UserContactEntry } from '../types/league';

export interface TextCarrierOption {
  label: string;
  value: string;
}

export const TEXT_CARRIER_OTHER_VALUE = '__other__';

/**
 * Common US SMS email-to-text gateway domains (unique values matching Notifications.gs).
 */
export const TEXT_CARRIER_OPTIONS: TextCarrierOption[] = [
  { label: 'AT&T (txt.att.net)', value: 'txt.att.net' },
  { label: 'Verizon / Xfinity Mobile (vtext.com)', value: 'vtext.com' },
  { label: 'T-Mobile / Mint Mobile (tmomail.net)', value: 'tmomail.net' },
  { label: 'US Cellular (email.uscc.net)', value: 'email.uscc.net' },
  { label: 'Cricket (sms.cricketwireless.net)', value: 'sms.cricketwireless.net' },
  { label: 'Metro by T-Mobile (mymetropcs.com)', value: 'mymetropcs.com' },
  { label: 'Boost Mobile (sms.myboostmobile.com)', value: 'sms.myboostmobile.com' },
  { label: 'Google Fi (msg.fi.google.com)', value: 'msg.fi.google.com' },
];

export function normalizeContactNameKey(name: string): string {
  return name.replace(/\s+/g, ' ').trim().toLowerCase();
}

export function normalizeCarrierDomain(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function normalizePhoneNumber(raw: string): {
  valid: boolean;
  digits: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, digits: '' };
  }
  let digits = trimmed.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    digits = digits.slice(1);
  }
  if (digits.length !== 10) {
    return { valid: false, digits: '' };
  }
  return { valid: true, digits };
}

export function isValidEmailAddress(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/^[=+-]/.test(trimmed)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export function isValidCarrierDomain(raw: string): boolean {
  const cleaned = normalizeCarrierDomain(raw);
  if (!cleaned) return true;
  if (/^[=+-]/.test(cleaned)) return false;
  return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(cleaned) && !/\s/.test(cleaned);
}

export function isPresetCarrierValue(carrier: string): boolean {
  const cleaned = normalizeCarrierDomain(carrier);
  if (!cleaned) return false;
  return TEXT_CARRIER_OPTIONS.some((opt) => opt.value === cleaned);
}

export interface ContactValidationResult {
  ok: boolean;
  error?: string;
  email: string;
  textNumber: string;
  textCarrier: string;
}

export function validateContactInput(input: {
  email: string;
  textNumber: string;
  textCarrier: string;
}): ContactValidationResult {
  const email = input.email.trim();
  if (!isValidEmailAddress(email)) {
    return {
      ok: false,
      error: 'Please enter a valid email address (or leave it blank).',
      email,
      textNumber: input.textNumber.trim(),
      textCarrier: normalizeCarrierDomain(input.textCarrier),
    };
  }

  const phone = normalizePhoneNumber(input.textNumber);
  if (!phone.valid) {
    return {
      ok: false,
      error: 'Please enter a 10-digit text number (or leave it blank).',
      email,
      textNumber: input.textNumber.trim(),
      textCarrier: normalizeCarrierDomain(input.textCarrier),
    };
  }

  const textCarrier = normalizeCarrierDomain(input.textCarrier);
  if (!isValidCarrierDomain(textCarrier)) {
    return {
      ok: false,
      error: 'Please enter a valid text carrier domain (e.g. txt.att.net) or leave it blank.',
      email,
      textNumber: phone.digits,
      textCarrier,
    };
  }

  return {
    ok: true,
    email,
    textNumber: phone.digits,
    textCarrier,
  };
}

export function findContactForUser(
  contacts: UserContactEntry[],
  userName: string | null | undefined
): UserContactEntry | null {
  if (!userName) return null;
  const target = normalizeContactNameKey(userName);
  if (!target) return null;
  return (
    contacts.find((c) => normalizeContactNameKey(c.name) === target) ?? null
  );
}

export function upsertContactEntry(
  contacts: UserContactEntry[],
  updated: UserContactEntry
): UserContactEntry[] {
  const target = normalizeContactNameKey(updated.name);
  if (!target) return contacts;
  const cleanEntry: UserContactEntry = {
    name: updated.name.replace(/\s+/g, ' ').trim(),
    email: updated.email.trim(),
    textNumber: normalizePhoneNumber(updated.textNumber).digits,
    textCarrier: normalizeCarrierDomain(updated.textCarrier),
  };
  let found = false;
  const next = contacts.map((entry) => {
    if (normalizeContactNameKey(entry.name) === target) {
      found = true;
      return cleanEntry;
    }
    return entry;
  });
  if (!found) {
    next.push(cleanEntry);
  }
  return next;
}
