/** Which pipe keys carry each run of the drawing, for every arrangement (see PrimaryPipe in scene/plant.ts). */
import type { SchematicModel, SchematicZone } from './model';
import type { DeviceKind } from './geometry';
import { t, type Lang } from '../i18n';

export interface ZoneGroup {
  id: 'mixed' | 'direct' | 'primary';
  label: string;
  /** The unmixed circuit's supply temperature or state. */
  value?: string;
  zones: SchematicZone[];
  /** The mains that run while this group's pump does. */
  keys: string[];
  pump: boolean;
  valve: boolean;
  role?: string;
}
export interface Plumbing {
  /** Out of the plant's main source, and back into it. */
  out: string; back: string;
  /** From the diverter (or the source) towards the heating side, and back from it. */
  toHeat: string; fromHeat: string;
  /** Into the separator or the emitters: `toHeat`, joined by a hybrid's boiler. */
  source: string;
  /** Between the hybrid boiler's return tee and the cylinder's. */
  heatShare: string;
  groups: ZoneGroup[];
  boilerKind: DeviceKind | null;
  hybrid: boolean;
}

export function plumbing(m: SchematicModel, lang: Lang): Plumbing {
  const p = m.parts;
  const has = (k: string) => (p.primaryPipes as string[]).includes(k);
  const boilerOnly = p.boiler && !p.heatPump;
  const hybrid = p.boiler && p.heatPump;
  const out = boilerOnly ? 'boiler_flow' : 'primary_flow';
  const back = boilerOnly ? 'boiler_return' : 'primary_return';
  const toHeat = ['to_buffer', 'to_separator', 'to_emitters'].find(has) ?? out;
  const fromHeat = ['buffer_return', 'separator_return', 'emitters_return'].find(has) ?? back;
  const of = (id: ZoneGroup['id']) => m.zones.filter((z) => z.circuit === id);
  const groups: ZoneGroup[] = [
    { id: 'primary' as const, label: t(lang, 'sch.emitters'), zones: of('primary'), keys: [toHeat], pump: false, valve: false },
    { id: 'mixed' as const, label: t(lang, m.mixingValve ? 'sch.mixedCircuit' : 'sch.distCircuit'), zones: of('mixed'), keys: p.mains.mixed, pump: true,
      valve: m.mixingValve, role: 'circulator' },
    { id: 'direct' as const, label: t(lang, 'sch.unmixedCircuit'), value: m.directFlow ?? undefined, zones: of('direct'), keys: p.mains.direct, pump: true, valve: false },
  ].filter((g) => g.zones.length);
  return {
    out, back, toHeat, fromHeat, hybrid, groups,
    source: hybrid ? 'source_supply' : toHeat,
    heatShare: has('to_separator') ? 'to_separator' : back,
    boilerKind: !p.boilerModel ? null : p.boilerModel === 'boiler_wall' ? 'boiler_wall' : p.hopper ? 'boiler_pellet' : 'boiler_floor',
  };
}
