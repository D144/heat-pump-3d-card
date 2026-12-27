// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { validateConfig } from '../src/config';
import { textWidth, type Layout } from '../src/schematic/geometry';
import { layoutColumns, layoutUpright } from '../src/schematic/layout-upright';
import { layoutWide } from '../src/schematic/layout-wide';
import { buildModel } from '../src/schematic/model';
import type { Lang } from '../src/i18n';
import { READINGS, deadEnds, liveModel, onTank, problems, sweep, zones } from './schematic-plants';

const model = (raw: object, lang: Lang = 'en') => buildModel(validateConfig(raw), undefined, lang);
const wide = (raw: object) => layoutWide(model(raw), 'en');

const SEP = { template: 'separated', zones: zones(2, 2), mixing_valve: true };

describe('the checker', () => {
  it('catches_a_broken_drawing', () => {
    const m = model({ ...SEP, source: 'hybrid', dhw: { enabled: true } });
    const broken = (change: (l: Layout) => void) => { const l = layoutWide(m, 'en'); change(l); return problems(l, m).join('\n'); };
    const pipe = (l: Layout, id: string) => l.pipes.find((p) => p.id === id)!;
    expect(broken(() => {})).toBe('');
    expect(broken((l) => { l.devices[2].box.x += 300; })).toMatch(/ on /);
    expect(broken((l) => { l.pipes = l.pipes.filter((p) => p.id !== 'to_dhw'); })).toMatch(/has no pipe[^]*no pipe shows to_dhw/);
    expect(broken((l) => { pipe(l, 'to_dhw').pts[2][0] += 30; })).toMatch(/ends nowhere/);
    expect(broken((l) => { for (const p of l.pipes) p.hops = []; })).toMatch(/crosses/);
    expect(broken((l) => { l.texts[0].x = l.width; })).toMatch(/outside/);
    expect(broken((l) => { l.texts.find((t) => t.id === 'flow')!.y -= 28; })).toMatch(/over text flow/);
    expect(broken((l) => { const d = l.devices.find((x) => x.id === 'separator')!; pipe(l, 'heat_return').pts = [[d.box.x - 50, 300], [d.box.x + 250, 300]]; })).toMatch(/through separator/);
  });
});

describe('full drawing', () => {
  it('every_plant_is_drawn_cleanly', () => { expect(sweep(layoutWide)).toEqual([]); }, 60000);

  it('separators_use_their_own_connections', () => {
    expect(['buffer_2', 'buffer_3', 'buffer', 'header'].map((separator) => onTank(wide({ ...SEP, separator })))).toEqual([2, 3, 4, 4]);
  });

  it('hybrid_boiler_joins_after_the_diverter', () => {
    const l = wide({ ...SEP, source: 'hybrid', dhw: { enabled: true } });
    const boiler = l.pipes.find((p) => p.keys.includes('boiler_flow'))!;
    const end = boiler.pts[boiler.pts.length - 1];
    expect(l.pipes.find((p) => p.keys.includes('source_supply'))!.pts[0]).toEqual(end);
    expect(end[0]).toBeGreaterThan(l.devices.find((d) => d.kind === 'diverter')!.box.x);
  });

  it('absent_devices_leave_no_gap', () => {
    const z = { zones: zones(2, 2) };
    expect(wide({ template: 'heating_only', ...z }).width).toBeLessThan(wide({ template: 'buffered', ...z }).width);
  });

  it('more_than_four_zones_wrap', () => {
    const rows = (n: number) => { const l = wide({ template: 'buffered', zones: zones(n, 0) });
      return { width: l.width, rows: new Set(l.devices.filter((d) => d.zone !== undefined).map((d) => d.box.y)).size }; };
    expect(rows(5)).toEqual({ width: rows(4).width, rows: 2 });
    expect(rows(4).rows).toBe(1);
  });

  it('long_names_are_cut', () => {
    const name = 'Σαλόνι με θέα στη θάλασσα και μεγάλο μπαλκόνι στον όροφο';
    const l = wide({ template: 'buffered', zones: zones(3, 0, () => name) });
    const lines = l.texts.filter((t) => t.id.startsWith('zone_0_name'));
    expect(lines).toHaveLength(2);
    expect(lines[1].text.endsWith('…')).toBe(true);
    expect(lines[1].full).toBe(name);
    for (const t of lines) expect(textWidth(t.text, t.size)).toBeLessThan(130);
  });

  it('similar_room_names_stay_apart', () => {
    const shown = (n: number, name: (i: number) => string) => {
      const l = wide({ template: 'buffered', zones: zones(n, 0, name) });
      return Array.from({ length: n }, (_, i) => l.texts.filter((t) => t.id.startsWith(`zone_${i}_name`)).map((t) => t.text));
    };
    expect(shown(4, (i) => `Living room ${i + 1}`)).toEqual([1, 2, 3, 4].map((n) => [`Living room ${n}`]));
    expect(shown(4, (i) => `Υπνοδωμάτιο ${i + 1}`)).toEqual([1, 2, 3, 4].map((n) => [`Υπνοδωμάτιο ${n}`]));
    expect(shown(3, (i) => `Υπνοδωμάτιο παιδιών ${i + 1}`)).toEqual([1, 2, 3].map((n) => ['Υπνοδωμάτιο', `παιδιών ${n}`]));
  });

  it('water_stops_at_the_last_open_room', () => {
    for (const plant of [{ template: 'buffered', mixing_valve: true }, { template: 'direct' }, { template: 'separated', separator: 'header' }]) {
      for (const open of [[0], [3], [1, 2], [0, 5], [4, 6]]) {
        const m = liveModel(validateConfig({ ...plant, zones: zones(7, 0), entities: { ...READINGS, secondary_pump_running: 'binary_sensor.on' } }), 'en');
        for (const z of m.zones) { z.flowing = z.active = open.includes(z.index); m.on[`zone_${z.index}_flow`] = m.on[`zone_${z.index}_return`] = z.flowing; }
        for (const layout of [layoutWide, layoutColumns, layoutUpright]) expect(deadEnds(layout(m, 'en'), m), `${plant.template} ${open} ${layout.name}`).toEqual([]);
      }
    }
  });

  it('readings_do_not_move_the_drawing', () => {
    const shape = (l: Layout) => ({ w: l.width, h: l.height, d: l.devices, f: l.frames, p: l.pipes });
    const boiler = { source: 'boiler', boiler: { fuel: 'pellet' } }, hybrid = { source: 'hybrid', boiler: { fuel: 'oil' } };
    for (const plant of [{ template: 'direct' }, { template: 'buffered' }, { ...SEP, ...boiler }, { ...SEP, ...hybrid }]) {
      const cfg = validateConfig({ ...plant, zones: zones(0, 1), entities: READINGS });
      for (const layout of [layoutWide, layoutColumns, layoutUpright]) for (const lang of ['en', 'el'] as const) {
        expect(shape(layout(liveModel(cfg, lang), lang))).toEqual(shape(layout(buildModel(cfg, undefined, lang), lang)));
      }
    }
  });

  it('no_zones_no_loose_ends', () => {
    const m = model({ template: 'buffered', zones: [] });
    const l = layoutWide(m, 'en');
    expect(problems(l, m)).toEqual([]);
    expect(onTank(l)).toBe(2);
  });
});
