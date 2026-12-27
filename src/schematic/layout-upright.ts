/**
 * The drawing turned upright for narrow cards: supply down the left, return up the right, one row per device and zone.
 * Half-tablet cards get the same two halves side by side (plant left, zones right).
 */
import { DEVICE, Sheet, portOf, roomFor, wrapText, type DeviceKind, type Layout, type PlacedText, type Pt } from './geometry';
import type { SchematicModel } from './model';
import { plumbing, type Plumbing } from './plumbing';
import { t, type Lang } from '../i18n';

const NAME = 15, SMALL = 13;
/** Distance of a row's edge, the plant's rails, and the circuits' outer and inner rails from the block's edge. */
const EDGE = 62, RAIL = 26, OUTER = 12, INNER = 38;
const ROW = 82, GAP = 14, ZONE = 64, ZONE_GAP = 8;
/** How far the supply and the return leave the plant below its last row (side by side: apart, so they can cross). */
const EXIT = 16;

type Line = { id: string; text: string; value?: string; tone?: PlacedText['tone']; engineer?: true };

class Block {
  constructor(readonly s: Sheet, readonly m: SchematicModel, readonly pl: Plumbing, readonly lang: Lang, readonly w: number) {}

  /** A framed device: its drawing(s) on the left, its name and values beside it. Returns the row's bottom. */
  row(id: string, y: number, icons: { id: string; kind: DeviceKind; role?: string }[], name: string, lines: Line[], role?: string): { mid: number; end: number } {
    const { s, w } = this;
    const icon0 = icons.length > 1 ? 56 + 4 + 28 + 4 : icons.length ? 62 + 4 : 0;
    const tx = EDGE + 6 + icon0 + 4, max = w - EDGE - 6 - tx;
    const names = wrapText(name, NAME, max);
    const h = Math.max(ROW, 16 + (names.length + lines.length) * 18);
    s.frames.push({ id, x: EDGE, y, w: w - 2 * EDGE, h, ...(role ? { role } : {}) });
    let x = EDGE + 6;
    icons.forEach((icon, i) => {
      const d = DEVICE[icon.kind];
      const scale = i ? Math.min(28 / d.w, 48 / d.h) : Math.min((icons.length > 1 ? 54 : 62) / d.w, 70 / d.h);
      s.device(icon.id, icon.kind, x + (i || icons.length > 1 ? 0 : (62 - d.w * scale) / 2), y + (h - d.h * scale) / 2, { scale, ...(icon.role ? { role: icon.role } : {}) });
      x += (i ? 28 : icons.length > 1 ? 56 : 62) + 4;
    });
    const first = y + (h - 18 * (lines.length + names.length)) / 2 + 14;
    names.forEach((n, i) => s.text(i ? `${id}_label_${i}` : `${id}_label`, tx, first + 18 * i, n, { size: NAME, anchor: 'start', max }));
    lines.forEach((l, i) => s.text(l.id, tx, first + 18 * (i + names.length), l.text, { size: SMALL, anchor: 'start', max, value: l.value, tone: l.tone ?? 'muted', ...(l.engineer ? { engineer: true } : {}) }));
    return { mid: y + h / 2, end: y + h };
  }

  /** Source, cylinder, boiler and separator. `P` and `R`: the pipe ends that go on to the zones, down to `end`. */
  plant(y: number, side: boolean): { P: Pt[]; R: Pt[]; Pkeys: string[]; end: number } {
    const { s, m, pl, lang, w } = this;
    const { parts } = m;
    const tr = (k: Parameters<typeof t>[1]) => t(lang, k);
    const a = RAIL, r = w - RAIL, left = EDGE, right = w - EDGE;
    const readings: Line[] = m.boilerReadings.map((l) => ({ id: l.id, text: l.label, value: l.value, tone: l.tone === 'plain' ? 'muted' : l.tone }));

    const src = !parts.heatPump
      ? this.row('source', y, [{ id: 'boiler', kind: pl.boilerKind! }], tr('sch.boiler'), readings, 'boiler')
      : this.row('source', y, parts.monobloc
        ? [{ id: 'outdoor', kind: 'outdoor_monobloc', role: 'outdoor' }, { id: 'controller', kind: 'controller', role: 'hydro' }]
        : [{ id: 'outdoor', kind: 'outdoor_split', role: 'outdoor' }, { id: 'hydro', kind: 'hydro', role: 'hydro' }],
      tr('sch.heatPump'), [{ id: 'outside', text: tr('chip.outside'), value: m.temps.outdoor }]);
    const flow = `${tr('chip.flow')} ${m.temps.flow}`, ret = `${tr('chip.return')} ${m.temps.ret}`;
    const stacked = roomFor(tr('chip.flow'), SMALL) + roomFor(tr('chip.return'), SMALL) + 12 > w - 2 * RAIL - 24;
    s.text('flow', a + 12, src.end + 19, flow, { size: SMALL, tone: 'hot', anchor: 'start' });
    s.text('return', r - 12, src.end + (stacked ? 35 : 19), ret, { size: SMALL, tone: 'cold', anchor: 'end' });
    y = src.end + (stacked ? 46 : 30);

    // the supply so far (not yet closed) and the return's next tee upwards
    let supply: Pt[] = [[left, src.mid], [a, src.mid]], key = pl.out;
    let tee: Pt[] = [[r, src.mid], [right, src.mid]], up = [pl.back];
    let end = y - 6;     // below the two temperatures, which nothing may cross
    if (parts.cylinder) {
      const c = this.row('cylinder', y, [{ id: 'cylinder', kind: 'cylinder' }], tr('chip.hotWater'),
        [{ id: 'dhw_top', text: m.temps.dhwTop, tone: 'hot' }, { id: 'dhw_bottom', text: m.temps.dhwBottom, tone: 'cold', engineer: true }], 'dhw');
      const v = s.device('diverter', 'diverter', a - 23.5, c.mid - 11.5, { scale: 0.5, turn: 'swap' });
      s.pipe('supply', [key], 'flow', [...supply, portOf(v, 'in')]);
      s.pipe('to_dhw', ['to_dhw'], 'flow', [portOf(v, 'dhw'), [left, c.mid]]);
      s.pipe('dhw_return', ['dhw_return'], 'return', [[right, c.mid], [r, c.mid]]);
      s.pipe('back', up, 'return', [[r, c.mid], ...tee]);
      supply = [portOf(v, 'heat')]; key = pl.toHeat; tee = [[r, c.mid]]; up = [];
      end = c.end; y = end + GAP;
    }
    if (pl.hybrid) {
      const b = this.row('boiler', y, [{ id: 'boiler', kind: pl.boilerKind! }], tr('sch.boiler'), readings, 'boiler');
      s.pipe(key === pl.out ? 'supply' : 'heating', [key], 'flow', [...supply, [a, b.mid]]);
      s.pipe('boiler_flow', ['boiler_flow'], 'flow', [[left, b.mid], [a, b.mid]]);
      s.pipe('boiler_return', ['boiler_return'], 'return', [[r, b.mid], [right, b.mid]]);
      s.pipe('heat_return', [...new Set([pl.heatShare, ...up])], 'return', [[r, b.mid], ...tee]);
      supply = [[a, b.mid]]; key = pl.source; tee = [[r, b.mid]]; up = [];
      end = b.end; y = end + GAP;
    }
    const heating = key === pl.out ? 'supply' : 'heating';
    const back = [...new Set([pl.fromHeat, ...up])];
    const mains = pl.groups.flatMap((g) => g.keys);
    const zoned = pl.groups.length > 0;

    if (parts.buffer || parts.header) {
      const c = this.row('separator', y, [{ id: 'separator', kind: parts.header ? 'header' : 'buffer' }], tr(parts.header ? 'sch.header' : 'sch.buffer'),
        parts.header ? [] : [{ id: 'buffer_top', text: m.temps.bufTop, tone: 'hot' }, { id: 'buffer_bottom', text: m.temps.bufBottom, tone: 'cold', engineer: true }],
        parts.header ? undefined : 'buffer');
      const shared = parts.separator === 'buffer_2' || parts.separator === 'buffer_3';
      const mid = w / 2;
      // out of the tank's underside: side by side the supply leaves on the right, towards the zones
      const [outX, inX] = side ? [mid + 30, mid - 30] : [mid - 30, mid + 30];
      let P: Pt[] = [[outX, c.end]], R: Pt[] = [[inX, c.end]];
      if (shared) {
        s.pipe(heating, [key], 'flow', [...supply, [a, c.mid]]);
        s.pipe('tank_supply', [pl.source, ...mains], 'flow', [[a, c.mid], [left, c.mid]], [pl.source]);
        P = [[a, c.mid]];
      } else s.pipe(heating, [key], 'flow', [...supply, [a, c.mid], [left, c.mid]]);
      if (parts.separator === 'buffer_2') {
        s.pipe('tank_return', [pl.fromHeat, ...mains], 'return', [[right, c.mid], [r, c.mid]], [pl.source]);
        s.pipe('source_return', back, 'return', [[r, c.mid], ...tee]);
        R = [[r, c.mid]];
      } else s.pipe('source_return', back, 'return', [[right, c.mid], [r, c.mid], ...tee]);
      return { P: zoned ? P : [], R, Pkeys: mains, end: c.end };
    }

    // straight to the emitters: the supply and the return's last tee run on
    let R: Pt[] = tee;
    let Rkeys = back;
    if (parts.volumiser) {
      const v = this.row('volumiser', y, [{ id: 'volumiser', kind: 'volumiser' }], tr('sch.volumiser'), []);
      s.pipe('volumiser_out', [...new Set(['volumiser_out', ...up])], 'return', [[right, v.mid - 16], [r, v.mid - 16], ...tee]);
      R = [[r, v.mid + 16], [right, v.mid + 16]];
      Rkeys = [pl.fromHeat];
      end = v.end; y = end + GAP;
    }
    if (!zoned) {
      const f = this.row('no_zones', y, [], tr('sch.emitters'), []);
      s.pipe(heating, [pl.toHeat], 'flow', [...supply, [a, f.mid], [left, f.mid]]);
      s.pipe('emitters_return', Rkeys, 'return', [[right, f.mid], [r, f.mid], ...R]);
      return { P: [], R: [], Pkeys: [], end: f.end };
    }
    this.direct = { heating, keys: Rkeys };
    return { P: supply, R, Pkeys: [pl.toHeat], end };
  }
  direct?: { heating: string; keys: string[] };

  /** The circuits and their zones, from `y` down, at `ox`. Returns where each circuit joins the outer rails. */
  zones(ox: number, y: number): { taps: { y: number; keys: string[] }[]; end: number } {
    const { s, m, pl, w } = this;
    const X1 = ox + OUTER, X2 = ox + w - OUTER, x1 = ox + INNER, x2 = ox + w - INNER, left = ox + EDGE, right = ox + w - EDGE;
    const taps: { y: number; keys: string[] }[] = [];
    for (const g of pl.groups) {
      const j = y;
      taps.push({ y: j, keys: g.keys });
      let from: Pt[] = [[X1, j], [x1, j]];
      if (g.valve) {
        const v = s.device('mixing_valve', 'mixing_valve', x1 - 12, j + 12, { scale: 0.5, turn: 'swap' });
        s.pipe('to_valve', g.keys, 'flow', [...from, portOf(v, 'hot')]);
        const cold = portOf(v, 'cold');
        s.pipe('bypass', g.keys, 'return', [[x2, cold[1]], cold]);
        from = [portOf(v, 'out')];
      }
      if (g.pump) {
        // the pump drawing looks the same both ways up: here the water enters at the top
        const p = s.device(`${g.id}_pump`, 'pump', x1 - 9.3, j + (g.valve ? 44 : 14), { scale: 0.62, ...(g.role ? { role: g.role } : {}) });
        s.pipe(`${g.id}_to_pump`, g.keys, 'flow', [...from, portOf(p, 'out')]);
        from = [portOf(p, 'in')];
      }
      if (g.value !== undefined) s.text(`${g.id}_value`, left, j + 51, g.value, { size: SMALL, anchor: 'start', tone: 'muted', max: right - left });
      s.text(`${g.id}_label`, left, j + (g.valve ? 62 : g.value !== undefined ? 32 : g.pump ? 38 : 20), g.label, { size: SMALL, anchor: 'start', tone: 'muted', max: right - left });
      const top = j + (g.valve ? 90 : g.pump ? 60 : 34);
      const ins: { at: Pt; key: string }[] = [], outs: { at: Pt; key: string }[] = [];
      g.zones.forEach((z, k) => {
        const zy = top + k * (ZONE + ZONE_GAP);
        const id = `zone_${z.index}`;
        s.frames.push({ id, x: left, y: zy, w: right - left, h: ZONE, role: id });
        const d = s.device(id, z.type, left + 8, zy + 8, { scale: 0.62, role: id, zone: z.index });
        const into = portOf(d, 'in'), out = portOf(d, 'out'), low = zy + ZONE - 9;
        // the return passes under the name and the value
        s.pipe(`${id}_flow`, [`${id}_flow`], 'flow', [[x1, into[1]], into]);
        s.pipe(`${id}_return`, [`${id}_return`], 'return', [out, [out[0] + 6, out[1]], [out[0] + 6, low], [x2, low]]);
        ins.push({ at: [x1, into[1]], key: `${id}_flow` });
        outs.push({ at: [x2, low], key: `${id}_return` });
        s.text(`${id}_name`, left + 76, zy + 21, z.name, { size: NAME, anchor: 'start', max: right - left - 82, zone: z.index });
        s.text(`${id}_value`, left + 76, zy + 39, z.value, { size: SMALL, anchor: 'start', max: right - left - 82, tone: 'muted', zone: z.index });
      });
      s.rail(`${g.id}_supply`, 'flow', from, g.keys, ins, true);
      s.rail(`${g.id}_return`, 'return', [[X2, j], [x2, j]], g.keys, outs, false);
      y = top + g.zones.length * (ZONE + ZONE_GAP) - ZONE_GAP + 22;
    }
    return { taps, end: y - 22 };
  }
}

export function layoutUpright(m: SchematicModel, lang: Lang, width = 360): Layout {
  const w = Math.min(360, Math.max(280, Math.round(width) || 360));
  const s = new Sheet();
  const pl = plumbing(m, lang);
  const b = new Block(s, m, pl, lang, w);
  const p = b.plant(12, false);
  if (!pl.groups.length) return s.finish(w, p.end + 14);
  const turn = p.end + EXIT;
  const z = b.zones(0, turn + 20);
  const { P, R } = p;
  s.pipe(b.direct?.heating ?? 'distribution', p.Pkeys, 'flow', [...P, [P[P.length - 1][0], turn], [OUTER, turn]]);
  s.riser('supply_riser', 'flow', OUTER, turn, z.taps, true);
  s.riser('return_riser', 'return', w - OUTER, turn, z.taps, false);
  s.pipe(b.direct ? 'emitters_return' : 'distribution_return', b.direct?.keys ?? p.Pkeys, 'return', [[w - OUTER, turn], [R[0][0], turn], ...R]);
  return s.finish(w, z.end + 14);
}

export function layoutColumns(m: SchematicModel, lang: Lang): Layout {
  const w = 360, ox = 380;
  const s = new Sheet();
  const pl = plumbing(m, lang);
  const b = new Block(s, m, pl, lang, w);
  const p = b.plant(24, true);
  if (!pl.groups.length) return s.finish(ox + w, p.end + 14);
  const z = b.zones(ox, 34);
  const { P, R } = p;
  const turn = p.end + EXIT, gap = w + 6, top = 12, riserX = ox + OUTER, returnX = ox + w - OUTER;
  s.pipe(b.direct?.heating ?? 'distribution', p.Pkeys, 'flow', [...P, [P[P.length - 1][0], turn], [riserX, turn]]);
  s.riser('supply_riser', 'flow', riserX, turn, z.taps, true);
  // the return comes back over the top and down between the halves
  s.riser('return_riser', 'return', returnX, top, z.taps, false);
  const tank = !b.direct && m.parts.separator !== 'buffer_2';
  const low = tank ? turn + 14 : b.direct && !m.parts.volumiser ? p.end + 6 : R[0][1];
  s.pipe(b.direct ? 'emitters_return' : 'distribution_return', b.direct?.keys ?? p.Pkeys, 'return', [[returnX, top], [gap, top], [gap, low], [R[0][0], low], ...R]);
  return s.finish(ox + w, Math.max(turn + 14, z.end) + 14);
}
