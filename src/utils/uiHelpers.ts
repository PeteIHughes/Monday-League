import type { ParRelationTone } from '../types/league';

export const MIN_HOLE_SCORE = 1;
export const MAX_HOLE_SCORE = 12;
export const SCORE_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export function toneClass(tone: ParRelationTone | null): string {
  if (tone === 'over') return 'tone-over';
  if (tone === 'under') return 'tone-under';
  return 'tone-even';
}

export function formatTeamLabel(teamName: string): string {
  const trimmed = teamName.trim();
  if (!trimmed) return '';
  return /^\d+$/.test(trimmed) ? `Team ${trimmed}` : trimmed;
}

