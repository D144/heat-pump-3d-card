// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { validateConfig } from '../src/config';
import { chooseArrangement } from '../src/schematic/choose';
import type { Layout } from '../src/schematic/geometry';
import { layoutWide } from '../src/schematic/layout-wide';
import { layoutColumns, layoutUpright } from '../src/schematic/layout-upright';
import { READINGS, liveModel, onTank, sweep, zones } from './schematic-plants';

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

  it('a_label_gives_way_before_its_value', () => {
    for (const lang of ['en', 'el'] as const) for (const raw of [{ template: 'buffered', zones: zones(2, 2) }, ...['gas', 'oil', 'pellet'].flatMap((fuel) =>
      ['boiler', 'hybrid'].map((source) => ({ template: 'separated', source, boiler: { fuel }, zones: zones(1, 1) })))]) {
      const m = liveModel(validateConfig({ ...raw, entities: READINGS, circuits: { direct: { pump: 'binary_sensor.on', flow_temp: 'sensor.t' } } }), lang);
      const values = [m.temps.flow, m.temps.ret, ...(m.parts.heatPump ? [m.temps.outdoor] : []), m.directFlow!,
        ...m.boilerReadings.filter((r) => r.id !== 'boiler_status').map((r) => r.value)];
      for (const l of [layoutUpright(m, lang, 336), layoutUpright(m, lang, 300), layoutColumns(m, lang), layoutWide(m, lang)]) {
        const texts = l.texts.filter((t) => !t.id.startsWith('zone_'));
        for (const v of values) expect(texts.some((t) => t.text.endsWith(v)), `${lang} ${l.width} ${v}: ${texts.map((t) => t.text).join(' | ')}`).toBe(true);
        const label = texts.filter((t) => t.text.endsWith(m.temps.outdoor));
        if (m.parts.heatPump) expect(label.length).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('long_device_names_wrap', () => {
    const l = layoutUpright(liveModel(validateConfig({ template: 'direct', inline_volumiser: true, zones: zones(0, 2) }), 'el'), 'el', 336);
    expect(l.texts.filter((t) => t.id.startsWith('source_label')).map((t) => t.text)).toEqual(['Αντλία', 'θερμότητας']);
    expect(l.texts.filter((t) => t.id.startsWith('volumiser_label')).map((t) => t.text).join(' ')).toBe('Δοχείο όγκου στη γραμμή');
  });

  it('picks_by_readability', () => {
    const of = (width: number) => (card: number) => chooseArrangement(card, { width } as Layout);
    expect([1000, 750, 749, 740, 739, 0, NaN].map(of(1000))).toEqual(['wide', 'wide', 'columns', 'columns', 'upright', 'upright', 'upright']);
    expect([1020, 1019].map(of(1360))).toEqual(['wide', 'columns']);
  });
});
