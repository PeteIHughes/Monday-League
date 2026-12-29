import type { UserPreferenceEntry } from '../types/league';

export type DefaultEntryPage = 'card' | 'hole';
export type CommunicationMethod = 'text' | 'email' | 'both';

export interface UserPreferences {
  darkMode: boolean;
  defaultEntryPage: DefaultEntryPage;
  communicationMethod: CommunicationMethod;
}

export const PREFERENCES_STORAGE_KEY = 'monday_league_preferences_v1';

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  darkMode: false,
  defaultEntryPage: 'card',
  communicationMethod: 'email',
};

const FALLBACK_USER_KEY = '__default__';

/**
 * Only "yes" (case-insensitive, trimmed) enables dark mode.
 * "no", blank, or any other value defaults to light mode (false).
 */
export function parseDarkModeValue(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw !== 'string') return false;
  return raw.trim().toLowerCase() === 'yes';
}

export function formatDarkModeForSheet(darkMode: boolean): 'yes' | 'no' {
  return darkMode ? 'yes' : 'no';
}

export function parseEntryPage(raw: unknown): DefaultEntryPage | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'hole' || normalized === 'hole scores' || normalized === 'hole entry') {
    return 'hole';
  }
  if (normalized === 'scorecard' || normalized === 'card') {
    return 'card';
  }
  return null;
}

export function formatEntryPageForSheet(page: DefaultEntryPage): 'scorecard' | 'hole' {
  return page === 'hole' ? 'hole' : 'scorecard';
}

export function parseCommunicationMethod(raw: unknown): CommunicationMethod | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'text' || normalized === 'email' || normalized === 'both') {
    return normalized;
  }
  return null;
}

export function normalizePreferenceUserKey(userName?: string | null): string {
  const cleaned = (userName ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  return cleaned || FALLBACK_USER_KEY;
}

export function findUserPreferenceEntry(
  entries: ReadonlyArray<UserPreferenceEntry>,
  userName?: string | null
): UserPreferenceEntry | null {
  const cleaned = (userName ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!cleaned) return null;
  return (
    entries.find(
      (entry) => entry.name.replace(/\s+/g, ' ').trim().toLowerCase() === cleaned
    ) ?? null
  );
}

export function resolveUserPreferences(
  entries: ReadonlyArray<UserPreferenceEntry>,
  userName?: string | null
): UserPreferences {
  const found = findUserPreferenceEntry(entries, userName);
  if (!found) {
    return { ...DEFAULT_USER_PREFERENCES };
  }
  return {
    darkMode: Boolean(found.darkMode),
    defaultEntryPage:
      parseEntryPage(found.defaultEntryPage) ??
      DEFAULT_USER_PREFERENCES.defaultEntryPage,
    communicationMethod:
      parseCommunicationMethod(found.communicationMethod) ??
      DEFAULT_USER_PREFERENCES.communicationMethod,
  };
}

export function upsertPreferenceEntry(
  entries: ReadonlyArray<UserPreferenceEntry>,
  entry: UserPreferenceEntry
): UserPreferenceEntry[] {
  const key = entry.name.replace(/\s+/g, ' ').trim().toLowerCase();
  const normalizedEntry: UserPreferenceEntry = {
    name: entry.name.replace(/\s+/g, ' ').trim(),
    darkMode: Boolean(entry.darkMode),
    defaultEntryPage:
      parseEntryPage(entry.defaultEntryPage) ??
      DEFAULT_USER_PREFERENCES.defaultEntryPage,
    communicationMethod:
      parseCommunicationMethod(entry.communicationMethod) ??
      DEFAULT_USER_PREFERENCES.communicationMethod,
  };

  let replaced = false;
  const next = entries.map((existing) => {
    if (existing.name.replace(/\s+/g, ' ').trim().toLowerCase() === key) {
      replaced = true;
      return normalizedEntry;
    }
    return existing;
  });
  return replaced ? next : [...next, normalizedEntry];
}

function readPreferencesStore(): Record<string, Partial<UserPreferences>> {
  if (typeof window === 'undefined' || !window.localStorage) {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, Partial<UserPreferences>>;
  } catch {
    return {};
  }
}

function normalizePreferences(
  entry?: Partial<UserPreferences> | null
): UserPreferences {
  return {
    darkMode: Boolean(entry?.darkMode),
    defaultEntryPage:
      parseEntryPage(entry?.defaultEntryPage) ??
      DEFAULT_USER_PREFERENCES.defaultEntryPage,
    communicationMethod:
      parseCommunicationMethod(entry?.communicationMethod) ??
      DEFAULT_USER_PREFERENCES.communicationMethod,
  };
}

export function getSavedPreferences(userName?: string | null): UserPreferences {
  const store = readPreferencesStore();
  const key = normalizePreferenceUserKey(userName);
  const entry = store[key] ?? store[FALLBACK_USER_KEY] ?? null;
  return normalizePreferences(entry);
}

export function savePreferences(
  patch: Partial<UserPreferences>,
  userName?: string | null
): UserPreferences {
  const store = readPreferencesStore();
  const key = normalizePreferenceUserKey(userName);
  const current = normalizePreferences(store[key] ?? store[FALLBACK_USER_KEY]);
  const next: UserPreferences = {
    darkMode:
      typeof patch.darkMode === 'boolean' ? patch.darkMode : current.darkMode,
    defaultEntryPage:
      parseEntryPage(patch.defaultEntryPage) ?? current.defaultEntryPage,
    communicationMethod:
      parseCommunicationMethod(patch.communicationMethod) ??
      current.communicationMethod,
  };

  store[key] = next;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(store));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }
  return next;
}
