/** The animated 2D drawing of the plant. Picks the arrangement that stays readable at the card's width. */
import { LitElement, css, html, nothing, svg, type PropertyValues, type SVGTemplateResult } from 'lit';
import type { HeatPumpCardConfig } from '../config';
import { t, type Lang } from '../i18n';
import { SCHEMATIC_TAG } from '../identity';
import type { PlantState } from '../state/derive';
import { UPRIGHT_MAX, chooseArrangement, type Arrangement } from './choose';
import { DEVICE, textBox, type Box, type Layout, type PlacedDevice, type PlacedPipe, type PlacedText, type Pt } from './geometry';
import { layoutColumns, layoutUpright } from './layout-upright';
import { layoutWide } from './layout-wide';
import { buildModel, type SchematicModel } from './model';
import { plumbing } from './plumbing';
import { DEFS, SYMBOLS, type SymbolState } from './symbols';

const BRIDGE = 9;
/** Smallest side of a tappable area (drawing units). */
const TAP = 44;

/** The pipe's path; horizontal runs step over the pipes they cross. */
function pathOf(p: PlacedPipe): string {
  let d = `M${p.pts[0].join(' ')}`;
  p.pts.slice(1).forEach((b, i) => {
    const a = p.pts[i];
    if (a[1] === b[1]) {
      const dir = b[0] > a[0] ? 1 : -1;
      const over = p.hops.filter((h) => h[1] === a[1] && (h[0] - a[0]) * dir > 0 && (b[0] - h[0]) * dir > 0).sort((u, v) => (u[0] - v[0]) * dir);
      for (const [x, y] of over) d += `L${x - dir * BRIDGE} ${y}${bridge([x, y], dir)}`;
    }
    d += `L${b.join(' ')}`;
  });
  return d;
}
const bridge = ([x, y]: Pt, dir: number) => `A${BRIDGE} ${BRIDGE} 0 0 ${dir > 0 ? 1 : 0} ${x + dir * BRIDGE} ${y}`;

export class HeatPumpSchematic extends LitElement {
  static override properties = {
    config: { attribute: false }, state: { attribute: false }, lang: {}, label: {}, engineer: { type: Boolean }, light: { type: Boolean, reflect: true },
    width: { type: Number }, _measured: { state: true },
  };
  declare config?: HeatPumpCardConfig;
  declare state?: PlantState;
  declare lang: Lang;
  /** What the drawing shows, for screen readers. */
  declare label: string;
  declare engineer: boolean;
  declare light: boolean;
  /** Fixed width instead of the measured one. */
  declare width?: number;
  declare _measured: number;
  private _model?: SchematicModel;
  private _wide?: Layout;
  private _observer?: ResizeObserver;

  constructor() {
    super();
    this.lang = 'en';
    this.label = '';
    this.engineer = false;
    this.light = false;
    this._measured = 0;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof ResizeObserver === 'undefined') return;
    this._observer = new ResizeObserver(([entry]) => { this._measured = Math.round(entry.contentRect.width); });
    this._observer.observe(this);
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._observer?.disconnect();
    this._observer = undefined;
  }

  override willUpdate(changed: PropertyValues): void {
    if (!this.config || !(changed.has('config') || changed.has('state') || changed.has('lang'))) return;
    this._model = buildModel(this.config, this.state, this.lang);
    this._wide = layoutWide(this._model, this.lang);
  }

  override render() {
    const m = this._model, wide = this._wide;
    if (!m || !wide) return nothing;
    const width = this.width ?? this._measured;
    const arrangement = chooseArrangement(width, wide);
    const l = arrangement === 'wide' ? wide : arrangement === 'columns' ? layoutColumns(m, this.lang) : layoutUpright(m, this.lang, width || undefined);
    // a room's pipes run inside its frame, so those frames are drawn first
    const rooms = new Set(m.zones.map((z) => `zone_${z.index}`));
    const boxes = (frames: typeof l.frames) => frames.map((f) => svg`<rect class="box" x=${f.x} y=${f.y} width=${f.w} height=${f.h} rx="10"/>`);
    // on a very wide card the drawing stops growing before it looks blown up
    const max = arrangement === 'upright' ? UPRIGHT_MAX : Math.round(l.width * 1.35);
    return html`<svg class="drawing ${arrangement} ${m.cooling ? 'cooling' : ''}" data-arrangement=${arrangement} viewBox="0 0 ${l.width} ${l.height}"
      style="max-width:${max}px" role="group" aria-label=${this.label || nothing}>${DEFS}
      ${l.outdoorWidth ? svg`<rect class="outside" x="0" y="0" width=${l.outdoorWidth} height=${l.height} rx="14"/>` : nothing}
      ${boxes(l.frames.filter((f) => rooms.has(f.id)))}${this._pipes(l, m)}
      ${boxes(l.frames.filter((f) => !rooms.has(f.id)))}
      ${l.devices.map((d) => this._device(d, m, arrangement))}
      ${l.texts.map((x) => this._text(x, m))}
      ${this._targets(l, m)}</svg>`;
  }

  private _pipes(l: Layout, m: SchematicModel) {
    const all = l.pipes.map((p) => ({ p, d: pathOf(p), on: p.keys.some((k) => m.on[k]) }));
    // grey before coloured, so that a running pipe is never cut at a junction
    const body = (list: typeof all) => [...list].sort((a, b) => +a.on - +b.on).map(({ p, d, on }) =>
      svg`<path class="pipe ${p.kind} ${on ? 'on' : ''}" data-pipe=${p.id} d=${d}/><path class="light" d=${d}/>`);
    // all water moving one way is one line: every animated element costs a slow tablet time on each frame
    const dashes = (list: typeof all) => [false, true].map((back) => {
      const moving = list.filter(({ p, on }) => on && back === !!(p.reverseUnless && !p.reverseUnless.some((k) => m.on[k])));
      return moving.length ? svg`<path class="dash ${back ? 'back' : ''}" data-pipe=${moving.map((x) => x.p.id).join(' ')} d=${moving.map((x) => x.d).join('')}/>` : nothing;
    });
    const flat = all.filter((x) => !x.p.hops.length), over = all.filter((x) => x.p.hops.length);
    return svg`${all.map(({ d }) => svg`<path class="edge" d=${d}/>`)}${body(flat)}${dashes(flat)}
      ${over.flatMap(({ p }) => p.hops.map((h) => svg`<path class="edge butt" d=${`M${h[0] - BRIDGE} ${h[1]}${bridge(h, 1)}`}/>`))}${body(over)}${dashes(over)}`;
  }

  private _device(d: PlacedDevice, m: SchematicModel, arrangement: Arrangement) {
    const { w, h } = DEVICE[d.kind];
    const zone = m.zones.find((z) => z.index === d.zone);
    const on = zone ? zone.active
      : d.kind === 'cylinder' ? !!m.on.to_dhw
      : d.id === 'mixed_pump' ? m.mixedPump
      : d.id === 'direct_pump' ? m.directPump
      : d.kind === 'header' ? m.on[plumbing(m, this.lang).source] || m.mixedPump || m.directPump
      : d.kind === 'volumiser' ? !!m.on.volumiser_out
      : m.compressor;
    const look: SymbolState = {
      on, flowing: zone?.flowing, fanOn: zone?.fanOn, flame: m.flame, fuel: m.fuel, diverter: m.diverter, pelletLevel: m.pelletLevel, separator: m.parts.separator,
      water: d.kind === 'cylinder' ? m.water.dhw : d.kind === 'buffer' ? m.water.buffer : undefined,
      display: arrangement === 'wide' ? m.temps.flow.replace(/\s*°.*$/, '°') : undefined,
    };
    const turn = d.turn === 'cw' ? `translate(${h} 0) rotate(90)` : d.turn === 'swap' ? 'matrix(0 1 1 0 0 0)' : '';
    return svg`<g data-device=${d.id} transform=${`translate(${d.box.x} ${d.box.y}) scale(${d.box.w / (d.turn ? h : w)}) ${turn}`}>${SYMBOLS[d.kind](look)}</g>`;
  }

  private _text(x: PlacedText, m: SchematicModel) {
    if (x.engineer && !this.engineer) return nothing;
    const active = x.zone !== undefined && x.id.endsWith('_value') && m.zones.some((z) => z.index === x.zone && z.active);
    // follows the water in the pipes: blue while cooling. The cylinder and the boiler stay warm.
    const water = !/^(dhw|boiler)_/.test(x.id);
    const b = textBox(x);
    return svg`${x.pill ? svg`<rect class="pill" x=${x.x - Math.max(34, b.w / 2 + 5)} y=${b.y - 6} width=${Math.max(68, b.w + 10)} height="27" rx="8"/>` : nothing}
      <text class="${active ? 'hot' : x.tone} ${x.pill ? 'inpill' : ''} ${water ? 'water' : ''}" x=${x.x} y=${x.y} font-size=${x.size} text-anchor=${x.anchor}>${x.text}${x.full
        ? svg`<title>${x.full}</title>` : nothing}</text>`;
  }

  /** One see-through button over each component that opens an entity: its whole frame, or the device itself. */
  private _targets(l: Layout, m: SchematicModel): SVGTemplateResult[] {
    const boxes = new Map<string, Box>();
    for (const d of l.devices) if (d.role) boxes.set(d.role, grown(d.box));
    for (const f of l.frames) if (f.role) boxes.set(f.role, f);
    return [...boxes].filter(([role]) => m.roles[role]).map(([role, b]) => {
      const name = this._name(role, m);
      const pick = () => this.dispatchEvent(new CustomEvent('schematic-pick', { detail: { role }, bubbles: true, composed: true }));
      const key = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } };
      return svg`<g data-role=${role} role="button" tabindex="0" aria-label=${name.join(', ')} @click=${pick} @keydown=${key}>
        <title>${name[0]}</title><rect class="hit" x=${b.x} y=${b.y} width=${b.w} height=${b.h} rx="10"/></g>`;
    });
  }

  private _name(role: string, m: SchematicModel): string[] {
    const tr = (k: Parameters<typeof t>[1]) => t(this.lang, k);
    const zone = m.zones.find((z) => `zone_${z.index}` === role);
    if (zone) return [zone.name, zone.value];
    const names: Record<string, string[]> = {
      outdoor: [tr('chip.outside'), m.temps.outdoor], hydro: [tr('sch.heatPump'), `${tr('chip.flow')} ${m.temps.flow}`],
      dhw: [tr('chip.hotWater'), m.temps.dhwTop], buffer: [tr('sch.buffer'), m.temps.bufTop], circulator: [tr('eq.distPump')],
      boiler: [tr('sch.boiler'), ...m.boilerReadings.map((r) => `${r.label} ${r.value}`)],
    };
    return names[role] ?? [role];
  }

  static override styles = css`
    :host { display: block;
      --out: #10261e; --box: #1a2232; --line: #3d4960; --tx: #f2f5fb; --mut: #a9b5cb; --idle: #3f4a60; --edge: #05070c;
      --hot: #ff8240; --cold: #3f9bff; --hot-tx: #ff9a63; --cold-tx: #6fb4ff; --ref: #d58bb8; }
    :host([light]) { --out: #dcebe2; --box: #fff; --line: #c6cedb; --tx: #1b2230; --mut: #505c72; --idle: #b4bdcb; --edge: #8a94a6;
      --hot: #e8622a; --cold: #2b80d8; --hot-tx: #b8420f; --cold-tx: #1c65b3; --ref: #b0609a; }
    /* the 3D view's cooling colours */
    .cooling { --hot: #3a9dff; --cold: #9fe0ff; }
    .cooling .water { --hot-tx: #6fb4ff; --cold-tx: #9fe0ff; }
    :host([light]) .cooling .water { --hot-tx: #1c65b3; --cold-tx: #1f6f8f; }
    svg { display: block; width: 100%; height: auto; margin: 0 auto; }
    text { font-family: inherit; fill: var(--tx); }
    text.muted { fill: var(--mut); }
    text.hot { fill: var(--hot-tx); }
    text.cold { fill: var(--cold-tx); }
    text.inpill { font-weight: 600; }
    text.inpill.hot { fill: #ffb081; }
    text.inpill.cold { fill: #9bd0ff; }
    .cooling text.inpill.water { fill: #bfe2ff; }
    .lcd { fill: #8ff0b8; font-size: 20px; font-weight: 600; }
    .pill { fill: rgba(8, 12, 20, .78); }
    .outside { fill: var(--out); }
    .box { fill: var(--box); stroke: var(--line); stroke-width: 1.5; }
    .edge, .pipe, .light, .dash { fill: none; stroke-linejoin: round; stroke-linecap: round; }
    .edge { stroke: var(--edge); stroke-width: 11; }
    .edge.butt { stroke-linecap: butt; }
    .pipe { stroke: var(--idle); stroke-width: 8; }
    .pipe.flow.on { stroke: var(--hot); }
    .pipe.return.on { stroke: var(--cold); }
    .pipe.refrigerant.on { stroke: var(--ref); }
    .light { stroke: #fff; stroke-opacity: .3; stroke-width: 2; transform: translate(-1.2px, -1.4px); }
    .dash { stroke: #fff; stroke-opacity: .9; stroke-width: 3.2; stroke-dasharray: 7 27; }
    .upright .edge, .columns .edge { stroke-width: 9; }
    .upright .pipe, .columns .pipe { stroke-width: 6.5; }
    .upright .light, .columns .light { stroke-width: 1.5; }
    .upright .dash, .columns .dash { stroke-width: 2.6; }
    [role='button'] { cursor: pointer; outline: none; }
    .hit { fill: transparent; stroke: transparent; stroke-width: 2.5; }
    [role='button']:hover .hit { stroke: var(--mut); }
    [role='button']:focus-visible .hit { stroke: var(--tx); stroke-width: 3.5; }
    .water-on.back { fill: var(--cold); }
    @media (prefers-reduced-motion: no-preference) {
      .dash { animation: flow 1.1s linear infinite; }
      .dash.back { animation-direction: reverse; }
      .spin { animation: spin .9s linear infinite; transform-box: fill-box; transform-origin: center; }
      .flame { animation: flicker .6s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: 50% 100%; }
      .glow { animation: glow 2.2s ease-in-out infinite alternate; }
    }
    @keyframes flow { to { stroke-dashoffset: -34; } }
    @keyframes spin { to { transform: rotate(360deg); } }
    @keyframes flicker { to { transform: scale(.9, 1.12); } }
    @keyframes glow { from { opacity: .45; } to { opacity: 1; } }
  `;
}

function grown(b: Box): Box {
  const w = Math.max(TAP, b.w), h = Math.max(TAP, b.h);
  return { x: b.x - (w - b.w) / 2, y: b.y - (h - b.h) / 2, w, h };
}

if (!customElements.get(SCHEMATIC_TAG)) customElements.define(SCHEMATIC_TAG, HeatPumpSchematic);
