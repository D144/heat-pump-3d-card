import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createEngine = vi.fn();
vi.mock('../src/scene/engine', () => ({ createEngine: (...a: unknown[]) => createEngine(...a) }));

import '../src/heat-pump-3d-card';
import { HUD_TAG, SCHEMATIC_TAG } from '../src/identity';
import type { HomeAssistant } from '../src/types';
import { makeHass } from './preset-hass';
import { zones } from './schematic-plants';

type Card = HTMLElement & { setConfig(c: unknown): void; hass: HomeAssistant; updateComplete: Promise<unknown> };
type Drawing = HTMLElement & { light: boolean; label: string; engineer: boolean; updateComplete: Promise<unknown> };
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); };
const CONFIG = { template: 'buffered', zones: zones(1, 1), entities: { power: 'sensor.p', dhw_top: 'sensor.top' } };
const STATES = { 'sensor.p': { state: '1200', unit: 'W' }, 'sensor.top': { state: '46.2', unit: '°C' } };

async function open(config: object = CONFIG, themes?: { darkMode?: boolean }) {
  const card = document.createElement('heat-pump-3d-card') as Card;
  card.setConfig(config);
  card.hass = { ...makeHass(STATES), themes } as HomeAssistant;
  document.body.append(card);
  await settle();
  const root = card.shadowRoot!;
  const buttons = () => [...root.querySelectorAll('.view-actions button')].map((b) => b.textContent!.trim());
  const press = async (name: string) => {
    [...root.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent!.trim() === name)!.click();
    await settle();
  };
  return { card, root, buttons, press, drawing: () => root.querySelector<Drawing>(SCHEMATIC_TAG)! };
}

describe('2D view in the card', () => {
  beforeEach(() => {
    createEngine.mockReset();
    createEngine.mockImplementation(async () => ({ apply: vi.fn(), onPick: vi.fn(), resetView: vi.fn(), dispose: vi.fn() }));
  });
  afterEach(() => { document.body.replaceChildren(); vi.unstubAllGlobals(); localStorage.clear(); });

  it('show_2d_keeps_the_frame', async () => {
    const { root, press, buttons, drawing } = await open();
    await press('Show 2D');
    expect(root.querySelector('.stage2d ' + HUD_TAG)).not.toBeNull();
    expect(drawing()).not.toBeNull();
    expect(root.querySelector('.stage')).toBeNull();
    expect(buttons()).toEqual(['Show 3D', 'Engineer view', 'ΕΛ']);
    await press('Engineer view');
    expect(drawing().engineer).toBe(true);
    await press('Show 3D');
    expect(root.querySelector('.stage')).not.toBeNull();
    expect(createEngine).toHaveBeenCalledTimes(2);
  });

  it('engineer_panel_stands_below_the_drawing', async () => {
    const { root, press } = await open();
    await press('Show 2D');
    expect(root.querySelectorAll('.stage2d ' + HUD_TAG)).toHaveLength(1);
    await press('Engineer view');
    const [head, panel] = [...root.querySelectorAll('.stage2d ' + HUD_TAG)].map((h) => h.shadowRoot!);
    expect(head.querySelector('.eng')).toBeNull();
    expect(head.querySelector('.top')).not.toBeNull();
    expect(panel.querySelector('.eng')).not.toBeNull();
    expect(panel.querySelector('.top, .say, .pill')).toBeNull();
    expect(root.querySelector(`${SCHEMATIC_TAG} ~ ${HUD_TAG}`)).not.toBeNull();
  });

  it('failed_3d_shows_the_same_drawing', async () => {
    createEngine.mockRejectedValue(new Error('no WebGL'));
    const { root, buttons, drawing } = await open();
    expect(drawing()).not.toBeNull();
    expect(root.querySelector('.stage2d [role="status"]')?.textContent).toContain('no WebGL');
    expect(buttons()[0]).toBe('Retry 3D');
  });

  it('text_is_folded_away', async () => {
    const { root, press } = await open();
    await press('Show 2D');
    const details = root.querySelector<HTMLDetailsElement>('details.as-text')!;
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')!.textContent).toBe('Details as text');
    expect(details.querySelector('.schematic')).not.toBeNull();
  });

  it('titles_match_the_layout', async () => {
    for (const [template, title, label] of [['buffered', 'Plant with buffer tank', 'Buffered system pipework'], ['heating_only', 'Space heating only', 'Heating-only system pipework'],
      ['separated', 'Hydraulically separated plant', 'Hydraulically separated system'], ['direct', 'Direct to emitters', 'Direct system pipework']]) {
      const { root, press, drawing } = await open({ ...CONFIG, template });
      await press('Show 2D');
      expect(root.querySelector('.schematic h3')!.textContent, template).toBe(title);
      expect(root.querySelector('.schematic')!.getAttribute('aria-label')).toBe(label);
      expect(drawing().label).toBe(label);
    }
  });

  it('a_tap_opens_history', async () => {
    const { card, press, drawing } = await open();
    await press('Show 2D');
    let entity = '';
    card.addEventListener('hass-more-info', (e) => { entity = (e as CustomEvent).detail.entityId; });
    await drawing().updateComplete;
    drawing().shadowRoot!.querySelector('[data-role="dhw"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(entity).toBe('sensor.top');
  });

  it('follows_the_theme', async () => {
    const lit = async (darkMode?: boolean, browserLight = false) => {
      vi.stubGlobal('matchMedia', () => ({ matches: browserLight }));
      const { root, press, drawing } = await open(CONFIG, darkMode === undefined ? undefined : { darkMode });
      await press('Show 2D');
      return [drawing().hasAttribute('light'), root.querySelector(HUD_TAG)!.hasAttribute('light'), root.querySelector('.stage2d')!.classList.contains('light')];
    };
    expect(await lit(false)).toEqual([true, true, true]);
    expect(await lit(true, true)).toEqual([false, false, false]);
    expect(await lit(undefined, true)).toEqual([true, true, true]);
    expect(await lit(undefined, false)).toEqual([false, false, false]);
  });

  it('status_view_is_unchanged', async () => {
    const { root, drawing } = await open({ ...CONFIG, view: 'status' });
    expect(drawing()).toBeNull();
    expect(root.querySelector('.status')).not.toBeNull();
    expect(root.querySelector('.schematic')).toBeNull();
  });
});
