// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { validateConfig } from '../src/config';
import { chooseArrangement } from '../src/schematic/choose';
import type { Layout } from '../src/schematic/geometry';
import { layoutColumns, layoutUpright } from '../src/schematic/layout-upright';
import { liveModel, onTank, sweep, zones } from './schematic-plants';

const model = (raw: object) => liveModel(validateConfig(raw), 'en');

describe('phone and half-tablet drawings', () => {
  it('every_plant_is_drawn_cleanly_upright', () => { expect(sweep(layoutUpright)).toEqual([]); }, 90000);
  it('very_narrow_cards_too', () => { expect(sweep((m, l) => layoutUpright(m, l, 280), 7)).toEqual([]); }, 30000);

  it('separators_use_their_own_connections', () => {
    for (const layout of [layoutUpright, layoutColumns]) {
      expect(['buffer_2', 'buffer_3', 'buffer', 'header'].map((separator) =>
        onTank(layout(model({ template: 'separated', separator, zones: zones(2, 2) }), 'en')))).toEqual([2, 3, 4, 4]);
    }
  });

  it('upright_has_one_row_per_zone', () => {
    const l = layoutUpright(model({ template: 'buffered', zones: zones(4, 4) }), 'en');
    const ys = l.frames.filter((f) => f.id.startsWith('zone_')).map((f) => f.y);
    expect(new Set(ys).size).toBe(8);
    expect(l.width).toBe(360);
  });

  it('picks_by_readability', () => {
    const of = (width: number) => (card: number) => chooseArrangement(card, { width } as Layout);
    expect([1000, 750, 749, 740, 739, 0, NaN].map(of(1000))).toEqual(['wide', 'wide', 'columns', 'columns', 'upright', 'upright', 'upright']);
    expect([1020, 1019].map(of(1360))).toEqual(['wide', 'columns']);
  });
});
