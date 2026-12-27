/** Shapes, connection points and measuring helpers shared by the schematic's arrangements. Pure data, no browser needed. */

export type Pt = [number, number];
export interface Box { x: number; y: number; w: number; h: number }
export type DeviceKind = 'outdoor_split' | 'outdoor_monobloc' | 'hydro' | 'controller' | 'boiler_wall' | 'boiler_floor' | 'boiler_pellet'
  | 'cylinder' | 'buffer' | 'header' | 'volumiser' | 'diverter' | 'mixing_valve' | 'pump' | 'underfloor' | 'radiator' | 'fan_coil';

/** Natural size and pipe connections of every device drawing. Emitters take water in at the upper left and give it back at the lower right. */
export const DEVICE: Record<DeviceKind, { w: number; h: number; ports: Record<string, Pt> }> = {
  outdoor_split: { w: 157, h: 200, ports: { liquid: [157, 158], gas: [157, 169] } },
  outdoor_monobloc: { w: 174, h: 200, ports: { flow: [174, 152], return: [174, 169] } },
  hydro: { w: 92, h: 171, ports: { liquid: [14, 171], gas: [25, 171], return: [57, 171], flow: [75, 171] } },
  controller: { w: 44, h: 60, ports: {} },
  boiler_wall: { w: 92, h: 171, ports: { return: [57, 171], flow: [75, 171] } },
  boiler_floor: { w: 92, h: 210, ports: { flow: [70, 68], return: [84, 170] } },
  boiler_pellet: { w: 168, h: 210, ports: { flow: [146, 68], return: [160, 170] } },
  cylinder: { w: 126, h: 230, ports: { in: [126, 106], out: [126, 183] } },
  buffer: { w: 179, h: 250, ports: { top: [86, 4], bottom: [86, 246], p_in: [0, 129], p_out: [0, 204], s_out: [179, 73], s_in: [179, 185] } },
  header: { w: 56, h: 180, ports: { p_in: [0, 45], p_out: [0, 135], s_out: [56, 45], s_in: [56, 135] } },
  volumiser: { w: 120, h: 56, ports: { in: [120, 28], out: [0, 28] } },
  diverter: { w: 46, h: 72, ports: { in: [0, 47], heat: [46, 47], dhw: [23, 72] } },
  mixing_valve: { w: 48, h: 48, ports: { hot: [0, 24], out: [48, 24], cold: [24, 48] } },
  pump: { w: 30, h: 59, ports: { in: [15, 59], out: [15, 0] } },
  underfloor: { w: 88, h: 62, ports: { in: [0, 12], out: [88, 50] } },
  radiator: { w: 88, h: 62, ports: { in: [0, 12], out: [88, 50] } },
  fan_coil: { w: 88, h: 62, ports: { in: [0, 12], out: [88, 50] } },
};

/** `cw`: a quarter turn clockwise (a pump on a horizontal pipe). `swap`: x and y exchanged (a valve on an upright pipe). */
export type Turn = 'cw' | 'swap';
export interface PlacedDevice { id: string; kind: DeviceKind; box: Box; turn?: Turn; role?: string; zone?: number }
export type PipeKind = 'flow' | 'return' | 'refrigerant';
/** `pts` run the way the water moves. On while any of `keys` is; backwards unless one of `reverseUnless` is on. */
export interface PlacedPipe { id: string; keys: string[]; kind: PipeKind; pts: Pt[]; hops: Pt[]; reverseUnless?: string[] }
export interface PlacedText {
  id: string; x: number; y: number; anchor: 'start' | 'middle' | 'end'; size: number; text: string;
  /** The whole text, when `text` had to be cut. */
  full?: string;
  tone: 'plain' | 'muted' | 'hot' | 'cold';
  /** On a dark plate, inside a tank. */
  pill?: true;
  /** Engineer view only. */
  engineer?: true;
  /** Warm-coloured only while this zone is delivering. */
  zone?: number;
}
export interface Frame extends Box { id: string; role?: string }
export interface Layout {
  width: number; height: number;
  /** Width of the garden band on the left; 0 without an outdoor unit. */
  outdoorWidth: number;
  frames: Frame[]; devices: PlacedDevice[]; pipes: PlacedPipe[]; texts: PlacedText[];
}

const NARROW = /[\s.,:;·'’|!iljtfrΙιί°()[\]-]/;
const WIDE = /[mwMWΩΦΨΜ%—]/;
/** Upper estimate of a text's width in a system font: layouts are computed without a browser. */
export function textWidth(text: string, size: number): number {
  let w = 0;
  for (const c of text) w += NARROW.test(c) ? 0.36 : WIDE.test(c) ? 0.92 : c === c.toLowerCase() ? 0.58 : 0.72;
  return w * size;
}

/** Room for a label whose reading changes: the drawing must not shift with every new value. */
export const roomFor = (label: string, size: number) => textWidth(`${label} -88.8 °C`, size);

export function fitText(text: string, size: number, max: number): string {
  if (textWidth(text, size) <= max) return text;
  const chars = [...text];
  while (chars.length && textWidth(chars.join('').trimEnd() + '…', size) > max) chars.pop();
  return chars.join('').trimEnd() + '…';
}

/** "Label value", where the label gives way before the value does. */
export function fitReading(label: string, value: string, size: number, max: number): string {
  const whole = `${label} ${value}`;
  const room = max - textWidth(` ${value}`, size);
  return textWidth(whole, size) <= max || room < size * 2 ? fitText(whole, size, max) : `${fitText(label, size, room)} ${value}`;
}

/** A name over at most two lines. */
export function wrapText(text: string, size: number, max: number): string[] {
  const words = text.split(' ');
  if (words.length < 2 || textWidth(text, size) <= max) return [text];
  let n = 1;
  while (n < words.length - 1 && textWidth(words.slice(0, n + 1).join(' '), size) <= max) n++;
  return [words.slice(0, n).join(' '), words.slice(n).join(' ')];
}

export function textBox(t: PlacedText): Box {
  const w = textWidth(t.text, t.size);
  return { x: t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - w : t.x - w / 2, y: t.y - t.size * 0.78, w, h: t.size };
}

/** A device connection in drawing coordinates. */
export function portOf(d: PlacedDevice, port: string): Pt {
  const { w, h, ports } = DEVICE[d.kind];
  const [x, y] = ports[port];
  const [px, py, pw, ph] = d.turn === 'cw' ? [h - y, x, h, w] : d.turn === 'swap' ? [y, x, h, w] : [x, y, w, h];
  return [d.box.x + (px / pw) * d.box.w, d.box.y + (py / ph) * d.box.h];
}

const vertical = (a: Pt, b: Pt) => a[0] === b[0];
/** Collects one drawing: devices, pipes and texts, then marks where pipes hop over each other. */
export class Sheet {
  frames: Frame[] = [];
  devices: PlacedDevice[] = [];
  pipes: PlacedPipe[] = [];
  texts: PlacedText[] = [];

  /** Places a device with its natural top-left corner at (x, y). */
  device(id: string, kind: DeviceKind, x: number, y: number, o: { scale?: number; turn?: Turn; role?: string; zone?: number } = {}): PlacedDevice {
    const { scale = 1, ...rest } = o;
    const { w, h } = DEVICE[kind];
    const box = { x, y, w: (o.turn ? h : w) * scale, h: (o.turn ? w : h) * scale };
    const d: PlacedDevice = { id, kind, box, ...rest };
    this.devices.push(d);
    return d;
  }

  /** Repeated points are dropped, so callers can pass a corner that happens to lie on a straight run. */
  pipe(id: string, keys: string[], kind: PipeKind, pts: Pt[], reverseUnless?: string[]): void {
    const clean = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
    if (clean.length > 1) this.pipes.push({ id, keys, kind, pts: clean, hops: [], ...(reverseUnless ? { reverseUnless } : {}) });
  }

  /** With `value`, the text is "text value" and only the label part is cut. */
  text(id: string, x: number, y: number, text: string, o: Partial<Omit<PlacedText, 'id' | 'x' | 'y' | 'text'>> & { max?: number; value?: string; whole?: string } = {}): void {
    const { max, value, whole: name, ...rest } = o;
    const size = o.size ?? 16;
    const whole = value === undefined ? text : `${text} ${value}`;
    const cut = max === undefined ? whole : value === undefined ? fitText(text, size, max) : fitReading(text, value, size, max);
    this.texts.push({ id, x, y, anchor: 'middle', tone: 'plain', ...rest, size, text: cut, ...(cut !== whole ? { full: name ?? whole } : {}) });
  }

  /**
   * A vertical run at `x` joining `taps` (y and the keys that carry water there) to (x, at): one pipe per stretch, each
   * on while anything beyond it runs. `out`: water leaves (x, at) for the taps; otherwise it gathers there.
   */
  riser(id: string, kind: PipeKind, x: number, at: number, taps: { y: number; keys: string[] }[], out: boolean): void {
    for (const side of [taps.filter((p) => p.y < at).sort((a, b) => a.y - b.y), taps.filter((p) => p.y > at).sort((a, b) => b.y - a.y)]) {
      const keys: string[] = [];
      side.forEach((tap, i) => {
        for (const k of tap.keys) if (!keys.includes(k)) keys.push(k);
        const next = side[i + 1]?.y ?? at;
        this.pipe(`${id}_${tap.y}`, [...keys], kind, out ? [[x, next], [x, tap.y]] : [[x, tap.y], [x, next]]);
      });
    }
  }

  /**
   * A circuit's pipe past its rooms, nearest first: one pipe per stretch. `lead` is the run up to the first room; each
   * later stretch carries water only while a room beyond it does.
   */
  rail(id: string, kind: PipeKind, lead: Pt[], leadKeys: string[], rooms: { at: Pt; key: string }[], out: boolean): void {
    rooms.forEach(({ at }, i) => {
      const run: Pt[] = i ? [rooms[i - 1].at, at] : [...lead, at];
      this.pipe(i ? `${id}_after_${i}` : id, i ? rooms.slice(i).map((r) => r.key) : leadKeys, kind, out ? run : run.reverse());
    });
  }

  finish(width: number, height: number, outdoorWidth = 0): Layout {
    // the horizontal pipe hops over the vertical one wherever two runs cross
    for (const p of this.pipes) for (const q of this.pipes) if (p !== q) {
      for (let i = 1; i < p.pts.length; i++) for (let j = 1; j < q.pts.length; j++) {
        const [a, b, c, d] = [p.pts[i - 1], p.pts[i], q.pts[j - 1], q.pts[j]];
        if (vertical(a, b) || !vertical(c, d)) continue;
        const x = c[0], y = a[1];
        if (x > Math.min(a[0], b[0]) && x < Math.max(a[0], b[0]) && y > Math.min(c[1], d[1]) && y < Math.max(c[1], d[1])) p.hops.push([x, y]);
      }
    }
    return { width: Math.ceil(width), height: Math.ceil(height), outdoorWidth, frames: this.frames, devices: this.devices, pipes: this.pipes, texts: this.texts };
  }
}

/** Largest number of zones side by side; more wrap to another row. */
export const PER_ROW = 4;
export function rowsOf<T>(list: T[]): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < list.length; i += PER_ROW) rows.push(list.slice(i, i + PER_ROW));
  return rows;
}
