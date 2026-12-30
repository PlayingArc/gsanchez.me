// Live ASCII fields drawn to a character grid on a canvas.
//
//   'bars'   – a lattice of thin rotating bars, smooth-unioned, after
//              play.core's "sdf/rectangles". Bars near the pointer turn to
//              face it; scrolling spins them and lets them melt together.
//   'shapes' – a few large rotating boxes that the pointer melts into.

import { GlGrid } from './ascii-gl';
import { ASKED, onceStill } from './calm';

type Shape = {
  x: number; // centre, in units of half the short side of the canvas
  y: number;
  w: number; // half extents
  h: number;
  spin: number; // radians per second
  turn: number; // radians per viewport of scroll
  phase: number;
};

type ShapesScene = { mode: 'shapes'; shapes: Shape[]; lift?: number };

type BarsScene = {
  mode: 'bars';
  spacing: number; // lattice pitch
  length: number; // bar half-length, as a fraction of the pitch
  thickness: number; // bar half-thickness
  spin: number;
  falloff: number; // how quickly density fades away from the bars
};

type Scene = (ShapesScene | BarsScene) & { fontSize?: number };

const SHAPES_RAMP = '@%#*+=-:.';
// Heavy glyphs hug the bars, then thin out into empty space.
const BARS_RAMP = '█▓▒#×+=:·        ';
const BARS_HEAVY = 3;
const BARS_LIT = BARS_RAMP.trimEnd().length; // the glyphs come first, then the blanks

const sdBox = (px: number, py: number, w: number, h: number) => {
  const qx = Math.abs(px) - w;
  const qy = Math.abs(py) - h;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0);
};

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

const fract = (v: number) => v - Math.floor(v);

const turnToward = (a: number, b: number, w: number) => {
  let d = (b - a) % Math.PI; // bars are symmetric, so half a turn is a full match
  if (d > Math.PI / 2) d -= Math.PI;
  if (d < -Math.PI / 2) d += Math.PI;
  return a + d * w;
};

export class AsciiField {
  private gl: GlGrid | null;
  private ctx: CanvasRenderingContext2D | null; // without WebGL
  private cw = 8;
  private ch = 16;
  private cols = 0;
  private rows = 0;
  private w = 0;
  private h = 0;
  private raf = 0;
  private timer = 0;
  private visible = false;
  private t0 = performance.now();
  // Touch only: the field speeds up and melts with scroll speed (#39).
  private touch = matchMedia('(hover: none)').matches;
  private clock = 0;
  private last = performance.now();
  private lastY = scrollY;
  private energy = 0;
  private pointer = { x: 0, y: 0, tx: 0, ty: 0, on: 0, target: 0 };
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private colors = { ink: '', faint: '', accent: '' };
  private glyphs: string[];
  private dpr = 1;
  // The cells this frame wants and the ones on the canvas (see `bars`), and the glyphs to copy.
  private cells = new Uint8Array(0);
  private shown = new Uint8Array(0);
  private atlas = document.createElement('canvas');
  private pen = this.atlas.getContext('2d')!;
  private font = '';
  private tileW = 0;
  private tileH = 0;

  constructor(private canvas: HTMLCanvasElement, private scene: Scene) {
    this.gl = GlGrid.on(canvas, () => this.resize(true));
    this.ctx = this.gl ? null : canvas.getContext('2d');
    this.glyphs = scene.mode === 'bars' ? [...BARS_RAMP.trimEnd()] : [...SHAPES_RAMP, '+', '·'];
    this.bind();
  }

  // The colours live in CSS custom properties. If this runs before the
  // stylesheet has applied (seen on phones), they read empty and the old
  // fallback was solid black; keep re-reading until they resolve, and fall back
  // to the same translucent ink the CSS uses.
  private resolved = false;
  private readColors() {
    const css = getComputedStyle(this.canvas);
    const get = (name: string) => css.getPropertyValue(name).trim();
    const ink = get('--ascii-ink');
    this.resolved = !!ink;
    return {
      ink: ink || 'rgb(11 12 11 / 0.36)',
      faint: get('--ascii-faint') || 'rgb(11 12 11 / 0.2)',
      accent: get('--ascii-accent') || '#f2f4f0',
    };
  }

  private bind() {
    new ResizeObserver(() => this.resize()).observe(this.canvas);

    // The fixed header is opaque, so a sliver of field left under it counts as gone. One pixel
    // more, as merely touching the edge still counts as intersecting.
    const header = document.querySelector<HTMLElement>('[data-header]')?.offsetHeight ?? 0;
    new IntersectionObserver(
      ([entry]) => {
        this.visible = entry.isIntersecting;
        if (this.visible) this.start();
      },
      { rootMargin: `-${header + 1}px 0px 0px` },
    ).observe(this.canvas);

    // Listen on the section so the pointer still registers over text.
    const host = this.canvas.parentElement ?? this.canvas;
    host.addEventListener('pointermove', (e) => {
      const r = this.canvas.getBoundingClientRect();
      const s = Math.min(r.width, r.height) / 2;
      this.pointer.tx = (e.clientX - r.left - r.width / 2) / s;
      this.pointer.ty = (e.clientY - r.top - r.height / 2) / s;
      if (!this.pointer.target) {
        this.pointer.x = this.pointer.tx;
        this.pointer.y = this.pointer.ty;
      }
      this.pointer.target = 1;
      if (this.reduced) this.draw();
    });
    host.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && (this.pointer.target = 0));
    // A tap pulls the bars toward the finger for a moment, then lets go.
    host.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      const r = this.canvas.getBoundingClientRect();
      const s = Math.min(r.width, r.height) / 2;
      this.pointer.tx = this.pointer.x = (e.clientX - r.left - r.width / 2) / s;
      this.pointer.ty = this.pointer.y = (e.clientY - r.top - r.height / 2) / s;
      this.pointer.target = 1;
      setTimeout(() => (this.pointer.target = 0), 900);
      if (this.reduced) this.draw();
    });
    addEventListener('scroll', () => this.reduced && this.draw(), { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this.start();
    });
  }

  /** `force` re-measures at the same size, for when the font changes under it. */
  resize(force = false) {
    if (this.gl && !this.gl.ready) return; // it calls back
    // Phones get a 1x backing store: the glyphs are soft background texture, and
    // two full-section 2x/3x canvases are a big share of iOS Safari's memory budget.
    const dpr = matchMedia('(pointer: coarse)').matches ? 1 : Math.min(devicePixelRatio || 1, 2);
    const { width, height } = this.canvas.getBoundingClientRect();
    // Setting width/height reallocates the bitmap, so skip no-op resizes.
    if (!force && Math.round(width * dpr) === this.canvas.width && Math.round(height * dpr) === this.canvas.height) return;
    this.w = width;
    this.h = height;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    const base = this.scene.fontSize ?? 14;
    const fs = width < 640 ? base - 2 : base;
    this.dpr = dpr;
    this.pen.font = this.font = `${fs}px "JetBrains Mono", ui-monospace, monospace`;
    this.cw = this.pen.measureText('M').width;
    this.ch = Math.round(fs * 1.25);
    this.cols = Math.ceil(width / this.cw);
    this.rows = Math.ceil(height / this.ch);
    this.cells = new Uint8Array(this.cols * this.rows);
    this.shown = new Uint8Array(this.cols * this.rows);
    this.buildAtlas();
    this.draw();
  }

  // The field drifts a cell at a time, so 30 fps is plenty; a mouse stirring it gets every frame. It
  // sleeps in between: asking for a frame and not drawing costs the browser nearly as much as drawing.
  private start() {
    if (this.reduced || this.raf || this.timer) return;
    const frame = () => (this.raf = requestAnimationFrame(loop));
    const loop = () => {
      this.raf = 0;
      if (!this.visible || document.hidden) return;
      this.draw();
      if (!this.touch && this.pointer.on > 0.01) frame();
      else
        this.timer = window.setTimeout(() => {
          this.timer = 0;
          frame();
        }, 25); // and on to the next frame, which makes 33 ms
    };
    frame();
  }

  draw() {
    if (!this.cols || (this.gl && !this.gl.ready)) return;
    const now = performance.now();
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    // Eased by elapsed time, so it moves alike at 30, 60 and 120 frames a second. `rate` is the
    // share covered in one 60 Hz frame.
    const ease = (rate: number) => 1 - (1 - rate) ** (dt * 60);
    if (this.touch && !this.reduced) {
      const v = Math.abs(scrollY - this.lastY) / Math.max(dt, 0.001); // px/s
      this.energy += (Math.min(v / 2500, 1) - this.energy) * ease(0.08);
    }
    this.lastY = scrollY;
    this.clock += dt * (1 + 2.5 * this.energy);
    const t = this.reduced ? 12 : this.touch ? this.clock : (now - this.t0) / 1000;
    const scroll = -this.canvas.getBoundingClientRect().top / innerHeight;

    const p = this.pointer;
    p.x += (p.tx - p.x) * ease(0.12);
    p.y += (p.ty - p.y) * ease(0.12);
    p.on += (p.target - p.on) * ease(0.06);

    if (this.scene.mode === 'bars') this.bars(this.scene, t, scroll);
    else this.shapes(this.scene, t, scroll);
    this.paint();
  }

  // Every glyph in every colour, drawn once. Setting text is by far the slowest part of a frame
  // (over 90% of it in Safari), so frames copy cells from here instead.
  private buildAtlas() {
    this.colors = this.readColors();
    const { faint, ink, accent } = this.colors;
    const { atlas, pen: ctx } = this;
    const tw = (this.tileW = Math.ceil(this.cw * this.dpr) + 1);
    const th = (this.tileH = Math.round(this.ch * this.dpr));
    atlas.width = tw * this.glyphs.length;
    atlas.height = th * 3;
    ctx.font = this.font; // resizing a canvas resets it
    ctx.textBaseline = 'top';
    [faint, ink, accent].forEach((color, layer) => {
      ctx.fillStyle = color;
      this.glyphs.forEach((g, k) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(k * tw, layer * th, tw, th);
        ctx.clip();
        // Blocks have to meet their neighbours edge to edge, and where a font puts them in the line
        // differs by browser: the solid one is just the cell, the shades are fitted to it.
        const shade = '▓▒░'.includes(g);
        if (g === '█') ctx.fillRect(k * tw, layer * th, tw, th);
        else {
          ctx.setTransform(shade ? tw / this.cw : this.dpr, 0, 0, this.dpr, k * tw, layer * th);
          ctx.fillText(g, 0, shade ? ctx.measureText(g).actualBoundingBoxAscent : 0);
        }
        ctx.restore();
      });
    });
    this.shown.fill(0);
    this.ctx?.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.gl?.use({ atlas, tileW: tw, tileH: th, glyphs: this.glyphs.length, step: this.cw * this.dpr, cols: this.cols, rows: this.rows });
  }

  // On a 2D canvas, repaints only the cells whose glyph or colour changed since the last frame.
  private paint() {
    if (!this.resolved) this.buildAtlas();
    const { ctx, cols, rows, cells, shown, tileW, tileH, atlas } = this;
    if (this.gl) return this.gl.draw(cells);
    if (!ctx) return;
    const n = this.glyphs.length;
    const step = this.cw * this.dpr;
    for (let j = 0, c = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++, c++) {
        const code = cells[c];
        if (code === shown[c]) continue;
        shown[c] = code;
        // Whole device pixels, so neighbouring cells neither overlap nor leave a seam.
        const x = Math.round(i * step);
        const w = Math.round((i + 1) * step) - x;
        const y = j * tileH;
        ctx.clearRect(x, y, w, tileH);
        if (code) ctx.drawImage(atlas, ((code - 1) % n) * tileW, Math.floor((code - 1) / n) * tileH, w, tileH, x, y, w, tileH);
      }
    }
  }

  // Both scenes fill `cells`: 0 for an empty one, else 1 + layer (faint, ink, accent) * glyphs + glyph.
  private bars(sc: BarsScene, t: number, scroll: number) {
    const { cols, rows, cw, ch, w, h, cells } = this;
    const p = this.pointer;
    const s = Math.min(w, h) / 2;
    const g = sc.spacing;
    const L = g * sc.length;
    const T = sc.thickness;

    // Lattice covering the canvas, one ring past the edges.
    const ex = w / 2 / s + g;
    const ey = h / 2 / s + g;
    const nx = Math.ceil(ex / g);
    const ny = Math.ceil(ey / g);
    // Stored by lattice row/column so each cell only visits its neighbours.
    const across = 2 * nx + 1;
    const lattice = new Float64Array(across * (2 * ny + 1) * 4); // x, y, cos, sin
    for (let by = -ny; by <= ny; by++) {
      for (let bx = -nx; bx <= nx; bx++) {
        const x = bx * g + (by & 1 ? g / 2 : 0);
        const y = by * g;
        let a = t * sc.spin * (1 + 0.4 * Math.sin(x * 1.3 + y * 0.7)) + x * 0.9 + y * 1.7 + scroll * 2.2;
        const dist = Math.sqrt((p.x - x) ** 2 + (p.y - y) ** 2);
        const pull = p.on * Math.exp(-((dist / 0.6) ** 2));
        if (pull > 0.01) a = turnToward(a, Math.atan2(p.y - y, p.x - x), pull);
        const o = ((by + ny) * across + bx + nx) * 4;
        lattice[o] = x;
        lattice[o + 1] = y;
        lattice[o + 2] = Math.cos(a);
        lattice[o + 3] = Math.sin(a);
      }
    }

    // Bars breathe between crisp and melted; scrolling melts them further.
    const k = 0.04 + 0.1 * (0.5 + 0.5 * Math.sin(t * 0.35)) + Math.min(Math.max(scroll, 0), 1) * 0.2 + this.energy * 0.25;
    // How far from the bars each glyph of the ramp reaches: density falls away as 1 - e^(-falloff * d).
    const reach = Array.from({ length: BARS_LIT }, (_, i) => -Math.log(1 - (i + 1) / BARS_RAMP.length) / sc.falloff);
    const far = reach[BARS_LIT - 1];
    const pr = p.on > 0.045 ? (0.22 * p.on) ** 2 : 0;
    const R = Math.sqrt(L * L + T * T); // a bar's corner, from its middle

    for (let j = 0, c = 0; j < rows; j++) {
      const v = ((j + 0.5) * ch - h / 2) / s;
      const rc = Math.round(v / g);
      for (let i = 0; i < cols; i++, c++) {
        const u = ((i + 0.5) * cw - w / 2) / s;
        let d = 1e9;
        // The cell's own row of bars first: with a near one found, most of the others can't matter.
        for (let q = 0; q < 3; q++) {
          const by = rc + (q === 2 ? -1 : q);
          if (by < -ny || by > ny) continue;
          const cc = Math.round((u - (by & 1 ? g / 2 : 0)) / g);
          for (let z = 0; z < 3; z++) {
            const bx = cc + (z === 2 ? -1 : z);
            if (bx < -nx || bx > nx) continue;
            const o = ((by + ny) * across + bx + nx) * 4;
            const dx = u - lattice[o];
            const dy = v - lattice[o + 1];
            // `smin` only blends distances less than k apart, and no part of the bar is nearer than this.
            const most = d + k + R;
            if (dx * dx + dy * dy >= most * most) continue;
            const bc = lattice[o + 2];
            const bs = lattice[o + 3];
            const qx = Math.abs(dx * bc + dy * bs) - L;
            const qy = Math.abs(dy * bc - dx * bs) - T;
            const e = qx > 0 && qy > 0 ? Math.sqrt(qx * qx + qy * qy) : qx > qy ? qx : qy;
            const gap = Math.abs(d - e);
            if (e < d) d = e;
            if (gap < k) d -= ((k - gap) * (k - gap)) / k / 4;
          }
        }
        if (d >= far) {
          cells[c] = 0;
          continue;
        }
        let idx = 0;
        while (d >= reach[idx]) idx++;
        const near = pr > 0 && (u - p.x) ** 2 + (v - p.y) ** 2 < pr;
        cells[c] = 1 + (near ? 2 : idx < BARS_HEAVY ? 1 : 0) * BARS_LIT + idx;
      }
    }
  }

  private shapes(sc: ShapesScene, t: number, scroll: number) {
    const { cols, rows, cw, ch, w, h, cells } = this;
    const p = this.pointer;
    const s = Math.min(w, h) / 2;
    const lift = sc.lift ?? 0.9;
    const shapes = sc.shapes.map((sh) => {
      const a = sh.phase + t * sh.spin + scroll * sh.turn;
      return {
        x: sh.x,
        y: sh.y + Math.sin(t * 0.3 + sh.phase) * 0.04 - scroll * lift,
        w: sh.w,
        h: sh.h,
        c: Math.cos(a),
        s: Math.sin(a),
      };
    });

    const rl = SHAPES_RAMP.length;
    const n = this.glyphs.length; // the ramp, then '+' and '·' for the ground
    const pr = 0.2 * p.on;

    for (let j = 0, c = 0; j < rows; j++) {
      const v = ((j + 0.5) * ch - h / 2) / s;
      for (let i = 0; i < cols; i++, c++) {
        const u = ((i + 0.5) * cw - w / 2) / s;
        let d = 1e9;
        for (const b of shapes) {
          const dx = u - b.x;
          const dy = v - b.y;
          d = smin(d, sdBox(dx * b.c + dy * b.s, -dx * b.s + dy * b.c, b.w, b.h), 0.08);
        }
        const dm = Math.sqrt((u - p.x) ** 2 + (v - p.y) ** 2);
        if (p.on > 0.01) d = smin(d, dm - pr, 0.35 * p.on);

        if (d < 0) cells[c] = 1 + (dm < pr + 0.06 ? 2 : 1) * n + Math.min(Math.floor(fract(-d * 7 - t * 0.35) * rl), rl - 1);
        else if (i % 4 === 0 && j % 2 === 0) cells[c] = 1 + rl + (d < 0.12 ? 0 : 1);
        else cells[c] = 0;
      }
    }
  }
}

const SCENES: Record<string, Scene> = {
  hero: { mode: 'bars', spacing: 0.55, length: 0.44, thickness: 0.03, spin: 0.22, falloff: 14 },
  contact: {
    mode: 'shapes',
    lift: 0.3,
    shapes: [
      { x: -1.1, y: 0.1, w: 0.5, h: 0.14, spin: 0.07, turn: 0.8, phase: 0.4 },
      { x: 1.2, y: -0.2, w: 0.3, h: 0.3, spin: -0.1, turn: -1.2, phase: 1.7 },
      { x: 0.2, y: -0.75, w: 0.12, h: 0.4, spin: 0.14, turn: 1.0, phase: 2.9 },
    ],
  },
};

export async function mountAsciiFields() {
  const fonts = Promise.all([
    document.fonts.load('14px "JetBrains Mono"'),
    document.fonts.load('14px "JetBrains Mono"', '█▓▒░'),
  ]).then(
    () => true,
    () => false,
  );
  // On a slow connection the fields start in the system's mono rather than leave the hero empty,
  // and are set again when the font lands (the atlas keeps the glyphs it was made with).
  const ready = await Promise.race([fonts, new Promise<false>((r) => setTimeout(() => r(false), 800))]);
  // Each is made as the page comes near it: the contact's is no use at the top, where the hero's and the
  // demos have enough to do.
  const fields: AsciiField[] = [];
  const near = new IntersectionObserver(
    (entries) =>
      entries.forEach(({ isIntersecting, target }) => {
        if (!isIntersecting) return;
        near.unobserve(target);
        const canvas = target as HTMLCanvasElement;
        const make = () => fields.push(new AsciiField(canvas, SCENES[canvas.dataset.ascii ?? ''] ?? SCENES.hero));
        // The graphics card stops for 100 ms and more to set one up. The hero's can't wait; the contact's is
        // made in a pause, never on the way there. It ends the page, so a pause always comes.
        if (canvas.dataset.ascii === 'contact') onceStill(make, Infinity, ASKED);
        else onceStill(make, 200);
      }),
    { rootMargin: '300%' },
  );
  document.querySelectorAll('canvas[data-ascii]').forEach((canvas) => near.observe(canvas));
  if (!ready && (await fonts)) fields.forEach((f) => f.resize(true));
}
