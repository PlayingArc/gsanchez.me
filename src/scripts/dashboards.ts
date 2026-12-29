// What each TV shows: a stylized render of the real thing behind it, drawn as
// HTML+SVG at a fixed 640×480 (4:3, the field monitor's tube) and scaled to
// fit. Figures are copied from each demo's own screen; nothing here is live.
// Rendered at build time only; the TV reuses the markup when it zooms in.
// Styles live in src/styles/screens.css.

import type { Preview } from '../data/site';

export const DASH_W = 640;
export const DASH_H = 480;

type Locale = 'en' | 'es';

const n = (v: number, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const mix = (a: number[], b: number[], k: number) =>
  `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * Math.min(Math.max(k, 0), 1))).join(' ')})`;
const svg = (w: number, h: number, body: string, cls = '') =>
  `<svg class="${cls}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${body}</svg>`;

// ------------------------------------------------------------------ Money on Rails
// The demo's Overview in its dark theme: rail, score rings, money in and out,
// and the Sankey of where August's money went.

const MOR = {
  en: {
    tagline: 'Analytics for YNAB',
    nav: ['Overview', 'Money flow', 'Plan', 'Plan Quality'],
    plan: 'Rivera household',
    range: 'Apr 2025 to Sep 2026, USD',
    user: 'Sample household',
    banner: 'Sample data: an invented household, not connected to any YNAB account.',
    about: 'About Money on Rails',
    title: 'Your month at a glance',
    month: 'August 2026',
    adherence: ['Adherence Rating', 'How closely you followed your plan'],
    vsAvg: '+1 vs average of Aug 2025 to Jul 2026',
    axis: ['Apr 2025', 'floor 85', 'Aug 2026'],
    quality: ['Plan Quality', 'How well it is built, last 3 months'],
    qRows: [['Needs, Wants, Savings split', '61% / 16% / 23%'], ['Emergency fund', '4.0 of 6 months'], ['True expenses', '8 of 8 funded']],
    inout: ['Money in and out', 'Ticks: 12-month average'],
    saved: 'Saved',
    flows: ['Income', 'Spending', 'Paying down card debt'],
    topGroups: 'Top groups',
    groups: ['Home', 'Savings and investing', 'Kids'],
    where: ['Where the money went in Aug', 'Top sources and groups'],
    chart: 'Chart',
    table: 'Table',
    income: 'Income',
    smaller: '2 smaller sources',
    right: ['Home', 'Savings and investing', 'Kids', 'Everyday', 'True expenses', 'Freelance studio', 'Fun money', 'Other groups', 'Paying down card debt', 'Unspent'],
    attention: ['Needs your attention', '3 things to look at'],
    attRows: ['6 categories waiting for a bucket', 'Emergency fund covers 4.0 of 6 months', '10 categories overspent in Aug'],
    nws: ['Needs, Wants, Savings', 'Assigned in Aug'],
    buckets: [['N', 'Needs'], ['W', 'Wants'], ['S', 'Savings']],
    target: 'target',
  },
  es: {
    tagline: 'Análisis para YNAB',
    nav: ['Resumen', 'Flujo de dinero', 'Plan', 'Calidad del plan'],
    plan: 'Hogar Rivera',
    range: 'abr 2025 a sep 2026, USD',
    user: 'Hogar de ejemplo',
    banner: 'Datos de ejemplo: un hogar inventado, sin conexión a ninguna cuenta de YNAB.',
    about: 'Sobre Money on Rails',
    title: 'Tu mes de un vistazo',
    month: 'agosto de 2026',
    adherence: ['Calificación de apego', 'Qué tanto seguiste tu plan'],
    vsAvg: '+1 vs. promedio de ago 2025 a jul 2026',
    axis: ['abr 2025', 'base 85', 'ago 2026'],
    quality: ['Calidad del plan', 'Qué tan bien está armado, últimos 3 meses'],
    qRows: [['Necesidades, Gustos y Ahorro', '61% / 16% / 23%'], ['Fondo de emergencia', '4.0 de 6 meses'], ['Gastos reales', '8 de 8 cubiertos']],
    inout: ['Entradas y salidas', 'Marcas: promedio de 12 meses'],
    saved: 'Ahorrado',
    flows: ['Ingreso', 'Gasto', 'Pago de tarjetas'],
    topGroups: 'Grupos principales',
    groups: ['Casa', 'Ahorro e inversión', 'Niños'],
    where: ['A dónde se fue tu dinero en ago', 'Principales fuentes y grupos'],
    chart: 'Gráfica',
    table: 'Tabla',
    income: 'Ingreso',
    smaller: '2 fuentes menores',
    right: ['Casa', 'Ahorro e inversión', 'Niños', 'Día a día', 'Gastos reales', 'Estudio freelance', 'Gustos', 'Otros grupos', 'Pago de tarjetas', 'Sin gastar'],
    attention: ['Requiere tu atención', '3 cosas por revisar'],
    attRows: ['6 categorías sin clasificar', 'El fondo de emergencia cubre 4.0 de 6 meses', '10 categorías excedidas en ago'],
    nws: ['Necesidades, Gustos, Ahorro', 'Asignado en ago'],
    buckets: [['N', 'Necesidades'], ['G', 'Gustos'], ['A', 'Ahorro']],
    target: 'meta',
  },
};

const MOR_C = {
  accent: '#9085e9',
  good: '#4cc27a',
  attention: '#e08a45',
  cats: ['#4f8fe0', '#e0703d', '#d9a21b', '#3fae82', '#8a74dd', '#d65a8e', '#35a7c0', '#6d6a64', '#6d6a64', '#6d6a64'],
  buckets: ['#7f9bd4', '#d8875a', '#6cbf8f'],
};

const ring = (size: number, v: number, color: string) => {
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  return svg(
    size,
    size,
    `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="rgb(255 255 255 / .09)" stroke-width="4"/>
     <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round"
       stroke-dasharray="${(c * v) / 100} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
     <text x="${size / 2}" y="${size / 2 + 4}" text-anchor="middle" class="mor-ringnum">${v}</text>`,
  );
};

function sankey(t: (typeof MOR)['en']) {
  const W = 318, H = 176, top = 16;
  const sources: [string, number][] = [
    ['Contoso Health', 5955], ['Northwind Ltd', 5480], ['Harbor & Pine', 889], ['Birchwood Studio', 862],
    ['Pallet Workshop', 485], ['Tutoring', 411], [t.smaller, 358],
  ];
  const outs = [2786, 1900, 1543, 1395, 1029, 964, 529, 1939, 150, 2206];
  const total = 14440;
  const k = 118 / total; // px per dollar at the Income node
  const gapL = 5, gapR = 4.2;
  const xL = 92, xM = 150, xR = 214, nw = 4;
  let body = `<text x="${xM + 2}" y="9" text-anchor="middle" class="mor-sk-l">${t.income}</text>`;
  // Left: sources into Income.
  let yl = top, ym = top;
  sources.forEach(([name, v], i) => {
    const h = Math.max(v * k, 1);
    const hm = v * k;
    body += `<path d="M${xL + nw},${yl}C${xL + 40},${yl} ${xM - 30},${ym} ${xM},${ym}V${ym + hm}C${xM - 30},${ym + hm} ${xL + 40},${yl + h} ${xL + nw},${yl + h}Z" fill="${MOR_C.accent}" opacity=".22"/>`;
    body += `<rect x="${xL}" y="${yl}" width="${nw}" height="${h}" rx="1" fill="${MOR_C.accent}"/>`;
    body += `<text x="${xL - 4}" y="${yl + Math.max(h, 6) / 2 + 2.5}" text-anchor="end" class="mor-sk-l">${name} <tspan class="mor-sk-v">$${n(v)}</tspan></text>`;
    yl += h + gapL + (i < 2 ? 4 : 0);
    ym += hm;
  });
  body += `<rect x="${xM}" y="${top}" width="${nw}" height="${total * k}" rx="1" fill="${MOR_C.accent}"/>`;
  // Right: Income out to groups.
  let yr = top, yo = top;
  outs.forEach((v, i) => {
    const h = Math.max(v * k, 1);
    const color = MOR_C.cats[i];
    body += `<path d="M${xM + nw},${yo}C${xM + 34},${yo} ${xR - 30},${yr} ${xR},${yr}V${yr + h}C${xR - 30},${yr + h} ${xM + 34},${yo + h} ${xM + nw},${yo + h}Z" fill="${color}" opacity=".24"/>`;
    body += `<rect x="${xR}" y="${yr}" width="${nw}" height="${h}" rx="1" fill="${color}"/>`;
    body += `<text x="${xR + 8}" y="${yr + Math.max(h, 6) / 2 + 2.5}" class="mor-sk-l">${t.right[i]} <tspan class="mor-sk-v">$${n(v)}</tspan></text>`;
    yr += h + gapR;
    yo += h;
  });
  return svg(W, H, body, 'mor-sankey');
}

function money(locale: Locale) {
  const t = MOR[locale];
  const spark = [93, 95, 94, 94, 96, 95, 93, 97, 94, 95, 96, 95, 93, 98, 94, 93, 96];
  const sx = (i: number) => 2 + (i / (spark.length - 1)) * 136;
  const sy = (v: number) => 30 - ((v - 88) / 12) * 28;
  const sparkPath = spark.map((v, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join('');
  const bar = (label: string, v: number, max: number, tick: number, color: string, amount: string, change: string) =>
    `<div class="mor-io"><span>${label}</span><span class="mor-io__track"><i style="width:${(v / max) * 100}%;background:${color}"></i><b style="left:${(tick / max) * 100}%"></b></span><span class="mor-io__v">${amount}<small>${change}</small></span></div>`;
  const q = (i: number, score: number, color: string) =>
    `<div class="mor-q"><div><span>${t.qRows[i][0]}</span><small>${t.qRows[i][1]}</small></div><span class="mor-q__bar"><i style="width:${score}%;background:${color}"></i></span><b>${score}</b></div>`;
  const icons = [
    '<path d="M2 2h4v4H2zM8 2h4v4H8zM2 8h4v4H2zM8 8h4v4H8z"/>',
    '<path d="M1 3h4l3 4-3 4H1M8 7h5"/>',
    '<path d="M1 11l4-5 3 3 5-6"/>',
    '<path d="M7 1l5 2v4c0 3-2 5-5 6-3-1-5-3-5-6V3z"/>',
  ];
  return `<div class="dash mor">
    <aside class="mor-rail">
      <div class="mor-brand">
        <span class="mor-logo">${svg(12, 12, '<path d="M3.3 11.6L6.1 1.4M10.9 11.6L8.1 1.4M4.6 8.6h4.8M5.4 5.6h3.2" fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round" transform="translate(-1 0)"/>')}</span>
        <div><b translate="no">Money on Rails</b><small>${t.tagline}</small></div>
      </div>
      <nav>${t.nav
        .map((label, i) => `<span class="${i === 0 ? 'is-on' : ''}">${svg(9, 9, `<g fill="none" stroke="currentColor" stroke-width="1.3" transform="scale(.64)">${icons[i]}</g>`)}${label}</span>`)
        .join('')}</nav>
    </aside>
    <header class="mor-top">
      <span class="mor-chip"><b>${t.plan}</b><small>${t.range}</small></span>
      <span class="mor-user"><span><b>Alex Rivera</b><small>${t.user}</small></span><i>AR</i></span>
    </header>
    <main class="mor-main">
      <p class="mor-banner"><b>${t.banner}</b><span>${t.about}</span></p>
      <div class="mor-head"><h3>${t.title}</h3><span class="mor-step"><i>‹</i>${t.month}<i>›</i></span></div>
      <div class="mor-row">
        <section class="mor-card">
          <div class="mor-card__head"><div><h4>${t.adherence[0]}</h4><p>${t.adherence[1]}</p></div>${ring(34, 96, MOR_C.good)}</div>
          <span class="mor-pill">${t.vsAvg}</span>
          ${svg(140, 34, `<path d="${sparkPath}" fill="none" stroke="${MOR_C.accent}" stroke-width="1.2" stroke-linejoin="round"/><circle cx="${sx(spark.length - 1)}" cy="${sy(spark.at(-1)!)}" r="1.8" fill="${MOR_C.accent}"/>`, 'mor-spark')}
          <p class="mor-axis">${t.axis.map((a) => `<span>${a}</span>`).join('')}</p>
        </section>
        <section class="mor-card">
          <div class="mor-card__head"><div><h4>${t.quality[0]}</h4><p>${t.quality[1]}</p></div>${ring(34, 84, MOR_C.good)}</div>
          ${q(0, 86, MOR_C.good)}${q(1, 66, MOR_C.attention)}${q(2, 100, MOR_C.good)}
        </section>
        <section class="mor-card">
          <div class="mor-card__head"><div><h4>${t.inout[0]}</h4><p>${t.inout[1]}</p></div><span class="mor-saved">✓ ${t.saved} $2,206</span></div>
          ${bar(t.flows[0], 14440, 15500, 15127, MOR_C.accent, '$14,440', '−$687')}
          ${bar(t.flows[1], 12084, 15500, 13282, '#8f887c', '$12,084', '−$1,198')}
          ${bar(t.flows[2], 150, 15500, 133, '#8f887c', '$150', '+$17')}
          <p class="mor-eyebrow">${t.topGroups}</p>
          ${bar(t.groups[0], 2786, 3100, 2815, MOR_C.cats[0], '$2,786', '−$29')}
          ${bar(t.groups[1], 1900, 3100, 2017, MOR_C.cats[1], '$1,900', '−$117')}
          ${bar(t.groups[2], 1543, 3100, 1507, MOR_C.cats[2], '$1,543', '+$36')}
        </section>
      </div>
      <div class="mor-row mor-row--b">
        <section class="mor-card mor-card--flow">
          <div class="mor-card__head"><div><h4>${t.where[0]}</h4><p>${t.where[1]}</p></div><span class="mor-seg"><b>${t.chart}</b><span>${t.table}</span></span></div>
          ${sankey(t)}
        </section>
        <div class="mor-stack">
          <section class="mor-card">
            <h4>${t.attention[0]}</h4><p>${t.attention[1]}</p>
            <ul class="mor-att">${t.attRows.map((r, i) => `<li><i style="color:${i === 1 ? MOR_C.attention : '#e0703d'}">${i === 1 ? '◔' : '✦'}</i>${r}</li>`).join('')}</ul>
          </section>
          <section class="mor-card">
            <h4>${t.nws[0]}</h4><p>${t.nws[1]}</p>
            <span class="mor-nws"><i style="width:55%;background:${MOR_C.buckets[0]}"></i><i style="width:14%;background:${MOR_C.buckets[1]}"></i><i style="width:21%;background:${MOR_C.buckets[2]}"></i><i class="is-left"></i></span>
            <div class="mor-buckets">${t.buckets
              .map(([l, name], i) => `<div><span><i style="background:${MOR_C.buckets[i]}">${l}</i>${name}</span><b>${['61%', '16%', '23%'][i]}</b><small>${t.target} ${['50%', '30%', '20%'][i]}</small></div>`)
              .join('')}</div>
          </section>
        </div>
      </div>
    </main>
  </div>`;
}

// ------------------------------------------------------------------ App Tarimas
// The Spanish-only app mid-job: an order captured, boxes being spread across
// pallets, and the pallet label ready to print. Ant Design's default look.

// A stand-in barcode: bar widths come from the digits, so each value gets its own pattern.
function barcode(value: string, w: number, h: number) {
  const mods: number[] = [2, 1, 1, 2, 3, 2];
  for (const ch of value) {
    const c = ch.charCodeAt(0);
    mods.push(1 + (c % 3), 1 + ((c >> 1) % 2), 1 + ((c * 7) % 3), 1 + ((c >> 2) % 2), 1 + ((c * 3) % 2), 1 + ((c + 1) % 3));
  }
  mods.push(2, 3, 3, 1, 1, 1, 2);
  const total = mods.reduce((s, m) => s + m, 0);
  const unit = w / total;
  let x = 0, bars = '';
  mods.forEach((m, i) => {
    if (i % 2 === 0) bars += `<rect x="${(x * unit).toFixed(2)}" y="0" width="${(m * unit).toFixed(2)}" height="${h}"/>`;
    x += m;
  });
  return `<span class="tar-code">${svg(w, h, bars)}<small>${value}</small></span>`;
}

const TAR_PRODUCTS: [string, string, string][] = [
  ['Tortilla Blanca', '02000001000014', '#eadfc2'],
  ['Tortilla Amarilla', '02000001000021', '#f0c75a'],
  ['Tortilla Azul', '02000001000045', '#6b77ad'],
  ['Tostada Blanca', '02000001000052', '#e9d9b0'],
  ['Totopos', '02000001000076', '#e5a64a'],
];

const tortilla = (color: string, chip = false) =>
  svg(
    22,
    16,
    chip
      ? `<path d="M3 13L11 2l8 11z" fill="${color}" stroke="rgb(0 0 0 / .18)" stroke-width=".8"/><path d="M6 13l5-7 5 7" fill="none" stroke="rgb(0 0 0 / .08)"/>`
      : `<ellipse cx="11" cy="11" rx="9" ry="3.6" fill="${color}" stroke="rgb(0 0 0 / .15)" stroke-width=".8"/><ellipse cx="11" cy="8.6" rx="9" ry="3.6" fill="${color}" stroke="rgb(0 0 0 / .15)" stroke-width=".8"/><ellipse cx="11" cy="6.2" rx="9" ry="3.6" fill="${color}" stroke="rgb(0 0 0 / .18)" stroke-width=".8"/><circle cx="8" cy="6" r=".7" fill="rgb(0 0 0 / .12)"/><circle cx="13.5" cy="6.8" r=".6" fill="rgb(0 0 0 / .12)"/>`,
  );

function tarimas() {
  const icon = (d: string) => svg(10, 10, `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/>`);
  const order: [number, number][] = [[0, 40], [1, 24], [2, 10], [4, 12]];
  // 86 boxes ordered: Tarima 1 is full, Tarima 2 is taking three Tortilla Azul boxes off a stack of ten.
  const inventory: [number, string, boolean][] = [[0, '16', false], [2, '3/10', true]];
  const pallet = (no: number, rows: [number, number][], over = false) => `
    <div class="tar-pallet${no === 1 ? ' is-picked' : ''}">
      <header>${icon('M1 7h8M2 7V3h6v4M1 9h8')}<b>Tarima ${no}</b><span class="tar-tag tar-tag--geek">${rows.length} ${rows.length === 1 ? 'item' : 'items'}</span></header>
      ${rows.map(([p, q]) => `<div class="tar-row">${tortilla(TAR_PRODUCTS[p][2], p === 4)}<span>${TAR_PRODUCTS[p][0]}</span><span class="tar-tag tar-tag--grey">${q}</span></div>`).join('')}
      ${over ? '<div class="tar-drop">Suelta aquí</div>' : ''}
    </div>`;
  return `<div class="dash tar">
    <div class="tar-tile is-drag">${tortilla(TAR_PRODUCTS[2][2])}<span>${TAR_PRODUCTS[2][0]}</span><span class="tar-tag tar-tag--orange">3</span></div>
    <p class="tar-banner"><b>Demo con datos de ejemplo</b> · <u>← gsanchez.me</u><small>Captura un pedido, reparte sus cajas en tarimas y genera la etiqueta logística de cada una.</small></p>
    <div class="tar-cols">
      <section class="tar-card">
        <h4>${icon('M1 1h1.5l1.2 5.5h4.8L9.5 3H3')}Pedido</h4>
        <div class="tar-body">
          <label>Orden de Compra</label><span class="tar-input">4501</span>
          <label>CEDIS</label><span class="tar-input">7482</span>
          <label><i>*</i> Producto</label><span class="tar-input tar-input--sel">Totopos<i>⌄</i></span>
          <label><i>*</i> Cantidad</label><span class="tar-input">12</span>
          <span class="tar-btn">+ Agregar item</span>
          <h5>Orden de Compra</h5>
          ${order.map(([p, q]) => `<div class="tar-line"><span>${TAR_PRODUCTS[p][0]}<small>${TAR_PRODUCTS[p][1]}</small></span><span class="tar-tag">${q}</span></div>`).join('')}
        </div>
      </section>
      <section class="tar-card">
        <h4>${icon('M1 1h3.5v3.5H1zM5.5 1H9v3.5H5.5zM1 5.5h3.5V9H1zM5.5 5.5H9V9H5.5z')}Inventario<small>26 cajas</small></h4>
        <div class="tar-body tar-grid">
          ${inventory
            .map(
              ([p, q, partial]) =>
                `<div class="tar-tile${partial ? ' is-partial' : ''}">${tortilla(TAR_PRODUCTS[p][2], p === 4)}<span>${TAR_PRODUCTS[p][0]}</span><span class="tar-tag${partial ? ' tar-tag--orange' : ''}">${q}</span></div>`,
            )
            .join('')}
        </div>
      </section>
      <section class="tar-card">
        <h4>${icon('M1 3l4-2 4 2v4L5 9 1 7zM1 3l4 2 4-2M5 5v4')}Tarimas</h4>
        <div class="tar-body">
          ${pallet(1, [[0, 24], [1, 24]])}
          ${pallet(2, [[4, 12]], true)}
          <span class="tar-btn tar-btn--dashed">+ Agregar tarima</span>
        </div>
      </section>
      <section class="tar-card tar-card--label">
        <h4>${icon('M1 1h4l4 4-4 4-4-4zM3 3h.1')}Etiqueta</h4>
        <div class="tar-body">
          <div class="tar-sheet">
            <b>CEDIS</b>${barcode('7482', 92, 18)}
            <b>OC</b>${barcode('4501', 92, 18)}
            <b>UPC</b>
            <div class="tar-upc">${barcode('02000001000014', 104, 18)}${barcode('24', 34, 18)}</div>
            <div class="tar-upc">${barcode('02000001000021', 104, 18)}${barcode('24', 34, 18)}</div>
            <div class="tar-foot"><span>${barcode('48', 40, 16)}<b>NUMERO TOTAL DE CAJAS</b></span><span>${barcode('1', 34, 16)}<b>CONSECUTIVO TARIMA</b></span></div>
          </div>
          <span class="tar-btn tar-btn--lg">${icon('M2.5 3.5V1h5v2.5M2.5 7H1V3.5h8V7H7.5M2.5 5.5h5V9h-5z')} Imprimir Etiqueta</span>
        </div>
      </section>
    </div>
  </div>`;
}

// ------------------------------------------------------------------ Powdr and Budget
// Stand-ins until the live demo loads on the screen, or without JavaScript. Both apps are English-only.

function powdr() {
  const row = (name: string, set: string, sets: number) =>
    `<li><span><b>${name}</b><small>${set}</small></span><i>${'<u></u>'.repeat(sets)}</i></li>`;
  return `<div class="dash pow"><section class="pow-phone">
    <header><small>Today</small><h3>Chest first today,<br>while you’re fresh.</h3></header>
    <h4>Upper body<small>65 min</small></h4>
    <span class="pow-go">Start workout</span>
    <ul>${row('One-arm incline push-up', '12 reps, a new step up', 4)}${row('Dip', '+15 kg × 7', 4)}${row('Bodyweight row', '12 reps', 3)}${row('Cable lateral raise', '10 kg × 15', 2)}</ul>
  </section></div>`;
}

function budget() {
  const row = (name: string, assigned: string, left: string, share: number) =>
    `<li><span>${name}<i><u style="width:${share}%"></u></i></span><b>${assigned}</b><em>${left}</em></li>`;
  return `<div class="dash bud">
    <aside><b translate="no">Money on Rails</b><small>Budget</small>${['Budget', 'Transactions', 'Accounts', 'Reports', 'Settings'].map((l, i) => `<span class="${i ? '' : 'is-on'}">${l}</span>`).join('')}</aside>
    <main>
      <h3>Budget</h3><p>Give every bit of your money a job.</p>
      <section class="bud-rta"><small>Ready to assign</small><b>$41,942.00</b></section>
      <section><h4><span>Category</span><span>Assigned</span><span>Available</span></h4>
        <ul>${row('Rent', '$14,500.00', '$0.00', 100)}${row('Electricity', '$700.00', '$192.50', 78)}${row('Groceries', '$6,500.00', '$1,204.00', 81)}${row('Eating out', '$2,400.00', '$655.50', 72)}${row('Transport', '$1,600.00', '$203.00', 87)}${row('Emergency fund', '$3,000.00', '$30,000.00', 50)}</ul>
      </section>
    </main>
  </div>`;
}

// ------------------------------------------------------------------ This site
// Only shows until the twin of the page (src/pages/<locale>/twin.astro) loads on the screen, or without
// JavaScript: the green hero, its name in plain type. Kept tiny; it ships in the page.

function twin(locale: Locale) {
  return `<div class="dash twn"><p class="twn__head"><span>GS/PORTFOLIO</span><span>${locale.toUpperCase()}</span></p><p class="twn__name">GERARDO<br>SANCHEZ</p></div>`;
}

const RENDER: Record<Preview, (locale: Locale) => string> = {
  powdr,
  budget,
  money,
  tarimas,
  twin,
};

export const renderDash = (kind: Preview, locale: Locale = 'en') => RENDER[kind](locale);
