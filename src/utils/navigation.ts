import type { PageId } from '../types/league';

export type NavSectionId = 'scoring' | 'user' | 'info' | 'admin';

export interface NavPageItem {
  id: PageId;
  label: string;
  shortLabel: string;
}

export interface NavSectionDef {
  id: NavSectionId;
  label: string;
  requiresUser: boolean;
  requiresAdmin: boolean;
  defaultPage: PageId;
  pages: NavPageItem[];
}

export const NAV_SECTIONS: NavSectionDef[] = [
  {
    id: 'scoring',
    label: 'Scoring',
    requiresUser: true,
    requiresAdmin: false,
    defaultPage: 'match',
    pages: [
      { id: 'match', label: 'Match Setup', shortLabel: 'Match' },
      { id: 'card', label: 'Scorecard', shortLabel: 'Card' },
      { id: 'hole', label: 'Hole Scores', shortLabel: 'Hole' },
      { id: 'summary', label: 'Match Summary', shortLabel: 'Summary' },
    ],
  },
  {
    id: 'user',
    label: 'User',
    requiresUser: true,
    requiresAdmin: false,
    defaultPage: 'contacts',
    pages: [
      { id: 'contacts', label: 'Contact Info', shortLabel: 'Contact Info' },
      { id: 'absence', label: 'Absences', shortLabel: 'Absences' },
      { id: 'preferences', label: 'Preferences', shortLabel: 'Preferences' },
    ],
  },
  {
    id: 'info',
    label: 'Info',
    requiresUser: false,
    requiresAdmin: false,
    defaultPage: 'matchups',
    pages: [
      { id: 'matchups', label: 'This Week', shortLabel: 'This Week' },
      { id: 'handicaps', label: 'Handicaps', shortLabel: 'Handicaps' },
      { id: 'standings', label: 'Standings', shortLabel: 'Standings' },
      { id: 'schedule', label: 'Schedule', shortLabel: 'Schedule' },
    ],
  },
  {
    id: 'admin',
    label: 'Admin',
    requiresUser: true,
    requiresAdmin: true,
    defaultPage: 'admin',
    pages: [{ id: 'admin', label: 'Admin', shortLabel: 'Admin' }],
  },
];

export function getSectionForPage(page: PageId): NavSectionDef {
  return (
    NAV_SECTIONS.find((section) => section.pages.some((p) => p.id === page)) ??
    NAV_SECTIONS[2]
  );
}

export function getSectionById(sectionId: NavSectionId): NavSectionDef {
  return (
    NAV_SECTIONS.find((section) => section.id === sectionId) ?? NAV_SECTIONS[2]
  );
}

export function getVisibleSections(isAdmin: boolean): NavSectionDef[] {
  return isAdmin
    ? NAV_SECTIONS
    : NAV_SECTIONS.filter((section) => !section.requiresAdmin);
}

export function getVisiblePagesForSection(
  sectionId: NavSectionId,
  isSignedIn: boolean
): NavPageItem[] {
  const section = getSectionById(sectionId);
  if (sectionId === 'scoring' && !isSignedIn) {
    return section.pages.filter((page) => page.id === 'match');
  }
  return section.pages;
}

export function doesPageRequireUser(page: PageId): boolean {
  return getSectionForPage(page).requiresUser;
}

export function getSafeFallbackPage(currentUser: string | null): PageId {
  return currentUser ? 'match' : 'matchups';
}
