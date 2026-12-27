import { afterEach, describe, expect, it } from 'vitest';
import { validateConfig, type HeatPumpCardConfig } from '../src/config';
import { SCHEMATIC_TAG } from '../src/identity';
import '../src/schematic/element';
import type { HeatPumpSchematic } from '../src/schematic/element';
import { layoutUpright } from '../src/schematic/layout-upright';
import { buildModel } from '../src/schematic/model';
import { deriveState } from '../src/state/derive';
import { makeHass } from './preset-hass';
import { zones } from './schematic-plants';

const E = { compressor_running: 'binary_sensor.c', duty: 'sensor.duty', flow_temp: 'sensor.flow', dhw_top: 'sensor.top', dhw_bottom: 'sensor.bottom',
  buffer_top: 'sensor.top', buffer_bottom: 'sensor.bottom', secondary_pump_running: 'binary_sensor.p', boiler_running: 'binary_sensor.b' };
const states = (over: Record<string, string> = {}) => makeHass(Object.fromEntries(Object.entries({ 'binary_sensor.c': 'on', 'sensor.duty': 'Heating',
  'sensor.flow': '34.1', 'sensor.top': '46.2', 'sensor.bottom': '39.3', 'binary_sensor.p': 'on', ...over }).map(([k, state]) => [k, { state }])));
const cfgOf = (raw: object = {}) => validateConfig({ template: 'buffered', mixing_valve: true, zones: zones(2, 2, (i) => `Room ${i}`), entities: E, ...raw });

async function show(cfg: HeatPumpCardConfig, over: Record<string, string> | null = {}, props: Partial<HeatPumpSchematic> = {}) {
  const el = document.createElement(SCHEMATIC_TAG) as HeatPumpSchematic;
  Object.assign(el, { config: cfg, state: over ? deriveState(cfg, states(over), 'en') : undefined, lang: 'en', width: 1300, ...props });
  document.body.append(el);
  await el.updateComplete;
  const all = (sel: string) => [...el.shadowRoot!.querySelectorAll<SVGElement>(sel)];
  return { el, all, one: (sel: string) => all(sel)[0], text: () => el.shadowRoot!.querySelector('.drawing')!.textContent! };
}
afterEach(() => document.body.replaceChildren());

describe('schematic element', () => {
  it('draws_every_device_of_the_model', async () => {
    const BOILER = { template: 'separated', separator: 'header' };
    for (const raw of [{}, { template: 'heating_only' }, { template: 'direct', inline_volumiser: true }, { ...BOILER, source: 'boiler', boiler: { fuel: 'gas' } },
      { ...BOILER, source: 'boiler', boiler: { fuel: 'pellet' } }, { ...BOILER, source: 'hybrid', boiler: { fuel: 'oil' }, unit: { kind: 'monobloc' } }]) {
      const cfg = cfgOf(raw);
      const { all } = await show(cfg, {}, { width: 360 });
      expect(all('[data-device]').map((d) => d.dataset.device)).toEqual(layoutUpright(buildModel(cfg, undefined, 'en'), 'en').devices.map((d) => d.id));
      for (const d of all('[data-device]')) expect(d.querySelectorAll('rect,path,circle').length, d.dataset.device).toBeGreaterThan(1);
    }
  });

  it('only_running_pipes_are_dashed', async () => {
    const cfg = cfgOf();
    const { all } = await show(cfg);
    const on = all('.dash').flatMap((d) => d.dataset.pipe!.split(' '));
    expect(on).toContain('supply');
    expect(on).toContain('mixed_supply_0');
    expect(on).not.toContain('to_dhw');
    expect(all('.pipe').filter((p) => p.classList.contains('on')).map((p) => p.dataset.pipe).sort()).toEqual([...on].sort());
  });

  it('no_data_is_grey_and_still', async () => {
    for (const width of [360, 800, 1300]) {
      const { all, text } = await show(cfgOf(), null, { width });
      expect(all('.pipe').length).toBeGreaterThan(5);
      expect(all('.dash, .spin, .glow, .flame, .pipe.on')).toEqual([]);
      expect(text()).toContain('—');
    }
  });

  it('fans_follow_the_compressor', async () => {
    expect((await show(cfgOf())).all('[data-device="outdoor"] .spin')).toHaveLength(2);
    expect((await show(cfgOf(), { 'binary_sensor.c': 'off' })).all('[data-device="outdoor"] .spin')).toHaveLength(0);
  });

  it('pump_follows_its_circuit', async () => {
    const { all } = await show(cfgOf());
    expect(all('[data-device="mixed_pump"] .spin')).toHaveLength(1);
    expect(all('[data-device="direct_pump"] .spin')).toHaveLength(0);      // no reading: never guessed
  });

  it('flame_needs_a_burner_signal', async () => {
    for (const fuel of ['gas', 'oil', 'pellet', 'electric']) {
      const cfg = cfgOf({ template: 'separated', source: 'boiler', boiler: { fuel } });
      expect((await show(cfg, { 'binary_sensor.b': 'on' })).all('.flame'), fuel).toHaveLength(1);
      expect((await show(cfg)).all('.flame'), fuel).toHaveLength(0);
    }
  });

  it('pick_by_click_and_keyboard', async () => {
    const { el, one } = await show(cfgOf());
    const picked: string[] = [];
    el.addEventListener('schematic-pick', (e) => picked.push((e as CustomEvent).detail.role));
    const dhw = one('[data-role="dhw"]');
    expect([dhw.getAttribute('role'), dhw.getAttribute('tabindex'), dhw.getAttribute('aria-label')]).toEqual(['button', '0', expect.stringMatching(/^Hot water.*46\.2/)]);
    dhw.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    for (const key of ['Enter', ' ', 'a']) dhw.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    expect(picked).toEqual(['dhw', 'dhw', 'dhw']);
    expect(one('[data-role="outdoor"]')).toBeUndefined();                  // no entity: nothing to open
  });

  it('picks_the_configured_zone', async () => {
    const cfg = cfgOf({ zones: [{ name: 'A', type: 'radiator', circuit: 'direct', temperature: 'sensor.a' }, { name: 'B', type: 'underfloor', circuit: 'mixed', temperature: 'sensor.b' }] });
    const { el, all } = await show(cfg);
    let role = '';
    el.addEventListener('schematic-pick', (e) => { role = (e as CustomEvent).detail.role; });
    all('[role="button"]').find((b) => b.getAttribute('aria-label')!.startsWith('B,'))!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(role).toBe('zone_1');
  });

  it('engineer_shows_tank_bottoms', async () => {
    expect((await show(cfgOf())).text()).not.toContain('39.3');
    expect((await show(cfgOf(), {}, { engineer: true })).text()).toContain('39.3');
  });

  it('width_picks_the_arrangement', async () => {
    const { el, one } = await show(cfgOf(), {}, { width: 0 });
    const at = async (width: number) => { el.width = width; await el.updateComplete; return one('.drawing').dataset.arrangement; };
    expect([await at(0), await at(360), await at(760), await at(1300), await at(0)]).toEqual(['upright', 'upright', 'columns', 'wide', 'upright']);
    expect(el.shadowRoot!.innerHTML).not.toContain('NaN');
  });

  it('cut_name_keeps_the_full_name', async () => {
    const name = 'A very long living room name <b>x</b> that cannot possibly fit';
    const { all, el } = await show(cfgOf({ zones: [{ name, type: 'radiator', circuit: 'mixed' }] }));
    expect(all('title').map((t) => t.textContent)).toContain(name);
    expect(el.shadowRoot!.querySelector('b')).toBeNull();
  });

  it('tank_water_shows_the_measured_temperature', async () => {
    const tank = async (over: Record<string, string> | null, id: string, raw: object = {}) => {
      const { one } = await show(cfgOf(raw), over);
      const stops = [...one(`[data-device="${id}"]`).querySelectorAll('[id^="water-"] stop')].map((s) => s.getAttribute('stop-color'));
      return stops;
    };
    const GREY = '#545c66', BLUE = '#2e7aff', HOT = '#ff4a17';
    for (const id of ['cylinder', 'separator']) {
      expect(await tank(null, id)).toEqual([GREY, GREY]);
      expect(await tank({ 'sensor.top': 'unavailable', 'sensor.bottom': 'unavailable' }, id)).toEqual([GREY, GREY]);
      expect(await tank({ 'sensor.top': '13', 'sensor.bottom': '11', 'sensor.duty': 'Cooling' }, id)).toEqual([BLUE, BLUE]);
      expect(await tank({ 'sensor.top': '55', 'sensor.bottom': '15' }, id)).toEqual([HOT, BLUE]);
      expect(await tank({ 'sensor.top': '55', 'sensor.bottom': 'unavailable' }, id)).toEqual([HOT, HOT]);
    }
  });

  it('water_cools_on_its_way_through_an_emitter', async () => {
    const cfg = cfgOf({ zones: (['underfloor', 'radiator', 'fan_coil'] as const).map((type) => ({ name: type, type, circuit: 'mixed', control: 'binary_sensor.z', ...(type === 'fan_coil' ? { valve: 'binary_sensor.z' } : {}) })) });
    for (const width of [360, 1300]) {
      const { all } = await show(cfg, { 'binary_sensor.z': 'on' }, { width });
      const { all: off } = await show(cfg, { 'binary_sensor.z': 'off' }, { width });
      for (const i of [0, 1, 2]) {
        const water = (q: typeof all) => q(`[data-device="zone_${i}"] [fill="url(#wat)"], [data-device="zone_${i}"] [stroke="url(#wat)"]`).length;
        expect(water(all), `zone ${i} open`).toBeGreaterThan(0);
        expect(water(off), `zone ${i} closed`).toBe(0);
      }
    }
  });

  it('unmeasured_vessels_follow_the_flow', async () => {
    for (const [id, raw] of [['separator', { template: 'separated', separator: 'header' }], ['volumiser', { template: 'direct', inline_volumiser: true }]] as const) {
      const lit = (all: (s: string) => SVGElement[]) => all(`[data-device="${id}"] .water-on`).length;
      expect(lit((await show(cfgOf(raw), null)).all), id).toBe(0);
      expect(lit((await show(cfgOf(raw))).all), id).toBe(1);
    }
  });

  it('route_says_cooling_while_cooling', async () => {
    const { text } = await show(cfgOf(), { 'sensor.duty': 'Cooling' });
    expect(text()).not.toContain('Space heating');
    expect(text()).toContain('Cooling');
  });

  it('moving_water_is_a_handful_of_animations', async () => {
    // each animated line costs a slow tablet several milliseconds a frame
    const { all } = await show(cfgOf());
    expect(all('.pipe.on').length).toBeGreaterThan(8);
    expect(all('.dash').length).toBeLessThanOrEqual(4);
  });

  it('hot_water_stays_warm_while_cooling', async () => {
    const { all } = await show(cfgOf(), { 'sensor.duty': 'Cooling' });
    const at = (value: string) => all('text').filter((t) => t.textContent!.includes(value) && !t.classList.contains('lcd')).map((t) => t.classList.contains('water'));
    expect(at('34.1')).toEqual([true]);                // flow water: the cooling colour
    expect(at('46.2')).toEqual([false, true]);         // cylinder, then buffer
  });

  it('cooling_uses_the_3d_colours', async () => {
    expect((await show(cfgOf(), { 'sensor.duty': 'Cooling' })).one('.drawing').classList.contains('cooling')).toBe(true);
  });
});
