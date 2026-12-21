import { useEffect, useRef, useState } from 'react';
import type { PageId } from '../types/league';
import type { ThemeMode } from '../utils/theme';
import styles from './TopNav.module.css';

interface TopNavProps {
  activePage: PageId;
  isAdmin: boolean;
  currentUser: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNavigate: (page: PageId) => void;
  onSwitchUser: () => void;
}

interface NavItem {
  id: PageId;
  fullLabel: string;
  shortLabel: string;
  mobilePrimary?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'match', fullLabel: 'Match Setup', shortLabel: 'Match', mobilePrimary: true },
  { id: 'card', fullLabel: 'Scorecard', shortLabel: 'Card', mobilePrimary: true },
  { id: 'hole', fullLabel: 'Hole Scores', shortLabel: 'Hole', mobilePrimary: true },
  { id: 'summary', fullLabel: 'Match Summary', shortLabel: 'Summary', mobilePrimary: true },
  { id: 'standings', fullLabel: 'Standings', shortLabel: 'Standings' },
  { id: 'handicaps', fullLabel: 'Handicaps', shortLabel: 'Handicaps' },
  { id: 'absence', fullLabel: 'Absences', shortLabel: 'Absences' },
  { id: 'admin', fullLabel: 'Admin', shortLabel: 'Admin' },
];

const MOBILE_PRIMARY_ITEMS = NAV_ITEMS.filter((item) => item.mobilePrimary);
const MOBILE_OVERFLOW_ITEMS = NAV_ITEMS.filter((item) => !item.mobilePrimary);

export function TopNav({
  activePage,
  isAdmin,
  currentUser,
  theme,
  onToggleTheme,
  onNavigate,
  onSwitchUser,
}: TopNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreWrapperRef = useRef<HTMLDivElement | null>(null);

  const visibleDesktopItems = isAdmin
    ? NAV_ITEMS
    : NAV_ITEMS.filter((item) => item.id !== 'admin');
  const visibleOverflowItems = isAdmin
    ? MOBILE_OVERFLOW_ITEMS
    : MOBILE_OVERFLOW_ITEMS.filter((item) => item.id !== 'admin');

  const isOverflowActive = visibleOverflowItems.some(
    (item) => item.id === activePage
  );
  const activeOverflowItem = visibleOverflowItems.find(
    (item) => item.id === activePage
  );

  useEffect(() => {
    if (!moreOpen) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        moreWrapperRef.current &&
        !moreWrapperRef.current.contains(e.target as Node)
      ) {
        setMoreOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreOpen]);

  const handleSelectPage = (page: PageId) => {
    setMoreOpen(false);
    onNavigate(page);
  };

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.topRow}>
          <span className={styles.brand}>Monday League</span>
          <div className={styles.headerControls}>
            <button
              id="theme-toggle-btn"
              type="button"
              className={styles.themeToggleBtn}
              aria-label={
                theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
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
                    <circle cx="10" cy="10" r="3.5" stroke="currentColor" strokeWidth="1.8" />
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
            {currentUser && (
              <button
                id="switch-user-btn"
                type="button"
                className={styles.userSwitchBtn}
                aria-label={`Signed in as ${currentUser}. Switch user`}
                title={`Signed in as ${currentUser} (click to switch)`}
                onClick={() => {
                  setMoreOpen(false);
                  onSwitchUser();
                }}
              >
                <span className={styles.userName}>{currentUser}</span>
                <span className={styles.switchHint}>Switch</span>
              </button>
            )}
          </div>
        </div>

        {/* Desktop / Tablet: single-row horizontal navigation */}
        <nav className={styles.desktopNav} aria-label="Primary navigation">
          {visibleDesktopItems.map((item) => {
            const isActive = item.id === activePage;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.fullLabel}
                aria-current={isActive ? 'page' : undefined}
                className={`${styles.navButton} ${isActive ? styles.navButtonActive : ''}`}
                onClick={() => handleSelectPage(item.id)}
              >
                {item.fullLabel}
              </button>
            );
          })}
        </nav>

        {/* Mobile (<768px): 4 core scoring tabs + More menu */}
        <nav className={styles.mobileNav} aria-label="Mobile navigation">
          {MOBILE_PRIMARY_ITEMS.map((item) => {
            const isActive = item.id === activePage;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.fullLabel}
                aria-current={isActive ? 'page' : undefined}
                className={`${styles.navButton} ${isActive ? styles.navButtonActive : ''}`}
                onClick={() => handleSelectPage(item.id)}
              >
                {item.shortLabel}
              </button>
            );
          })}

          <div ref={moreWrapperRef} className={styles.moreWrapper}>
            <button
              id="mobile-nav-more-btn"
              type="button"
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              aria-label={
                activeOverflowItem
                  ? `More pages (${activeOverflowItem.fullLabel})`
                  : 'More pages'
              }
              className={`${styles.navButton} ${styles.moreTrigger} ${
                isOverflowActive ? styles.navButtonActive : ''
              }`}
              onClick={() => setMoreOpen((prev) => !prev)}
            >
              <span>{activeOverflowItem ? activeOverflowItem.shortLabel : 'More'}</span>
              <span className={styles.caret} aria-hidden="true">
                {moreOpen ? '▴' : '▾'}
              </span>
            </button>

            {moreOpen && (
              <div
                className={styles.moreMenu}
                role="menu"
                aria-label="Additional pages"
              >
                {visibleOverflowItems.map((item) => {
                  const isActive = item.id === activePage;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      aria-current={isActive ? 'page' : undefined}
                      className={`${styles.moreMenuItem} ${
                        isActive ? styles.moreMenuItemActive : ''
                      }`}
                      onClick={() => handleSelectPage(item.id)}
                    >
                      {item.fullLabel}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
