/** Every plant the card can draw (layouts × separators × sources × fuels × units × 0-8 zones) and a layout checker. */
import { BOILER_FUELS, SEPARATORS, validateConfig, type HeatPumpCardConfig } from '../src/config';
import { DEVICE, portOf, textBox, type Box, type Layout, type PlacedDevice, type Pt } from '../src/schematic/geometry';
import { buildModel, type SchematicModel } from '../src/schematic/model';
import { deriveState } from '../src/state/derive';
import type { Lang } from '../src/i18n';
import { makeHass } from './preset-hass';

const TYPES = ['underfloor', 'radiator', 'fan_coil'] as const;
export const READINGS = { outdoor_temp: 'sensor.t', flow_temp: 'sensor.t', return_temp: 'sensor.t', dhw_top: 'sensor.t', dhw_bottom: 'sensor.t',
  buffer_top: 'sensor.t', buffer_bottom: 'sensor.t', compressor_running: 'binary_sensor.on', duty: 'sensor.duty',
   boiler_supply: 'sensor.b1', boiler_return: 'sensor.b2', boiler_modulation: 'sensor.b3', boiler_flue_temp: 'sensor.b4',
  boiler_status: 'sensor.b5', pellet_level: 'sensor.b6', oil_tank_level: 'sensor.b7' };
/** Long but realistic readings: overlaps come from real values, not from dashes. */
const T = { state: '-12.5', unit: '°C' };
const HASS = makeHass({ 'sensor.t': T, 'sensor.b1': { ...T, state: '68.5' }, 'sensor.b2': { ...T, state: '52.5' }, 'sensor.b3': { state: '100', unit: '%' },
  'sensor.b4': { ...T, state: '108.5' }, 'sensor.b5': { state: 'Heating up' }, 'sensor.b6': { state: '100', unit: '%' }, 'sensor.b7': { state: '1850', unit: 'L' },
  'binary_sensor.on': { state: 'on' }, 'sensor.duty': { state: 'Heating' }, 'climate.z': { state: 'heat' } });

export const liveModel = (cfg: HeatPumpCardConfig, lang: Lang) => buildModel(cfg, deriveState(cfg, HASS, lang), lang);

export function zones(mixed: number, direct: number, name = (i: number) => `Living room ${i + 1}`) {
  return Array.from({ length: mixed + direct }, (_, i) => ({ name: name(i), type: TYPES[i % 3], circuit: i < mixed ? 'mixed' : 'direct',
    ...(i % 2 ? { temperature: 'sensor.t' } : { control: 'climate.z' }) }));
}

const LAYOUTS: Record<string, unknown>[] = [
  { template: 'buffered', mixing_valve: true }, { template: 'buffered' }, { template: 'heating_only', mixing_valve: true },
  ...[true, false].flatMap((enabled) => [true, false].map((inline_volumiser) => ({ template: 'direct', dhw: { enabled }, inline_volumiser }))),
  ...SEPARATORS.flatMap((separator) => [true, false].flatMap((enabled) => [
    { source: 'heat_pump' }, ...['boiler', 'hybrid'].flatMap((source) => BOILER_FUELS.map((fuel) => ({ source, boiler: { fuel } }))),
  ].map((s) => ({ template: 'separated', separator, mixing_valve: true, dhw: { enabled }, ...s })))),
];

export function* everyPlant(): Generator<{ name: string; cfg: HeatPumpCardConfig }> {
  for (const layout of LAYOUTS) for (const kind of ['split', 'monobloc']) {
    if (layout.source === 'boiler' && kind === 'monobloc') continue;
    for (let n = 0; n <= 8; n++) for (let mixed = 0; mixed <= n; mixed++) {
      const cfg = validateConfig({ ...layout, unit: { kind }, zones: zones(mixed, n - mixed), entities: READINGS,
        circuits: { direct: { pump: 'binary_sensor.on', flow_temp: 'sensor.t' } } });
      yield { name: `${JSON.stringify(layout)} ${kind} ${mixed}+${n - mixed}`, cfg };
    }
  }
}

const hit = (a: Box, b: Box, gap = 0) => a.x < b.x + b.w - gap && b.x < a.x + a.w - gap && a.y < b.y + b.h - gap && b.y < a.y + a.h - gap;
const inside = (a: Box, b: Box) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;
const near = (a: Pt, b: Pt) => Math.abs(a[0] - b[0]) < 0.6 && Math.abs(a[1] - b[1]) < 0.6;
const segs = (pts: Pt[]) => pts.slice(1).map((p, i) => [pts[i], p] as const);
const segBox = ([a, b]: readonly [Pt, Pt], r: number): Box =>
  ({ x: Math.min(a[0], b[0]) - r, y: Math.min(a[1], b[1]) - r, w: Math.abs(a[0] - b[0]) + 2 * r, h: Math.abs(a[1] - b[1]) + 2 * r });
const onSeg = (p: Pt, [a, b]: readonly [Pt, Pt]) =>
  p[0] >= Math.min(a[0], b[0]) - 0.6 && p[0] <= Math.max(a[0], b[0]) + 0.6 && p[1] >= Math.min(a[1], b[1]) - 0.6 && p[1] <= Math.max(a[1], b[1]) + 0.6;
const onEdge = (p: Pt, f: Box) => onSeg(p, [[f.x, f.y], [f.x + f.w, f.y]]) || onSeg(p, [[f.x, f.y + f.h], [f.x + f.w, f.y + f.h]])
  || onSeg(p, [[f.x, f.y], [f.x, f.y + f.h]]) || onSeg(p, [[f.x + f.w, f.y], [f.x + f.w, f.y + f.h]]);

/** Every way this drawing is wrong, one line each. */
export function problems(l: Layout, m: SchematicModel): string[] {
  const out: string[] = [];
  const page: Box = { x: 0, y: 0, w: l.width, h: l.height };
  const texts = l.texts.map((t) => ({ t, b: textBox(t) }));
  const span = new Map(l.pipes.map((p) => [p, segBox([[Math.min(...p.pts.map((q) => q[0])), Math.min(...p.pts.map((q) => q[1]))],
    [Math.max(...p.pts.map((q) => q[0])), Math.max(...p.pts.map((q) => q[1]))]], 1)]));
  // a room's pipes run through its frame to the emitter itself; other framed devices are connected at the frame
  const framed = (d: PlacedDevice) => d.zone === undefined && l.frames.some((f) => inside(d.box, f));
  const ports = l.devices.filter((d) => !framed(d)).flatMap((d) => Object.keys(DEVICE[d.kind].ports).map((k) => ({ d, k, p: portOf(d, k) })));
  if (JSON.stringify(l).includes('null') && !Number.isFinite(l.width + l.height)) out.push('not a number');

  l.devices.forEach((d, i) => {
    if (!inside(d.box, page)) out.push(`${d.id} outside`);
    for (const e of l.devices.slice(i + 1)) if (hit(d.box, e.box, 1)) out.push(`${d.id} on ${e.id}`);
    for (const f of l.frames) if (hit(d.box, f, 1) && !inside(d.box, f)) out.push(`${d.id} across frame ${f.id}`);
  });
  l.frames.forEach((f, i) => {
    if (!inside(f, page)) out.push(`frame ${f.id} outside`);
    for (const e of l.frames.slice(i + 1)) if (hit(f, e, 1)) out.push(`frame ${f.id} on ${e.id}`);
  });
  texts.forEach(({ t, b }, i) => {
    if (!inside(b, page)) out.push(`text ${t.id} outside`);
    for (const e of texts.slice(i + 1)) if (hit(b, e.b, 1)) out.push(`text ${t.id} on ${e.t.id}`);
    for (const d of l.devices) if (hit(b, d.box, 1) && !(t.pill && inside(b, d.box))) out.push(`text ${t.id} on ${d.id}`);
    for (const f of l.frames) if (hit(b, f, 1) && !inside(b, f)) out.push(`text ${t.id} across frame ${f.id}`);
    for (const p of l.pipes) if (hit(span.get(p)!, b, -4) && segs(p.pts).some((s) => hit(segBox(s, 4), b))) out.push(`pipe ${p.id} over text ${t.id}`);
  });
  for (const p of l.pipes) {
    if (!p.pts.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y) && x >= 4 && y >= 4 && x <= l.width - 4 && y <= l.height - 4)) out.push(`pipe ${p.id} outside`);
    for (const s of segs(p.pts)) {
      if (s[0][0] !== s[1][0] && s[0][1] !== s[1][1]) out.push(`pipe ${p.id} is not straight`);
      const mid: Pt = [(s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2];
      for (const d of [...l.devices.filter((x) => !framed(x)).map((x) => ({ id: x.id, box: x.box })), ...l.frames.map((f) => ({ id: f.id, box: f }))]) {
        if (!hit(segBox(s, 0.1), d.box, 3)) continue;
        if (p.id.startsWith(`${d.id}_`) && l.frames.some((f) => f.id === d.id && f === d.box)) continue;
        // a pipe may reach a connection just inside the outline, not run on through the device
        const joined = ports.some((o) => o.d.id === d.id && (near(o.p, s[0]) || near(o.p, s[1])));
        const inner = { x: d.box.x + 3, y: d.box.y + 3, w: d.box.w - 6, h: d.box.h - 6 };
        if (!joined || inside({ x: mid[0], y: mid[1], w: 0, h: 0 }, inner)) out.push(`pipe ${p.id} through ${d.id}`);
      }
    }
    for (const [x, y] of p.hops) {        // the bridge is 18 wide and must fit between corners and other bridges
      const run = segs(p.pts).find((s) => s[0][1] === s[1][1] && onSeg([x, y], s))!;
      if (run.some((c) => Math.abs(c[0] - x) < 10) || p.hops.some((h) => h[1] === y && h[0] !== x && Math.abs(h[0] - x) < 18)) out.push(`pipe ${p.id} has no room for its bridge at ${x},${y}`);
    }
    for (const end of [p.pts[0], p.pts[p.pts.length - 1]]) {
      const ok = ports.some((o) => near(o.p, end)) || l.frames.some((f) => onEdge(end, f))
        || l.pipes.some((q) => q !== p && q.kind === p.kind && segs(q.pts).some((s) => onSeg(end, s)));
      if (!ok) out.push(`pipe ${p.id} ends nowhere at ${end}`);
    }
    for (const q of l.pipes) if (q !== p && hit(span.get(p)!, span.get(q)!)) for (const s of segs(p.pts)) for (const u of segs(q.pts)) {
      const sv = s[0][0] === s[1][0], uv = u[0][0] === u[1][0];
      if (sv === uv) {
        const o = hitLength(s, u);
        if (o > 1) out.push(`pipe ${p.id} lies on ${q.id}`);
      } else {
        const x: Pt = sv ? [s[0][0], u[0][1]] : [u[0][0], s[0][1]];
        const strictly = (g: readonly [Pt, Pt]) => onSeg(x, g) && !near(x, g[0]) && !near(x, g[1]);
        if (strictly(s) && strictly(u) && !p.hops.some((h) => near(h, x)) && !q.hops.some((h) => near(h, x))) out.push(`pipe ${p.id} crosses ${q.id} at ${x}`);
        if (p.kind !== q.kind && !p.id.startsWith('ref') && (near(x, s[0]) || near(x, s[1])) && onSeg(x, u) && onSeg(x, s)) out.push(`pipe ${p.id} touches ${q.id} at ${x}`);
      }
    }
  }
  const buffers = new Set(['buffer', 'header']);
  for (const { d, k, p } of ports) {
    if (buffers.has(d.kind)) continue;     // how many of its connections are used is tested by separator
    if (!l.pipes.some((q) => near(q.pts[0], p) || near(q.pts[q.pts.length - 1], p))) out.push(`${d.id}.${k} has no pipe`);
  }
  const keys = new Set(l.pipes.flatMap((p) => p.keys));
  for (const k of m.parts.primaryPipes) if (!keys.has(k) && !k.startsWith('ref_')) out.push(`no pipe shows ${k}`);
  for (const z of m.zones) for (const k of [`zone_${z.index}_flow`, `zone_${z.index}_return`]) if (!keys.has(k)) out.push(`no pipe shows ${k}`);
  for (const k of keys) if (!(k in m.on)) out.push(`unknown pipe key ${k}`);
  return out;
}

function hitLength(s: readonly [Pt, Pt], u: readonly [Pt, Pt]): number {
  const v = s[0][0] === s[1][0] ? 1 : 0;
  if (Math.abs(s[0][1 - v] - u[0][1 - v]) > 0.6) return 0;
  return Math.min(Math.max(s[0][v], s[1][v]), Math.max(u[0][v], u[1][v])) - Math.max(Math.min(s[0][v], s[1][v]), Math.min(u[0][v], u[1][v]));
}

/** Moving pipes with an end that touches no other moving pipe, device or frame: water running into a closed branch. */
export function deadEnds(l: Layout, m: SchematicModel): string[] {
  const moving = l.pipes.filter((p) => p.keys.some((k) => m.on[k]));
  const ports = l.devices.flatMap((d) => Object.keys(DEVICE[d.kind].ports).map((k) => portOf(d, k)));
  return moving.flatMap((p) => [p.pts[0], p.pts[p.pts.length - 1]].filter((end) => !ports.some((o) => near(o, end)) && !l.frames.some((f) => onEdge(end, f))
    && !moving.some((q) => q !== p && q.kind === p.kind && segs(q.pts).some((s) => onSeg(end, s)))).map((end) => `${p.id} at ${end}`));
}

/** Lays out every plant in both languages; each distinct problem once, with the first plant that shows it. */
export function sweep(layout: (m: SchematicModel, lang: Lang) => Layout, every = 1): string[] {
  const found = new Map<string, string>();
  let n = 0;
  for (const lang of ['en', 'el'] as const) for (const { name, cfg } of everyPlant()) {
    if (n++ % every) continue;
    const m = liveModel(cfg, lang);
    for (const p of problems(layout(m, lang), m)) if (!found.has(p)) found.set(p, `${lang} ${name}: ${p}`);
    if (found.size > 20) break;
  }
  return [...found.values()];
}

/** Pipes ending on the separator (its device, or its row on a phone). */
export const onTank = (l: Layout) => {
  const b = l.frames.find((f) => f.id === 'separator') ?? l.devices.find((x) => x.id === 'separator')!.box;
  const at = ([x, y]: Pt) => inside({ x, y, w: 0, h: 0 }, b);
  return l.pipes.filter((p) => at(p.pts[0]) || at(p.pts[p.pts.length - 1])).length;
};
