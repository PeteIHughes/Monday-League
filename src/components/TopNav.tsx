import type { PageId } from '../types/league';
import styles from './TopNav.module.css';

interface TopNavProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
}

const NAV_ITEMS: Array<{ id: PageId; fullLabel: string; shortLabel: string }> = [
  { id: 'match', fullLabel: 'Match Setup', shortLabel: 'Setup' },
  { id: 'hole', fullLabel: 'Hole Entry', shortLabel: 'Hole' },
  { id: 'card', fullLabel: 'Scorecard', shortLabel: 'Card' },
  { id: 'summary', fullLabel: 'Summary', shortLabel: 'Summary' },
];

export function TopNav({ activePage, onNavigate }: TopNavProps) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <span className={styles.brand}>Monday League</span>
        <nav className={styles.nav} aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const isActive = item.id === activePage;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.fullLabel}
                aria-current={isActive ? 'page' : undefined}
                className={`${styles.navButton} ${isActive ? styles.navButtonActive : ''}`}
                onClick={() => onNavigate(item.id)}
              >
                <span className={styles.labelFull}>{item.fullLabel}</span>
                <span className={styles.labelShort}>{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
