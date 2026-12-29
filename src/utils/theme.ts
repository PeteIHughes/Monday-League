export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'monday_league_theme';
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

function parseThemeValue(raw: string | null | undefined): ThemeMode | null {
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'dark' || normalized === 'light') {
    return normalized;
  }
  return null;
}

function readThemeCookie(): ThemeMode | null {
  if (typeof document === 'undefined') return null;
  try {
    const cookieParts = document.cookie ? document.cookie.split(';') : [];
    for (const part of cookieParts) {
      const [rawKey, ...rest] = part.split('=');
      if (rawKey.trim() === THEME_STORAGE_KEY) {
        return parseThemeValue(decodeURIComponent(rest.join('=')));
      }
    }
  } catch {
    // Ignore restricted cookie access.
  }
  return null;
}

export function getSavedTheme(): ThemeMode {
  const fromCookie = readThemeCookie();
  if (fromCookie) return fromCookie;

  if (typeof window !== 'undefined') {
    try {
      const fromStorage = parseThemeValue(window.localStorage.getItem(THEME_STORAGE_KEY));
      if (fromStorage) return fromStorage;
    } catch {
      // Ignore restricted storage access.
    }
  }

  return 'light';
}

export function applyTheme(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

export function saveTheme(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    try {
      document.cookie = `${THEME_STORAGE_KEY}=${encodeURIComponent(theme)}; Max-Age=${ONE_YEAR_SECONDS}; Path=/; SameSite=Lax`;
    } catch {
      // Ignore restricted cookie access.
    }
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore restricted storage access.
    }
  }
}

export function clearSavedTheme(): void {
  if (typeof document !== 'undefined') {
    try {
      document.cookie = `${THEME_STORAGE_KEY}=; Max-Age=0; Path=/; SameSite=Lax`;
    } catch {
      // Ignore restricted cookie access.
    }
  }

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } catch {
      // Ignore restricted storage access.
    }
  }
}
