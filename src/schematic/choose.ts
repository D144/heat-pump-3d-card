import type { Layout } from './geometry';

export type Arrangement = 'wide' | 'columns' | 'upright';
/** The upright drawing is centred and grows no wider than this (px). */
export const UPRIGHT_MAX = 520;
/** Smallest text of the full drawing, and the least it may measure on screen (px). */
const SMALLEST = 16, READABLE = 12;
export const COLUMNS_MIN = 740;

/** The richest drawing whose text stays readable at this card width (0 = not measured yet). */
export function chooseArrangement(cardWidth: number, wide: Layout): Arrangement {
  if (cardWidth > 0 && (cardWidth * SMALLEST) / wide.width >= READABLE) return 'wide';
  return cardWidth >= COLUMNS_MIN ? 'columns' : 'upright';
}
