/** The equipment drawings of the 2D schematic, each in its natural size (see DEVICE in geometry.ts). */
import { nothing, svg, type SVGTemplateResult } from 'lit';
import type { BoilerFuel, Separator } from '../config';
import { NO_DATA, tempRgb } from '../scene/temp-color';
import type { DeviceKind } from './geometry';

export interface SymbolState {
  /** Running: fans, pump, coil, warm emitter. */
  on: boolean;
  /** Water passing through an emitter. */
  flowing?: boolean;
  /** A fan coil's own fan. */
  fanOn?: boolean;
  /** 0 (off or unknown) to 1. */
  flame: number;
  fuel: BoilerFuel | null;
  /** Shown on the hydro unit's display. */
  display?: string;
  diverter?: 'dhw' | 'heating' | null;
  pelletLevel?: number | null;
  separator?: Separator | null;
  /** A tank's measured temperatures, top and bottom (°C). */
  water?: [number | null, number | null];
}

type Part = SVGTemplateResult | typeof nothing;
interface Look { stroke?: string; w?: number; opacity?: number; cls?: string }

const rect = (x: number, y: number, w: number, h: number, r: number, fill: string, k: Look = {}) =>
  svg`<rect x=${x} y=${y} width=${w} height=${h} rx=${r} fill=${fill} stroke=${k.stroke ?? 'none'} stroke-width=${k.w ?? 1} opacity=${k.opacity ?? 1} class=${k.cls ?? nothing}/>`;
const line = (d: string, stroke: string, w: number, cls?: string) =>
  svg`<path d=${d} fill="none" stroke=${stroke} stroke-width=${w} stroke-linejoin="round" stroke-linecap="round" class=${cls ?? nothing}/>`;
const shape = (d: string, fill: string, stroke: string) => svg`<path d=${d} fill=${fill} stroke=${stroke} stroke-linejoin="round"/>`;
const disc = (x: number, y: number, r: number, fill: string, stroke = 'none', w = 1) =>
  svg`<circle cx=${x} cy=${y} r=${r} fill=${fill} stroke=${stroke} stroke-width=${w}/>`;
const shadow = (x: number, y: number, rx: number) => svg`<ellipse cx=${x} cy=${y} rx=${rx} ry="6.5" fill="#000" opacity=".35"/>`;
const steps = (n: number) => Array.from({ length: n }, (_, i) => i);
const spin = (on: boolean) => (on ? 'spin' : nothing);

const CASE = 'url(#cas)', BRASS = 'url(#brass)', SHINE = 'url(#shine)', RIM = '#7b879b';

const blades = (x: number, y: number, r: number, fill: string) => steps(5).map((i) =>
  svg`<path d=${`M${x} ${y}q${r * 0.75} ${-r * 0.35} ${r * 0.25} ${-r * 0.95}q${-r * 0.5} ${r * 0.2} ${-r * 0.25} ${r * 0.95}`} fill=${fill} transform=${`rotate(${i * 72} ${x} ${y})`}/>`);
/** The transparent disc keeps the turning group centred on its axis. */
const fan = (x: number, y: number, r: number, on: boolean) => svg`
  ${disc(x, y, r + 3, '#8a95a8')}${disc(x, y, r, 'url(#fanbg)')}
  <g class=${spin(on)}>${disc(x, y, r, 'transparent')}${blades(x, y, r * 0.92, '#c5cedb')}</g>
  ${[0.35, 0.65].map((k) => disc(x, y, r * k, 'none', 'rgba(10,14,22,.55)', 1.5))}${disc(x, y, r * 0.16, CASE)}`;

const outdoor = (w: number, o: SymbolState, ports: [number, number], pipe: string) => svg`
  ${shadow(68, 197, 74)}${rect(14, 188, 18, 10, 2, '#4a5466')}${rect(104, 188, 18, 10, 2, '#4a5466')}
  ${rect(0, 2, 136, 188, 10, CASE, { stroke: RIM })}${line('M4 96H98', '#a9b3c3', 1.5)}
  ${fan(50, 50, 38, o.on)}${fan(50, 142, 38, o.on)}${line('M101 6V186', '#9ba6b8', 1.5)}
  ${steps(6).map((i) => rect(108, 20 + i * 7, 21, 3.5, 1.7, '#6d788b'))}${disc(118, 82, 4, o.on ? '#37e08d' : RIM)}
  ${ports.map((y) => rect(134, y - 4, w - 134, 8, 3, pipe))}`;

const hex = (rgb: number[]) => `#${rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
/** The 3D tanks' rule: grey without a reading, and one colour when only the top is measured. */
const waterColors = ([top, bottom]: [number | null, number | null]) => {
  const upper = hex(top === null ? NO_DATA : tempRgb(top));
  return [upper, bottom === null ? upper : hex(tempRgb(bottom))];
};
/** Water nobody measures: the pipes' colours while it moves. */
const passing = (on: boolean, x: number, y: number, w: number, h: number, r: number, cls: string) =>
  rect(x, y, w, h, r, on ? 'url(#wat)' : hex(NO_DATA), { cls: on ? cls : undefined });

const vessel = (id: string, water: SymbolState['water'], w: number, h: number, wx: number, wy: number, ww: number, wh: number) => svg`
  <linearGradient id=${`water-${id}`} x1="0" y1="0" x2="0" y2="1">${waterColors(water ?? [null, null]).map((c, i) => svg`<stop offset=${i} stop-color=${c}/>`)}</linearGradient>
  ${shadow(w / 2 - 3, h - 3, w * 0.46)}${rect(8, h - 18, w - 22, 14, 5, '#343d4e')}
  ${shape(`M6 30Q6 4 ${w / 2 - 3} 4Q${w - 12} 4 ${w - 12} 30V${h - 14}H6z`, 'url(#cyl)', '#6b768a')}
  ${line(`M6 32H${w - 12}M6 ${h - 28}H${w - 12}`, '#8b96a8', 2)}${rect(wx - 4, wy - 4, ww + 8, wh + 8, 18, '#39445a')}
  ${rect(wx, wy, ww, wh, 15, `url(#water-${id})`)}${rect(wx, wy, ww, wh, 15, SHINE)}`;

const flame = (x: number, y: number, size: number, blue = false) => svg`<g transform=${`translate(${x} ${y}) scale(${size})`}><g class="flame">
  <path d="M0 0c-15 0-15-16-5-28c1 7 5 7 5-6c10 10 15 34 0 34z" fill=${blue ? '#3f8dff' : '#ff8a2a'}/>
  <path d="M0 0c-7 0-7-9 0-17c6 8 7 17 0 17z" fill=${blue ? '#bfe2ff' : '#ffe9a0'}/></g></g>`;
const halo = (x: number, y: number, r: number) => svg`<circle cx=${x} cy=${y} r=${r} fill="url(#halo)"/>`;
const flameSize = (o: SymbolState) => 0.75 + 0.4 * o.flame;

const stubs = (xs: number[]) => xs.map((x) => rect(x - 3.5, 155, 7, 16, 2, BRASS));
const led = (x: number, y: number, on: boolean) => disc(x, y, 3.5, on ? '#37e08d' : RIM);
const waves = (xs: number[], y: number) =>
  svg`<g class="glow">${line(xs.map((x) => `M${x} ${y}q5-6 0-12`).join(''), 'var(--hot)', 2.5)}</g>`;

/** Red boiler, 92 wide; its flue and outlets match the boiler ports. */
const floorBoiler = (o: SymbolState) => svg`
  ${rect(6, 0, 17, 72, 4, 'url(#cyl)', { stroke: '#5e6a7e' })}${rect(66, 62, 8, 10, 2, BRASS)}${rect(80, 166, 12, 8, 2, BRASS)}
  ${rect(0, 68, 84, 136, 8, 'url(#red)', { stroke: '#5c1a15' })}${rect(12, 80, 40, 14, 3, '#0d1a17')}${led(20, 87, o.flame > 0)}
  ${line('M30 87H46', '#3d5a50', 3)}${rect(14, 112, 56, 64, 28, '#17100c', { stroke: '#d8dee8', w: 3 })}
  ${o.flame > 0 ? svg`${halo(42, 152, 32)}${flame(42, 168, flameSize(o))}` : nothing}`;

const PELLET_TOP = 78, PELLET_H = 100;
const hopper = (level: number | null | undefined) => {
  const h = (PELLET_H * Math.min(100, Math.max(0, level ?? 0))) / 100;
  return svg`${rect(0, 58, 60, 146, 7, CASE, { stroke: RIM })}${rect(20, PELLET_TOP - 2, 20, PELLET_H + 4, 8, '#2b2118')}
    ${h > 0 ? rect(22, PELLET_TOP + PELLET_H - h, 16, h, Math.min(6, h / 2), '#c08a4a', { cls: 'pellets' }) : nothing}
    ${line('M60 178L84 158', '#5e6a7e', 8)}`;
};

/** From the supply (upper left) to the return (lower right), as DEVICE's ports say. */
const pipeCoil = 'M0 12H74a4.75 4.75 0 0 1 0 9.5H14a4.75 4.75 0 0 0 0 9.5H74a4.75 4.75 0 0 1 0 9.5H14a4.75 4.75 0 0 0 0 9.5H88';
/** Water inside an emitter: supply colour at the top, return colour at the bottom. */
const water = (o: SymbolState) => (o.flowing ? 'url(#wat)' : '#7e8aa0');

export const SYMBOLS: Record<DeviceKind, (o: SymbolState) => SVGTemplateResult> = {
  outdoor_split: (o) => outdoor(157, o, [158, 169], BRASS),
  outdoor_monobloc: (o) => outdoor(174, o, [152, 169], '#2c3442'),
  hydro: (o) => svg`${stubs([14, 25, 57, 75])}${rect(0, 0, 92, 160, 9, CASE, { stroke: RIM })}${rect(10, 18, 72, 40, 6, '#0d1a17', { stroke: '#5e6a7e' })}
    ${o.display ? svg`<text x="46" y="45" text-anchor="middle" class="lcd">${o.display}</text>` : nothing}
    ${line('M12 78H80', '#a9b3c3', 1.5)}${steps(4).map((i) => rect(26, 100 + i * 9, 40, 3.5, 1.7, '#8b96a8'))}${led(46, 145, o.on)}`,
  controller: (o) => svg`${rect(0, 0, 44, 60, 6, '#8d97a8', { stroke: '#5e6a7e' })}${rect(7, 8, 30, 20, 3, '#0d1a17')}
    ${line('M12 15H30M12 21H24', o.on ? '#8ff0b8' : '#3d5a50', 2.5)}${[13, 22, 31].map((x) => disc(x, 42, 3, '#4a5466'))}`,
  boiler_wall: (o) => {
    const electric = o.fuel === 'electric';
    return svg`${stubs([57, 75])}${rect(0, 0, 92, 160, 9, CASE, { stroke: RIM })}${rect(14, 16, 64, 20, 5, '#0d1a17', { stroke: '#5e6a7e' })}
      ${led(24, 26, o.flame > 0)}${line('M36 26H66', o.flame > 0 ? '#8ff0b8' : '#3d5a50', 3)}
      ${rect(24, 58, 44, 74, 21, '#17202e', { stroke: '#a9b3c3', w: 2.5 })}
      ${o.flame > 0 ? svg`${halo(46, 104, 26)}${electric
        ? svg`<path class="flame" d="M51 72L34 100H45L41 122L59 92H48z" fill="#ffd84a"/>` : flame(46, 122, flameSize(o), o.fuel === 'gas')}`
        : electric ? shape('M51 72L34 100H45L41 122L59 92H48z', '#3a475c', '#4a5870') : nothing}`;
  },
  boiler_floor: (o) => svg`${shadow(42, 205, 46)}${floorBoiler(o)}`,
  boiler_pellet: (o) => svg`${shadow(84, 205, 82)}${hopper(o.pelletLevel)}<g transform="translate(76 0)">${floorBoiler(o)}</g>`,
  cylinder: (o) => {
    const coil = steps(6).map((i) => `M36 ${108 + i * 14}q22 12 45 0`).join('');
    return svg`${rect(100, 102, 26, 9, 3, BRASS)}${rect(100, 179, 26, 9, 3, BRASS)}${vessel('dhw', o.water, 126, 230, 28, 38, 62, 170)}
      ${line(coil, '#7a4a1e', 7)}${line(coil, o.on ? '#ffc48a' : '#b98a5c', 4.5, o.on ? 'glow' : undefined)}`;
  },
  buffer: (o) => {
    const left = o.separator === 'buffer_2' ? [] : o.separator === 'buffer_3' ? [200] : [125, 200];
    const right = o.separator === 'buffer_2' ? [] : o.separator === 'buffer_3' ? [181] : [69, 181];
    const top = o.separator === 'buffer_2' || o.separator === 'buffer_3';
    return svg`${left.map((y) => rect(0, y, 20, 9, 3, BRASS))}${right.map((y) => rect(160, y, 19, 9, 3, BRASS))}
      ${top ? rect(81.5, 0, 9, 10, 3, BRASS) : nothing}${o.separator === 'buffer_2' ? rect(81.5, 240, 9, 10, 3, BRASS) : nothing}${vessel('buffer', o.water, 179, 250, 40, 44, 92, 184)}`;
  },
  header: (o) => svg`${shadow(28, 176, 24)}${[41, 131].map((y) => svg`${rect(0, y, 16, 8, 2, BRASS)}${rect(40, y, 16, 8, 2, BRASS)}`)}
    ${rect(20, 164, 16, 12, 2, '#343d4e')}${rect(10, 6, 36, 162, 16, 'url(#cyl)', { stroke: '#6b768a' })}
    ${rect(17, 22, 22, 130, 10, '#39445a')}${passing(o.on, 19, 24, 18, 126, 8, 'water-on')}${rect(19, 24, 18, 126, 8, SHINE)}${rect(24, 0, 8, 8, 2, BRASS)}`,
  volumiser: (o) => svg`${rect(0, 23, 16, 10, 3, BRASS)}${rect(104, 23, 16, 10, 3, BRASS)}${rect(10, 2, 100, 52, 22, 'url(#cas)', { stroke: '#6b768a' })}
    ${line('M30 3V53M90 3V53', '#8b96a8', 2)}${rect(38, 14, 44, 28, 10, '#39445a')}${passing(o.on, 40, 16, 40, 24, 9, 'water-on back')}`,
  diverter: (o) => svg`${rect(0, 42.5, 46, 9, 3, BRASS)}${rect(18.5, 46, 9, 26, 3, BRASS)}${rect(7, 2, 32, 32, 6, CASE, { stroke: RIM })}${disc(23, 18, 10, '#1b2434')}
    ${rect(19, 33, 8, 10, 1, '#5e6a7e')}${disc(23, 47, 9, BRASS, '#6b4f1c')}
    ${o.diverter ? svg`<path class="pointer" d=${o.diverter === 'dhw' ? 'M23 11V24M18.5 20L23 25L27.5 20' : 'M16 18H29M25 13.5L30 18L25 22.5'} fill="none" stroke="#ff9a55" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
      : disc(23, 18, 2.5, RIM)}`,
  mixing_valve: () => svg`${rect(0, 19.5, 48, 9, 3, BRASS)}${rect(19.5, 24, 9, 24, 3, BRASS)}${disc(24, 24, 14, CASE, RIM)}${disc(24, 24, 8, '#2a3344')}
    ${line('M24 24L29 19', '#ff9a55', 3)}`,
  pump: (o) => svg`${rect(10, 0, 10, 59, 3, BRASS)}${disc(15, 29.5, 15, 'url(#green)', '#0b3d28')}${disc(15, 29.5, 9.5, '#101826')}
    <g class=${spin(o.on)}>${disc(15, 29.5, 9, 'transparent')}${blades(15, 29.5, 8.5, o.on ? '#8dffcb' : '#8793a7')}</g>`,
  underfloor: (o) => svg`${rect(0, 2, 88, 58, 6, '#b08a63')}${steps(4).map((i) => line(`M0 ${15 + i * 14}H88M${20 + (i % 2) * 28} ${2 + i * 14}v13`, '#94714d', 1.2))}
    ${rect(4, 6, 80, 48, 5, 'rgba(20,26,38,.72)')}${line(pipeCoil, water(o), 5)}${o.on ? line(pipeCoil, '#ffffffb0', 1.8, 'glow') : nothing}`,
  radiator: (o) => svg`${o.on ? waves([22, 44, 66], 4) : nothing}${rect(0, 9, 86, 6, 2, '#8b96a8')}${rect(2, 47, 86, 6, 2, '#8b96a8')}
    ${steps(7).map((i) => svg`${rect(5 + i * 11.3, 6, 9.6, 54, 4.5, o.flowing ? 'url(#wat)' : '#d5dbe5')}${rect(5 + i * 11.3, 6, 9.6, 54, 4.5, SHINE, { opacity: 0.6 })}`)}`,
  fan_coil: (o) => svg`${o.on ? waves([24, 44, 64], 4) : nothing}${rect(0, 6, 88, 52, 7, CASE, { stroke: RIM })}${line('M0 12H74q6 0 6 6V44q0 6 6 6H88', '#39445a', 7.5)}${line('M0 12H74q6 0 6 6V44q0 6 6 6H88', water(o), 4.5)}
    ${fan(32, 37, 16, o.fanOn === true)}${steps(3).map((i) => rect(56, 28 + i * 8, 15, 3.5, 1.7, '#8b96a8'))}`,
};

const stops = (list: [number, string, number?][]) => list.map(([at, color, opacity]) =>
  svg`<stop offset=${at} stop-color=${color} stop-opacity=${opacity ?? 1}/>`);
export const DEFS = svg`<defs>
  <linearGradient id="wat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--hot)"/><stop offset="1" style="stop-color:var(--cold)"/></linearGradient>
  <linearGradient id="cas" x1="0" y1="0" x2="1" y2="1">${stops([[0, '#ffffff'], [1, '#b3bccb']])}</linearGradient>
  <linearGradient id="cyl" x1="0" y1="0" x2="1" y2="0">${stops([[0, '#8f9aac'], [0.25, '#ffffff'], [0.6, '#d5dbe5'], [1, '#7d889b']])}</linearGradient>
  <linearGradient id="shine" x1="0" y1="0" x2="1" y2="0">${stops([[0, '#000', 0.35], [0.25, '#fff', 0.45], [0.45, '#fff', 0], [1, '#000', 0.4]])}</linearGradient>
  <linearGradient id="red" x1="0" y1="0" x2="1" y2="1">${stops([[0, '#e2574a'], [1, '#8c2a22']])}</linearGradient>
  <linearGradient id="brass" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#f3d98c'], [1, '#94702a']])}</linearGradient>
  <linearGradient id="green" x1="0" y1="0" x2="1" y2="1">${stops([[0, '#4fd39a'], [1, '#14704a']])}</linearGradient>
  <radialGradient id="fanbg">${stops([[0, '#4a566c'], [1, '#141a26']])}</radialGradient>
  <radialGradient id="halo">${stops([[0, '#ffb347', 0.9], [1, '#ff6a00', 0]])}</radialGradient>
</defs>`;
