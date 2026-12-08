import type { ParRelationTone } from '../types/league';

export const SCORE_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function toneClass(tone: ParRelationTone | null): string {
  if (tone === 'over') return 'tone-over';
  if (tone === 'under') return 'tone-under';
  return 'tone-even';
}
