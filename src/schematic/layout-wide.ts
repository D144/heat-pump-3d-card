/**
 * The full drawing, left to right: supply along the top (S), return along the bottom (B), each device between them.
 * Devices the plant lacks leave no gap.
 */
import { DEVICE, Sheet, portOf, roomFor, rowsOf, textWidth, wrapText, type Layout, type Pt } from './geometry';
import type { SchematicModel } from './model';
import { plumbing } from './plumbing';
import { t, type Lang } from '../i18n';

const NAME = 19, SMALL = 16;
/** Room for a zone's name between its supply and return pipes. */
const NAME_W = 116;
/** A zone row: supply bar, frame, return bar. */
const ROW_H = 180, ROW_GAP = 24, GROUP_GAP = 88;

export function layoutWide(m: SchematicModel, lang: Lang): Layout {
  const s = new Sheet();
  const { parts } = m;
  const pl = plumbing(m, lang);
  const boilerOnly = parts.boiler && !parts.heatPump;

  // Zone rows first: two circuits with wrapped rows make the drawing taller, and the plant is centred beside them.
  const S0 = 100, B0 = 510;
  const single = pl.groups.length === 1;
  let y = single ? S0 : 62;
  const rows = pl.groups.map((g) => {
    const out = rowsOf(g.zones).map((zones) => { const row = { zones, yf: y, yr: y + ROW_H }; y += ROW_H + ROW_GAP; return row; });
    y += GROUP_GAP - ROW_GAP;
    return out;
  });
  const zonesEnd = pl.groups.length ? y - GROUP_GAP + 40 : 0;
  const readings = m.boilerReadings;
  const plantEnd = pl.hybrid && readings.length ? B0 + 32 + readings.length * 20
    : boilerOnly ? Math.max(550, 500 + readings.length * 19) : 550;
  const height = Math.max(plantEnd, zonesEnd);
  const dy = Math.max(0, Math.round((zonesEnd - plantEnd) / 2));
  const S = S0 + dy, B = B0 + dy;

  // --- the source: outdoors and through the wall, or the boiler on a boiler source
  let x: number, returnX: number, outdoorWidth = 0, supply: Pt[], back: Pt[];
  if (boilerOnly) {
    const kind = pl.boilerKind!;
    const floor = kind !== 'boiler_wall';
    const area = Math.max(DEVICE[kind].w + 20, ...readings.map((r) => roomFor(r.label, SMALL)), textWidth(t(lang, 'sch.boiler'), NAME)) + 12;
    const cx = 10 + area / 2;
    const d = s.device('boiler', kind, Math.round(cx - DEVICE[kind].w / 2), (floor ? 235 : 195) + dy, { role: 'boiler' });
    const f = portOf(d, 'flow'), r = portOf(d, 'return');
    if (floor) {
      returnX = 10 + area + 20;
      supply = [f, [f[0], S]];
      back = [[returnX, B], [returnX, r[1]], r];
      x = returnX + 16;
    } else {
      returnX = 10 + area + 14;
      x = returnX + 22;
      supply = [f, [f[0], f[1] + 24], [x, f[1] + 24], [x, S]];
      back = [[returnX, B], [returnX, r[1] + 44], [r[0], r[1] + 44], r];
    }
    const top = floor ? 470 + dy : f[1] + 72;
    s.text('boiler_label', cx, top, t(lang, 'sch.boiler'), { size: NAME });
    readings.forEach((r, i) => s.text(r.id, cx, top + 21 + i * 19, r.label, { value: r.value, tone: 'muted', max: area - 8 }));
  } else {
    const d = s.device('outdoor', parts.monobloc ? 'outdoor_monobloc' : 'outdoor_split', 28, 195 + dy, { role: 'outdoor' });
    s.text('outside', 108, 180 + dy, `${t(lang, 'chip.outside')} ${m.temps.outdoor}`, { tone: 'muted' });
    s.text('outdoor_label', 104, 430 + dy, t(lang, 'sch.heatPump'), { size: NAME, max: 194 });
    if (parts.monobloc) {
      outdoorWidth = 222;
      const f = portOf(d, 'flow'), r = portOf(d, 'return');
      returnX = 236; x = 254;
      supply = [f, [x, f[1]], [x, S]];
      back = [[returnX, B], [returnX, r[1]], r];
      s.device('controller', 'controller', x + 16, 200 + dy, { role: 'hydro' });
    } else {
      outdoorWidth = 224;
      const h = s.device('hydro', 'hydro', 242, 195 + dy, { role: 'hydro' });
      const f = portOf(h, 'flow'), r = portOf(h, 'return');
      const liquid: [Pt, Pt] = [portOf(d, 'liquid'), portOf(h, 'liquid')], gas: [Pt, Pt] = [portOf(d, 'gas'), portOf(h, 'gas')];
      s.pipe('ref_liquid', ['ref_liquid'], 'refrigerant', [liquid[1], [liquid[1][0], 390 + dy], [212, 390 + dy], [212, liquid[0][1]], liquid[0]]);
      s.pipe('ref_gas', ['ref_gas'], 'refrigerant', [gas[0], [198, gas[0][1]], [198, 404 + dy], [gas[1][0], 404 + dy], gas[1]]);
      returnX = r[0]; x = 352;
      supply = [f, [f[0], 390 + dy], [x, 390 + dy], [x, S]];
      back = [[returnX, B], r];
    }
  }
  const flowText = `${t(lang, 'chip.flow')} ${m.temps.flow}`;
  const flowRoom = roomFor(t(lang, 'chip.flow'), SMALL);
  const flowX = supply[supply.length - 1][0] + 12;
  s.text('flow', flowX, S + 30, flowText, { tone: 'hot', anchor: 'start' });
  s.text('return', returnX + 12, B + 28, `${t(lang, 'chip.return')} ${m.temps.ret}`, { tone: 'cold', anchor: 'start' });

  // --- hot water, on its diverter
  let at: Pt = [supply[supply.length - 1][0], S], home: Pt = [returnX, B];
  let outKey = pl.out;
  /** Extends the supply along the top. */
  const along = (id: string, key: string, to: Pt[]) => { s.pipe(id, [key], 'flow', [...(id === 'supply' ? supply : [at]), ...to]); at = to[to.length - 1]; };
  let returnTo: string[] = [pl.back];
  let routeEnd = 0;
  if (parts.cylinder) {
    const c = s.device('cylinder', 'cylinder', Math.round(x + (parts.monobloc ? 76 : 38)), 190 + dy, { role: 'dhw' });
    const dv = Math.max(c.box.x + 160, Math.ceil(flowX + flowRoom + 14));
    const v = s.device('diverter', 'diverter', dv - 23, S - 47);
    along('supply', pl.out, [portOf(v, 'in')]);
    at = portOf(v, 'heat');
    outKey = pl.toHeat;
    s.pipe('to_dhw', ['to_dhw'], 'flow', [portOf(v, 'dhw'), [dv, portOf(c, 'in')[1]], portOf(c, 'in')]);
    s.pipe('dhw_return', ['dhw_return'], 'return', [portOf(c, 'out'), [dv, portOf(c, 'out')[1]], [dv, B]]);
    s.pipe('back', [pl.back], 'return', [[dv, B], ...back]);
    s.text('dhw_label', c.box.x + 60, 446 + dy, t(lang, 'chip.hotWater'), { size: NAME });
    s.text('dhw_top', c.box.x + 60, 262 + dy, m.temps.dhwTop, { tone: 'hot', pill: true });
    s.text('dhw_bottom', c.box.x + 60, 400 + dy, m.temps.dhwBottom, { tone: 'cold', pill: true, engineer: true });
    if (m.on[pl.out]) {
      s.text('route', dv + 30, S - 16, t(lang, m.diverter === 'dhw' ? 'sch.hotWater' : m.diverter === 'heating' ? (m.cooling ? 'mode.cooling' : 'sch.spaceHeating') : 'sch.routeUnknown'),
        { tone: 'muted', anchor: 'start' });
    }
    routeEnd = dv + 30 + Math.max(...(['sch.hotWater', 'sch.spaceHeating', 'sch.routeUnknown'] as const).map((k) => textWidth(t(lang, k), SMALL)));
    home = [dv, B];
    returnTo = [];
    x = dv + 42;
  } else x = Math.max(x + (parts.monobloc ? 80 : 20), Math.ceil(flowX + flowRoom + 16));
  /** Runs the return home from `from`; without a cylinder tee it goes all the way into the source. */
  const comeHome = (id: string, keys: string[], from: Pt[]) => {
    s.pipe(id, returnTo.length ? [...new Set([...keys, ...returnTo])] : keys, 'return', [...from, ...(returnTo.length ? back : [home])]);
  };
  const first = () => (at[1] === S && outKey === pl.out && !parts.cylinder ? 'supply' : 'heating');

  // --- a hybrid's boiler joins the heating branch
  if (pl.hybrid) {
    const kind = pl.boilerKind!;
    const floor = kind !== 'boiler_wall';
    const d = s.device('boiler', kind, x + 6, (floor ? 235 : 195) + dy, { role: 'boiler' });
    const f = portOf(d, 'flow'), r = portOf(d, 'return');
    const up = floor ? f[0] : d.box.x + d.box.w + 14;
    const down = floor ? d.box.x + d.box.w + 14 : r[0];
    const [supplyTee, returnTee]: [Pt, Pt] = [[up, S], [down, B]];
    s.pipe('boiler_flow', ['boiler_flow'], 'flow', floor ? [f, supplyTee] : [f, [f[0], f[1] + 24], [up, f[1] + 24], supplyTee]);
    s.pipe('boiler_return', ['boiler_return'], 'return', floor ? [returnTee, [down, r[1]], r] : [returnTee, r]);
    along(first(), outKey, [supplyTee]);
    outKey = pl.source;
    comeHome('heat_return', [pl.heatShare], [returnTee]);
    home = returnTee;
    returnTo = [];
    const cx = d.box.x + d.box.w / 2;
    if (floor) s.text('boiler_label', cx - 4, 470 + dy, t(lang, 'sch.boiler'), { size: NAME });
    else s.text('boiler_label', cx - 4, 182 + dy, t(lang, 'sch.boiler'), { size: NAME });
    const half = Math.max(0, ...readings.map((r) => roomFor(r.label, SMALL))) / 2;
    const left = Math.max(cx, returnX + 24 + roomFor(t(lang, 'chip.return'), SMALL) + half);
    readings.forEach((r, i) => s.text(r.id, left, B + 28 + i * 20, r.label, { value: r.value, tone: r.tone === 'plain' ? 'muted' : r.tone, max: 2 * half }));
    x = Math.max(up, down, d.box.x + d.box.w) + 26;
  }

  // --- the separator: S and B run on to the zones from `P` (supply) and `R` (return)
  const mains = pl.groups.flatMap((g) => g.keys);
  let P: Pt, R: Pt;
  if (parts.buffer || parts.header) {
    const header = parts.header;
    const gap = header ? 74 : 40;
    const d = s.device('separator', header ? 'header' : 'buffer', x + gap, (header ? 205 : 175) + dy, { ...(header ? {} : { role: 'buffer' }) });
    const riserX = x + 14;
    const zoned = pl.groups.length > 0;
    const shared = parts.separator === 'buffer_2' || parts.separator === 'buffer_3';
    const cx = d.box.x + 86;
    if (shared) {
      along(first(), outKey, [[cx, S]]);
      s.pipe('tank_supply', [pl.source, ...mains], 'flow', [[cx, S], portOf(d, 'top')], [pl.source]);
      P = [cx, S];
    } else {
      const p = portOf(d, 'p_in');
      along(first(), outKey, [[riserX, S], [riserX, p[1]], p]);
      P = portOf(d, 's_out');
    }
    if (parts.separator === 'buffer_2') {
      s.pipe('tank_return', [pl.fromHeat, ...mains], 'return', [portOf(d, 'bottom'), [cx, B]], [pl.source]);
      comeHome('source_return', [pl.fromHeat], [[cx, B]]);
      R = [cx, B];
    } else {
      const p = portOf(d, 'p_out');
      comeHome('source_return', [pl.fromHeat], [p, [riserX, p[1]], [riserX, B]]);
      R = portOf(d, 's_in');
    }
    if (header) s.text('separator_label', d.box.x + 28, 190 + dy, t(lang, 'sch.header'), { size: SMALL });
    else {
      s.text('separator_label', parts.separator === 'buffer_2' ? cx + 14 : cx, 450 + dy, t(lang, 'sch.buffer'),
        { size: NAME, ...(parts.separator === 'buffer_2' ? { anchor: 'start' as const } : {}) });
      s.text('buffer_top', cx, 253 + dy, m.temps.bufTop, { tone: 'hot', pill: true });
      s.text('buffer_bottom', cx, 387 + dy, m.temps.bufBottom, { tone: 'cold', pill: true, engineer: true });
    }
    x = d.box.x + d.box.w + (header ? 34 : 0);
    if (!zoned) return s.finish(Math.max(x, d.box.x + d.box.w) + 40, height, outdoorWidth);
  } else {
    // straight to the emitters; the volumiser sits on the shared return
    P = at; R = home;
    if (parts.volumiser) {
      const v = s.device('volumiser', 'volumiser', x + 30, B - 28);
      s.text('volumiser_label', v.box.x + 60, B - 42, t(lang, 'sch.volumiser'), { size: SMALL });
      comeHome('volumiser_out', ['volumiser_out'], [portOf(v, 'out')]);
      R = portOf(v, 'in');
      returnTo = []; home = R;
      x = Math.max(v.box.x + v.box.w, v.box.x + 60 + textWidth(t(lang, 'sch.volumiser'), SMALL) / 2) + 10;
    }
    if (!pl.groups.length) {
      const f = { id: 'no_zones', x: x + 40, y: S + 60, w: 220, h: 110 };
      s.frames.push(f);
      s.text('no_zones', f.x + 110, f.y + 60, t(lang, 'sch.emitters'), { tone: 'muted', max: 204 });
      along(first(), pl.toHeat, [[f.x + 110, S], [f.x + 110, f.y]]);
      homeward([[f.x + 110, f.y + f.h], [f.x + 110, B]]);
      return s.finish(f.x + f.w + 20, height, outdoorWidth);
    }
  }
  /** The emitters' return: into the volumiser, the cylinder's tee or the source. */
  function homeward(from: Pt[]) {
    if (parts.volumiser) s.pipe('emitters_return', [pl.fromHeat], 'return', [...from, R]);
    else comeHome('emitters_return', [pl.fromHeat], from);
  }

  // --- zones: supply riser at fr, return riser at rr, then valve, pump and rows of up to four
  const fr = x + 30, rr = x + 58;
  const most = Math.max(...rows.flat().map((r) => r.zones.length));
  const pumped = pl.groups.some((g) => g.pump);
  const gx = Math.max(pumped ? x + 200 : x + 80, pumped ? 0 : routeEnd);
  const zx = gx + 16, cw = 154;
  let right = zx + cw * most;
  const starts = pl.groups.map((g, i) => ({ y: rows[i][0].yf, keys: g.keys }));
  const isDirect = parts.direct;
  if (isDirect) along(first(), pl.toHeat, [[fr, S]]);
  else s.pipe('distribution', mains, 'flow', [P, [fr, P[1]]]);
  s.riser('supply_riser', 'flow', fr, isDirect ? S : P[1], starts, true);
  const jr = isDirect ? B : R[1];
  /** Water passes a row's rooms only for an open one. A lone row's lead, and the run through the valve, follow the pump. */
  const rowKeys = (i: number, k: number, dir: 'flow' | 'return') =>
    (rows[i].length === 1 ? pl.groups[i].keys : rows[i][k].zones.map((z) => `zone_${z.index}_${dir}`));
  s.riser('return_riser', 'return', rr, jr, pl.groups.flatMap((g, i) => rows[i].map((r, k) => ({ y: r.yr, keys: k || !g.valve ? rowKeys(i, k, 'return') : g.keys }))), false);
  if (isDirect) homeward([[rr, B]]);
  else s.pipe('distribution_return', mains, 'return', [[rr, jr], R]);

  pl.groups.forEach((g, i) => {
    const [top] = rows[i];
    let from: Pt = [fr, top.yf];
    let bypassX = rr;
    if (g.valve) {
      const v = s.device('mixing_valve', 'mixing_valve', x + 72, top.yf - 24);
      s.pipe('to_valve', g.keys, 'flow', [from, portOf(v, 'hot')]);
      const cold = portOf(v, 'cold');
      bypassX = cold[0];
      s.pipe('bypass', g.keys, 'return', [[cold[0], top.yr], cold]);
      from = portOf(v, 'out');
    }
    if (g.pump) {
      const p = s.device(`${g.id}_pump`, 'pump', x + 128, top.yf - 15, { turn: 'cw', ...(g.role ? { role: g.role } : {}) });
      s.pipe(`${g.id}_to_pump`, g.keys, 'flow', [from, portOf(p, 'in')]);
      from = portOf(p, 'out');
    }
    const room = g.value === undefined ? textWidth(g.label, SMALL) : roomFor(`${g.label} ·`, SMALL);
    s.text(`${g.id}_label`, zx, top.yf - 14, g.value === undefined ? g.label : `${g.label} ·`, { tone: 'muted', anchor: 'start', value: g.value, max: room });
    right = Math.max(right, zx + room);
    rows[i].forEach((row, k) => {
      const wrapped = rows[i].length > 1;
      if (!k && wrapped) {
        s.pipe(`${g.id}_supply`, g.keys, 'flow', [from, [gx, row.yf]]);
        from = [gx, row.yf];
      }
      if (k) {
        const above = rows[i][k - 1].yf;
        s.pipe(`${g.id}_down_${k}`, rows[i].slice(k).flatMap((r) => r.zones.map((z) => `zone_${z.index}_flow`)), 'flow', [[gx, above], [gx, row.yf]]);
        from = [gx, row.yf];
      }
      const inX = (n: number) => zx + cw * n + 14, outX = (n: number) => zx + cw * (n + 1) - 17;
      const home: Pt = [k ? rr : bypassX, row.yr];
      if (home[0] !== rr) s.pipe(`${g.id}_return`, g.keys, 'return', [home, [rr, row.yr]]);
      s.rail(`${g.id}_supply_${k}`, 'flow', [from], rowKeys(i, k, 'flow'), row.zones.map((z, n) => ({ at: [inX(n), row.yf], key: `zone_${z.index}_flow` })), true);
      s.rail(`${g.id}_return_${k}`, 'return', [home], rowKeys(i, k, 'return'), row.zones.map((z, n) => ({ at: [outX(n), row.yr], key: `zone_${z.index}_return` })), false);
      row.zones.forEach((z, n) => {
        const cx = zx + cw * n + 69;
        const f = { id: `zone_${z.index}`, x: zx + cw * n + 5, y: row.yf + 20, w: cw - 10, h: ROW_H - 40, role: `zone_${z.index}` };
        s.frames.push(f);
        const d = s.device(`zone_${z.index}`, z.type, cx - 44, f.y + 16, { role: `zone_${z.index}`, zone: z.index });
        const into = portOf(d, 'in'), out = portOf(d, 'out');
        s.pipe(`zone_${z.index}_flow`, [`zone_${z.index}_flow`], 'flow', [[inX(n), row.yf], [inX(n), into[1]], into]);
        s.pipe(`zone_${z.index}_return`, [`zone_${z.index}_return`], 'return', [out, [outX(n), out[1]], [outX(n), row.yr]]);
        const lines = wrapText(z.name, SMALL, NAME_W), two = lines.length > 1;
        lines.forEach((line, j) => s.text(`zone_${z.index}_name${j ? '_2' : ''}`, cx, f.y + (two ? 95 + 17 * j : 102), line, { max: NAME_W, zone: z.index, whole: z.name }));
        s.text(`zone_${z.index}_value`, cx, f.y + (two ? 131 : 125), z.value, { max: NAME_W, tone: 'muted', zone: z.index });
      });
    });
  });
  return s.finish(right + 18, height, outdoorWidth);
}
