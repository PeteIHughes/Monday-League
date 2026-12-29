import { useEffect, useState } from 'react';
import type {
  CommunicationMethod,
  DefaultEntryPage,
  UserPreferences,
} from '../utils/preferences';
import type { ThemeMode } from '../utils/theme';
import shared from './shared.module.css';
import styles from './PreferencesPage.module.css';

interface PreferencesPageProps {
  currentUser: string | null;
  theme: ThemeMode;
  preferences: UserPreferences;
  preferencesAvailable: boolean;
  isLoading: boolean;
  isSaving: boolean;
  saveFeedback: { ok: boolean; message: string } | null;
  onChangeTheme: (theme: ThemeMode) => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
}

const THEME_OPTIONS: ReadonlyArray<{ id: ThemeMode; label: string }> = [
  { id: 'light', label: 'Light Mode' },
  { id: 'dark', label: 'Dark Mode' },
];

const ENTRY_PAGE_OPTIONS: ReadonlyArray<{
  id: DefaultEntryPage;
  label: string;
}> = [
  { id: 'hole', label: 'Hole Scores' },
  { id: 'card', label: 'Scorecard' },
];

const COMM_METHOD_OPTIONS: ReadonlyArray<{
  id: CommunicationMethod;
  label: string;
}> = [
  { id: 'email', label: 'Email' },
  { id: 'text', label: 'Text' },
  { id: 'both', label: 'Both' },
];

export function PreferencesPage({
  currentUser,
  theme,
  preferences,
  preferencesAvailable,
  isLoading,
  isSaving,
  saveFeedback,
  onChangeTheme,
  onUpdatePreferences,
}: PreferencesPageProps) {
  const [showSaved, setShowSaved] = useState(false);

  useEffect(() => {
    if (!saveFeedback?.ok) {
      setShowSaved(false);
      return;
    }
    setShowSaved(true);
    const timer = window.setTimeout(() => {
      setShowSaved(false);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [saveFeedback]);

  return (
    <div className={shared.page}>
      <div className={shared.headerRow}>
        <h1 className={shared.pageTitle}>Preferences</h1>
        {currentUser && <span className={shared.weekMeta}>{currentUser}</span>}
      </div>

      <section className={styles.cardWrap} aria-label="User Preferences">
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div className={shared.cardHeadingRow}>
              <h2 className={shared.cardHeading}>Your Settings</h2>
              {isSaving ? (
                <span className={styles.savingStatus} role="status">
                  Saving…
                </span>
              ) : showSaved ? (
                <span className={styles.savedStatus} role="status">
                  Saved
                </span>
              ) : null}
            </div>
            <p className={styles.autoSaveNote}>
              Changes save automatically to your account when selected.
            </p>
          </div>

          {!isLoading && !preferencesAvailable && (
            <div className={styles.errorBanner} role="alert">
              Could not load your saved preferences from the spreadsheet right now.
            </div>
          )}

          {saveFeedback && !saveFeedback.ok && (
            <div className={styles.errorBanner} role="alert">
              {saveFeedback.message}
            </div>
          )}

          <div className={styles.settingGroup}>
            <div className={styles.settingHeader}>
              <span className={styles.settingLabel} id="pref-theme-label">
                Appearance
              </span>
              <span className={styles.settingHint}>
                Switch between light and dark display colors for your account.
              </span>
            </div>
            <div
              className={styles.choiceGridTwo}
              role="radiogroup"
              aria-labelledby="pref-theme-label"
            >
              {THEME_OPTIONS.map((opt) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    id={`pref-theme-${opt.id}`}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`${styles.choiceBtn} ${
                      active ? styles.choiceBtnActive : ''
                    }`}
                    onClick={() => {
                      if (theme !== opt.id) {
                        onChangeTheme(opt.id);
                      }
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.divider} aria-hidden="true" />

          <div className={styles.settingGroup}>
            <div className={styles.settingHeader}>
              <span className={styles.settingLabel} id="pref-entry-label">
                Default Hole Entry Page
              </span>
              <span className={styles.settingHint}>
                Opens when you tap Enter Scores on Match Setup.
              </span>
            </div>
            <div
              className={styles.choiceGridTwo}
              role="radiogroup"
              aria-labelledby="pref-entry-label"
            >
              {ENTRY_PAGE_OPTIONS.map((opt) => {
                const active = preferences.defaultEntryPage === opt.id;
                return (
                  <button
                    key={opt.id}
                    id={`pref-entry-${opt.id}`}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`${styles.choiceBtn} ${
                      active ? styles.choiceBtnActive : ''
                    }`}
                    onClick={() => {
                      if (preferences.defaultEntryPage !== opt.id) {
                        onUpdatePreferences({ defaultEntryPage: opt.id });
                      }
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.divider} aria-hidden="true" />

          <div className={styles.settingGroup}>
            <div className={styles.settingHeader}>
              <span className={styles.settingLabel} id="pref-comm-label">
                Default Communication Method
              </span>
              <span className={styles.settingHint}>
                Preferred way to receive league alerts and updates.
              </span>
            </div>
            <div
              className={styles.choiceGridThree}
              role="radiogroup"
              aria-labelledby="pref-comm-label"
            >
              {COMM_METHOD_OPTIONS.map((opt) => {
                const active = preferences.communicationMethod === opt.id;
                return (
                  <button
                    key={opt.id}
                    id={`pref-comm-${opt.id}`}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`${styles.choiceBtn} ${
                      active ? styles.choiceBtnActive : ''
                    }`}
                    onClick={() => {
                      if (preferences.communicationMethod !== opt.id) {
                        onUpdatePreferences({ communicationMethod: opt.id });
                      }
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
