import type { PageId } from '../types/league';
import {
  getSectionById,
  getSectionForPage,
  getVisiblePagesForSection,
  getVisibleSections,
  type NavSectionId,
} from '../utils/navigation';
import type { ThemeMode } from '../utils/theme';
import styles from './TopNav.module.css';

interface TopNavProps {
  activePage: PageId;
  previewSection?: NavSectionId | null;
  isAdmin: boolean;
  currentUser: string | null;
  theme: ThemeMode;
  showThemeToggle?: boolean;
  onToggleTheme: () => void;
  onSelectSection: (sectionId: NavSectionId) => void;
  onNavigate: (page: PageId) => void;
  onSwitchUser: () => void;
}

export function TopNav({
  activePage,
  previewSection = null,
  isAdmin,
  currentUser,
  theme,
  showThemeToggle = false,
  onToggleTheme,
  onSelectSection,
  onNavigate,
  onSwitchUser,
}: TopNavProps) {
  const visibleSections = getVisibleSections(isAdmin);
  const activeSection = previewSection
    ? getSectionById(previewSection)
    : getSectionForPage(activePage);
  const visiblePages = getVisiblePagesForSection(
    activeSection.id,
    Boolean(currentUser)
  );
  const showSubNav =
    visiblePages.length > 1 || (activeSection.id === 'scoring' && !currentUser);

  return (
    <header className={styles.header}>
      <div className={styles.primaryBar}>
        <div className={styles.inner}>
          <div className={styles.topRow}>
            <span className={styles.brand}>Monday League</span>
            <div className={styles.headerControls}>
              {showThemeToggle && (
                <button
                  id="theme-toggle-btn"
                  type="button"
                  className={styles.themeToggleBtn}
                  aria-label={
                    theme === 'dark'
                      ? 'Switch to light mode'
                      : 'Switch to dark mode'
                  }
                  title={
                    theme === 'dark'
                      ? 'Switch to light mode'
                      : 'Switch to dark mode'
                  }
                  onClick={onToggleTheme}
                >
                  {theme === 'dark' ? (
                    <>
                      <svg
                        className={styles.themeIcon}
                        viewBox="0 0 20 20"
                        fill="none"
                        aria-hidden="true"
                      >
                        <circle
                          cx="10"
                          cy="10"
                          r="3.5"
                          stroke="currentColor"
                          strokeWidth="1.8"
                        />
                        <path
                          d="M10 2.5v1.8M10 15.7v1.8M2.5 10h1.8M15.7 10h1.8M4.7 4.7l1.3 1.3M14 14l1.3 1.3M15.3 4.7L14 6M6 14l-1.3 1.3"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span className={styles.themeLabelShort}>Light</span>
                      <span className={styles.themeLabelFull}>Light Mode</span>
                    </>
                  ) : (
                    <>
                      <svg
                        className={styles.themeIcon}
                        viewBox="0 0 20 20"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M16.2 12.6A6.5 6.5 0 0 1 7.4 3.8a6.8 6.8 0 1 0 8.8 8.8Z"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span className={styles.themeLabelShort}>Dark</span>
                      <span className={styles.themeLabelFull}>Dark Mode</span>
                    </>
                  )}
                </button>
              )}
              {currentUser ? (
                <button
                  id="switch-user-btn"
                  type="button"
                  className={styles.userSwitchBtn}
                  aria-label={`Signed in as ${currentUser}. Switch user`}
                  title={`Signed in as ${currentUser} (click to switch)`}
                  onClick={onSwitchUser}
                >
                  <span className={styles.userName}>{currentUser}</span>
                  <span className={styles.switchHint}>Switch</span>
                </button>
              ) : (
                <button
                  id="sign-in-btn"
                  type="button"
                  className={styles.signInBtn}
                  onClick={onSwitchUser}
                >
                  Sign In
                </button>
              )}
            </div>
          </div>

          <nav
            className={`${styles.sectionNav} ${
              visibleSections.length === 4 ? styles.sectionNavFour : ''
            }`}
            aria-label="Primary sections"
          >
            {visibleSections.map((section) => {
              const isActive = section.id === activeSection.id;
              return (
                <button
                  key={section.id}
                  id={`nav-section-${section.id}`}
                  type="button"
                  aria-current={isActive ? 'true' : undefined}
                  className={`${styles.sectionBtn} ${
                    isActive ? styles.sectionBtnActive : ''
                  }`}
                  onClick={() => onSelectSection(section.id)}
                >
                  {section.label}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {showSubNav && (
        <div className={styles.subNavBar}>
          <nav
            className={styles.subNavInner}
            aria-label={`${activeSection.label} pages`}
          >
            {visiblePages.map((item) => {
              const isActive = previewSection
                ? item.id === activeSection.defaultPage
                : item.id === activePage;
              return (
                <button
                  key={item.id}
                  id={`nav-page-${item.id}`}
                  type="button"
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`${styles.subNavBtn} ${
                    isActive ? styles.subNavBtnActive : ''
                  }`}
                  onClick={() => onNavigate(item.id)}
                >
                  <span className={styles.subLabelFull}>{item.label}</span>
                  <span className={styles.subLabelShort}>{item.shortLabel}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}
