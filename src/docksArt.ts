// SVG artwork for the docks side view. SVG gives us smooth curves, gradients and soft
// shading that plain shape drawing can't, while staying small and resolution independent.
// Everything shares one outline colour and one light direction (sun from the upper right).

export const OUTLINE = '#3a2617';
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

/** Lighten (amt > 0) or darken (amt < 0) a colour. */
function shade(n: number, amt: number) {
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt > 0 ? c + (255 - c) * amt : c * (1 + amt))));
  return '#' + [f(r), f(g), f(b)].map((c) => c.toString(16).padStart(2, '0')).join('');
}

export function svgUri(svg: string) {
  return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
}

export interface ArtTheme {
  skyTop: number; skyMid: number; haze: number; sunX: number; sunY: number;
  clouds: [number, number, number][];
  far: number; farHills: [number, number, number][]; hill: number; jungle: number; hills: [number, number, number][];
  sand: number; seaFar: number; seaNear: number;
  shutter: number; flag: number; thatch?: boolean; volcano?: boolean; lighthouse?: boolean;
}

// tiny seeded random so every town looks the same each visit
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function cloud(cx: number, cy: number, sc: number) {
  const puffs = [[-80, 8, 70, 40], [-20, -18, 85, 55], [55, -4, 75, 46], [110, 14, 55, 30], [-130, 18, 45, 24]];
  const body = puffs.map(([dx, dy, rx, ry]) => `<ellipse cx="${cx + dx * sc}" cy="${cy + dy * sc}" rx="${rx * sc}" ry="${ry * sc}"/>`).join('');
  return `<g filter="url(#soft)"><g fill="#c9d6df" transform="translate(${6 * sc},${14 * sc})" opacity="0.7">${body}</g><g fill="url(#cloud)">${body}</g></g>`;
}

/** The whole backdrop: sky, sun, clouds, distant islands, the town's hills, beach, sea, pier and bunting. */
export function backdropSvg(t: ArtTheme, W: number, H: number, pierY: number, skyExtra: number, accent: number) {
  const Y = (y: number) => y + skyExtra; // world y to svg y
  const total = H + skyExtra;
  const horizon = Y(pierY - 60);
  const rand = rng(t.sunX * 7 + t.hill);
  const parts: string[] = [];

  parts.push(`<defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${hex(t.skyTop)}"/><stop offset="${(skyExtra + pierY * 0.4) / total}" stop-color="${hex(t.skyTop)}"/>
      <stop offset="${(skyExtra + pierY * 0.75) / total}" stop-color="${hex(t.skyMid)}"/><stop offset="${horizon / total}" stop-color="${hex(t.haze)}"/>
      <stop offset="1" stop-color="${hex(t.haze)}"/></linearGradient>
    <radialGradient id="sun"><stop offset="0" stop-color="#fffdf2"/><stop offset="0.18" stop-color="#fff6d8"/><stop offset="0.35" stop-color="#ffe9b0" stop-opacity="0.55"/><stop offset="1" stop-color="#ffe9b0" stop-opacity="0"/></radialGradient>
    <linearGradient id="cloud" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.7" stop-color="#f4f6f7"/><stop offset="1" stop-color="#dfe6ea"/></linearGradient>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(t.seaFar, 0.15)}"/><stop offset="0.25" stop-color="${hex(t.seaFar)}"/><stop offset="1" stop-color="${hex(t.seaNear)}"/></linearGradient>
    <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(t.hill, 0.12)}"/><stop offset="1" stop-color="${shade(t.hill, -0.25)}"/></linearGradient>
    <linearGradient id="far" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hex(t.far)}"/><stop offset="1" stop-color="${shade(t.far, 0.3)}"/></linearGradient>
    <linearGradient id="sand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(t.sand, 0.2)}"/><stop offset="1" stop-color="${shade(t.sand, -0.12)}"/></linearGradient>
    <linearGradient id="post" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7a5236"/><stop offset="0.4" stop-color="#5d3d26"/><stop offset="1" stop-color="#3e2716"/></linearGradient>
    <linearGradient id="deck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b48a63"/><stop offset="0.3" stop-color="#9b7250"/><stop offset="1" stop-color="#6e4e33"/></linearGradient>
    <linearGradient id="glint" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d8" stop-opacity="0.8"/><stop offset="1" stop-color="#fff6d8" stop-opacity="0"/></linearGradient>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2"/></filter>
    <filter id="haze" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.5"/></filter>
  </defs>`);

  parts.push(`<rect width="${W}" height="${total}" fill="url(#sky)"/>`);
  // sun glow and disc
  parts.push(`<circle cx="${t.sunX}" cy="${Y(t.sunY)}" r="330" fill="url(#sun)"/><circle cx="${t.sunX}" cy="${Y(t.sunY)}" r="58" fill="#fffaf0"/>`);
  for (const [cx, cy, sc] of t.clouds) parts.push(cloud(cx, Y(cy), sc));
  // a few distant gulls
  for (const [bx, by, s] of [[700, 120, 1], [745, 98, 0.8], [790, 132, 0.9], [1480, 70, 0.7]]) {
    const y = Y(by);
    parts.push(`<path d="M${bx - 14 * s} ${y} q${7 * s} ${-9 * s} ${14 * s} 0 q${7 * s} ${-9 * s} ${14 * s} 0" fill="none" stroke="#34495e" stroke-width="2.5" stroke-linecap="round" opacity="0.6"/>`);
  }

  // far islands: soft silhouettes in the haze
  for (const [x, w, h] of t.farHills) {
    parts.push(`<path d="M${x - w / 2} ${horizon} C${x - w / 4} ${horizon - h * 0.9} ${x + w / 5} ${horizon - h * 1.1} ${x + w / 2} ${horizon} Z" fill="url(#far)" filter="url(#haze)"/>`);
  }
  if (t.volcano) {
    const vx = 1430;
    parts.push(`<path d="M${vx - 220} ${horizon} C${vx - 120} ${horizon - 120} ${vx - 40} ${horizon - 240} ${vx - 22} ${horizon - 250} L${vx + 26} ${horizon - 250} C${vx + 50} ${horizon - 230} ${vx + 130} ${horizon - 110} ${vx + 240} ${horizon} Z" fill="url(#far)" filter="url(#haze)"/>`);
    for (let k = 0; k < 6; k++) parts.push(`<circle cx="${vx + 10 + k * 22}" cy="${horizon - 270 - k * 26}" r="${22 + k * 9}" fill="#d5d8dc" opacity="${0.55 - k * 0.07}" filter="url(#soft)"/>`);
  }

  // sea
  parts.push(`<rect y="${horizon}" width="${W}" height="${total - horizon}" fill="url(#sea)"/>`);
  parts.push(`<rect y="${horizon}" width="${W}" height="3" fill="#ffffff" opacity="0.35"/>`);
  // sun's path on the water
  for (let k = 0; k < 60; k++) {
    const y = horizon + 10 + Math.pow(k / 60, 1.4) * (total - horizon - 20);
    const spread = 40 + (y - horizon) * 0.5;
    const x = t.sunX + (rand() - 0.5) * spread * 2;
    parts.push(`<rect x="${x}" y="${y}" width="${10 + rand() * 30}" height="2.5" rx="1.2" fill="#fff6d8" opacity="${0.25 + rand() * 0.5}"/>`);
  }

  // the town's own hills, then jungle canopy over them
  const base = Y(pierY - 30);
  for (const [x, w, h] of t.hills) {
    parts.push(`<path d="M${x - w / 2 - 40} ${base + 10} C${x - w / 3} ${base - h * 0.75} ${x - w / 8} ${base - h * 0.62} ${x} ${base - h / 2} C${x + w / 7} ${base - h * 0.62} ${x + w / 3} ${base - h * 0.72} ${x + w / 2 + 40} ${base + 10} Z" fill="url(#hill)" stroke="${shade(t.hill, -0.4)}" stroke-width="2"/>`);
    const n = Math.round(w / 55);
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n;
      const bx = x - w / 2 + u * w;
      const top = base - (h / 2) * Math.sin(Math.PI * u) * 0.95;
      const r = 26 + rand() * 22;
      parts.push(`<circle cx="${bx}" cy="${top + r * 0.6}" r="${r}" fill="${shade(t.jungle, -0.15)}"/>`);
      parts.push(`<circle cx="${bx - r * 0.2}" cy="${top + r * 0.45}" r="${r * 0.8}" fill="${hex(t.jungle)}"/>`);
      parts.push(`<circle cx="${bx - r * 0.35}" cy="${top + r * 0.3}" r="${r * 0.4}" fill="${shade(t.jungle, 0.18)}"/>`);
    }
  }
  if (t.lighthouse) parts.push(lighthouse(1650, Y(pierY - 150)));

  // beach with a wet edge and surf
  const beachTop = Y(pierY - 50);
  parts.push(`<path d="M0 ${beachTop + 6} C${W * 0.2} ${beachTop - 8} ${W * 0.45} ${beachTop + 10} ${W * 0.65} ${beachTop} S${W} ${beachTop + 4} ${W} ${beachTop + 4} L${W} ${Y(pierY - 12)} L0 ${Y(pierY - 12)} Z" fill="url(#sand)"/>`);
  parts.push(`<path d="M0 ${Y(pierY - 14)} C${W * 0.25} ${Y(pierY - 20)} ${W * 0.5} ${Y(pierY - 8)} ${W} ${Y(pierY - 16)}" stroke="#ffffff" stroke-width="4" fill="none" opacity="0.7" stroke-linecap="round"/>`);

  // gentle swells, smaller and fainter towards the horizon
  for (let y = Y(pierY + 30); y < total; y += 38 + (y - horizon) * 0.03) {
    const sc = 0.5 + (y - horizon) / (total - horizon);
    for (let x = rand() * 120; x < W; x += 120 + rand() * 80) {
      parts.push(`<path d="M${x} ${y} q${14 * sc} ${-7 * sc} ${28 * sc} 0" stroke="#ffffff" stroke-width="${2 + sc}" fill="none" opacity="${0.18 + sc * 0.12}" stroke-linecap="round"/>`);
    }
  }

  // pier: shadow, posts with highlights, deck with planks
  const deckTop = Y(pierY - 14);
  parts.push(`<rect x="330" y="${Y(pierY + 12)}" width="${W - 330}" height="30" fill="#082f45" opacity="0.35"/>`);
  for (let x = 340; x < W; x += 110) {
    parts.push(`<rect x="${x}" y="${Y(pierY)}" width="20" height="132" fill="url(#post)" stroke="${OUTLINE}" stroke-width="2"/>`);
    parts.push(`<ellipse cx="${x + 10}" cy="${Y(pierY + 130)}" rx="24" ry="5" fill="#ffffff" opacity="0.3"/>`);
    parts.push(`<rect x="${x - 3}" y="${Y(pierY + 64)}" width="26" height="6" fill="#2e7d32" opacity="0.5"/>`);
  }
  parts.push(`<rect x="320" y="${deckTop}" width="${W - 320}" height="28" fill="url(#deck)" stroke="${OUTLINE}" stroke-width="3"/>`);
  for (let x = 320; x < W; x += 34) parts.push(`<line x1="${x}" y1="${deckTop + 2}" x2="${x}" y2="${deckTop + 26}" stroke="${OUTLINE}" stroke-width="1.5" opacity="0.45"/>`);
  parts.push(`<rect x="320" y="${deckTop + 2}" width="${W - 320}" height="4" fill="#d9b48a" opacity="0.6"/>`);

  // bunting strung between poles
  const poles = [420, 900, 1380, W - 80];
  for (const px of poles) {
    parts.push(`<rect x="${px - 5}" y="${Y(86)}" width="10" height="${pierY - 100}" fill="url(#post)" stroke="${OUTLINE}" stroke-width="2"/>`);
    parts.push(`<circle cx="${px}" cy="${Y(84)}" r="8" fill="#c9a227" stroke="${OUTLINE}" stroke-width="2"/>`);
  }
  for (let k = 0; k < poles.length - 1; k++) {
    const a = poles[k], b = poles[k + 1];
    parts.push(`<path d="M${a} ${Y(100)} Q${(a + b) / 2} ${Y(180)} ${b} ${Y(100)}" stroke="${OUTLINE}" stroke-width="2" fill="none" opacity="0.7"/>`);
    for (let u = 0.06; u < 0.96; u += 0.09) {
      const fx = a + (b - a) * u;
      const fy = Y(100) + 2 * u * (1 - u) * 80 * 2 * 0.5 * 2;
      const col = Math.round(u * 11) % 2 ? hex(accent) : '#fdf6e3';
      parts.push(`<path d="M${fx - 12} ${fy} L${fx + 12} ${fy} L${fx} ${fy + 28} Z" fill="${col}" stroke="${OUTLINE}" stroke-width="1.5"/>`);
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${total}" viewBox="0 0 ${W} ${total}">${parts.join('')}</svg>`;
}

function lighthouse(x: number, base: number) {
  return `<g stroke="${OUTLINE}" stroke-width="2.5">
    <path d="M${x - 24} ${base} L${x + 24} ${base} L${x + 14} ${base - 150} L${x - 14} ${base - 150} Z" fill="#fdfefe"/>
    <path d="M${x - 21} ${base - 30} L${x + 21} ${base - 30} L${x + 19} ${base - 55} L${x - 19} ${base - 55} Z" fill="#c0392b"/>
    <path d="M${x - 17} ${base - 95} L${x + 17} ${base - 95} L${x + 15} ${base - 118} L${x - 15} ${base - 118} Z" fill="#c0392b"/>
    <rect x="${x - 20}" y="${base - 172}" width="40" height="24" fill="#2c3e50"/>
    <rect x="${x - 13}" y="${base - 168}" width="26" height="16" fill="#f9e79f"/>
    <path d="M${x - 24} ${base - 172} L${x + 24} ${base - 172} L${x} ${base - 200} Z" fill="#c0392b"/></g>
    <circle cx="${x}" cy="${base - 160}" r="40" fill="#fff6c8" opacity="0.35"/>`;
}

export type BuildingShape = 'gable' | 'flat' | 'awning' | 'arch';

/** One building as an SVG. The returned image is (w + 2*pad) wide; its bottom edge is the deck. */
export function buildingSvg(loc: string, w: number, h: number, wall: number, roof: number, shape: BuildingShape, t: ArtTheme) {
  const pad = 70;
  const roofH = 120;
  const SW = w + pad * 2;
  const SH = h + roofH + 10;
  const L = pad, R = pad + w, T = roofH, B = SH;
  const cx = SW / 2;
  const thatch = t.thatch && loc !== 'hangar' && loc !== 'fuel';
  const p: string[] = [];
  p.push(`<defs>
    <linearGradient id="wall" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${shade(wall, 0.12)}"/><stop offset="0.7" stop-color="${hex(wall)}"/><stop offset="1" stop-color="${shade(wall, -0.18)}"/></linearGradient>
    <linearGradient id="roof" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${shade(roof, 0.15)}"/><stop offset="0.5" stop-color="${hex(roof)}"/><stop offset="0.5" stop-color="${shade(roof, -0.2)}"/><stop offset="1" stop-color="${shade(roof, -0.3)}"/></linearGradient>
    <linearGradient id="thatch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9b77a"/><stop offset="1" stop-color="#9c7a45"/></linearGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdf2d0"/><stop offset="1" stop-color="#e8b86a"/></linearGradient>
    <linearGradient id="dark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1d12"/><stop offset="1" stop-color="#4a3322"/></linearGradient>
    <filter id="sh" x="-20%" y="-20%" width="150%" height="150%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="grain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9 0.03" numOctaves="3" seed="${w + h}" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.35 -0.05"/>
      <feComposite in2="SourceGraphic" operator="in"/>
    </filter>
    <filter id="mottle" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="3" seed="${w}" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.25  0 0 0 0 0.18  0 0 0 0 0.1  0 0 0 0.5 -0.18"/>
      <feComposite in2="SourceGraphic" operator="in"/>
    </filter>
    <linearGradient id="eave" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.38"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
    <linearGradient id="dirt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3322" stop-opacity="0"/><stop offset="1" stop-color="#4a3322" stop-opacity="0.35"/></linearGradient>
    <linearGradient id="doorG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7a5236"/><stop offset="0.6" stop-color="#5a3b25"/><stop offset="1" stop-color="#3e2716"/></linearGradient>
  </defs>`);
  const st = `stroke="${OUTLINE}" stroke-width="3" stroke-linejoin="round"`;
  const sw = (n: number) => `stroke="${OUTLINE}" stroke-width="${n}" stroke-linejoin="round"`;
  // soft shadow on the deck and wall behind
  p.push(`<rect x="${L + 14}" y="${T + 10}" width="${w}" height="${h - 6}" fill="#000" opacity="0.22" filter="url(#sh)"/>`);
  // walls with plank lines and a darker skirting board
  p.push(`<rect x="${L}" y="${T}" width="${w}" height="${h}" fill="url(#wall)" ${st}/>`);
  for (let x = L + 15; x < R - 4; x += 15) p.push(`<line x1="${x}" y1="${T + 3}" x2="${x}" y2="${B - 3}" stroke="${OUTLINE}" stroke-width="1" opacity="0.22"/>`);
  p.push(`<rect x="${L + 1.5}" y="${T + 1.5}" width="${w - 3}" height="${h - 3}" fill="#000" filter="url(#grain)"/>`);
  p.push(`<rect x="${L + 1.5}" y="${T + 1.5}" width="${w - 3}" height="${h - 3}" fill="#000" filter="url(#mottle)"/>`);
  p.push(`<rect x="${L + 1.5}" y="${B - 60}" width="${w - 3}" height="58" fill="url(#dirt)"/>`);
  p.push(`<rect x="${L + 1.5}" y="${T + 1.5}" width="${w - 3}" height="${shape === 'awning' ? 80 : 34}" fill="url(#eave)"/>`);
  p.push(`<rect x="${L}" y="${B - 26}" width="${w}" height="26" fill="#000" opacity="0.14"/>`);
  p.push(`<line x1="${L}" y1="${B - 26}" x2="${R}" y2="${B - 26}" stroke="${OUTLINE}" stroke-width="2" opacity="0.6"/>`);

  // roofs
  if (shape === 'gable' || thatch) {
    const peak = T - (thatch ? 100 : 86);
    if (thatch) {
      p.push(`<path d="M${L - 26} ${T + 12} Q${cx} ${peak - 16} ${R + 26} ${T + 12} Z" fill="url(#thatch)" ${st}/>`);
      for (let k = 0; k < 16; k++) {
        const u = k / 15;
        p.push(`<path d="M${cx + (u - 0.5) * 30} ${peak + 8} L${L - 26 + u * (w + 52)} ${T + 12}" stroke="#7a5a2c" stroke-width="2" opacity="0.6"/>`);
      }
      let fr = '';
      for (let x = L - 26; x < R + 26; x += 13) fr += `L${x + 6.5} ${T + 26} L${x + 13} ${T + 12} `;
      p.push(`<path d="M${L - 26} ${T + 12} ${fr}Z" fill="#a8844c" ${sw(2)}/>`);
    } else {
      p.push(`<path d="M${L - 24} ${T + 8} L${cx} ${peak} L${R + 24} ${T + 8} Z" fill="url(#roof)" ${st}/>`);
      for (let k = 1; k < 8; k++) {
        const u = k / 8;
        const y = peak + (T + 8 - peak) * u;
        const x0 = cx + (L - 24 - cx) * u, x1 = cx + (R + 24 - cx) * u;
        let sc = `M${x0} ${y}`;
        for (let x = x0; x < x1 - 1; x += 16) sc += ` q8 7 ${Math.min(16, x1 - x)} 0`;
        p.push(`<path d="${sc}" stroke="${OUTLINE}" stroke-width="1.4" fill="none" opacity="0.35"/>`);
        p.push(`<line x1="${x0 + 3}" y1="${y + 2}" x2="${x1 - 3}" y2="${y + 2}" stroke="#ffffff" stroke-width="1" opacity="0.12"/>`);
      }
      p.push(`<path d="M${L - 24} ${T + 8} L${cx} ${peak} L${R + 24} ${T + 8} Z" fill="#000" filter="url(#mottle)" opacity="0.8"/>`);
      // ridge cap and fascia boards
      p.push(`<path d="M${L - 28} ${T + 11} L${cx} ${peak - 4} L${R + 28} ${T + 11}" stroke="${OUTLINE}" stroke-width="7" fill="none" stroke-linejoin="round"/>`);
      p.push(`<path d="M${L - 26} ${T + 9} L${cx} ${peak - 2} L${R + 26} ${T + 9}" stroke="#e9dcc0" stroke-width="3" fill="none" stroke-linejoin="round"/>`);
      // gable vent
      p.push(`<circle cx="${cx}" cy="${T - 26}" r="12" fill="url(#dark)" ${sw(2)}/>`);
    }
  } else if (shape === 'flat') {
    p.push(`<rect x="${L - 14}" y="${T - 22}" width="${w + 28}" height="26" rx="3" fill="url(#roof)" ${st}/>`);
    p.push(`<rect x="${L - 14}" y="${T - 22}" width="${w + 28}" height="6" fill="#fff" opacity="0.2"/>`);
  } else if (shape === 'awning') {
    p.push(`<rect x="${L - 8}" y="${T - 30}" width="${w + 16}" height="32" rx="3" fill="url(#roof)" ${st}/>`);
    const n = 8;
    const aw = (w + 40) / n;
    for (let k = 0; k < n; k++) {
      const x = L - 20 + k * aw;
      const col = k % 2 ? '#fdfefe' : hex(roof);
      p.push(`<path d="M${x} ${T + 4} L${x + aw} ${T + 4} L${x + aw} ${T + 44} Q${x + aw / 2} ${T + 64} ${x} ${T + 44} Z" fill="${col}" ${sw(2)}/>`);
    }
    p.push(`<rect x="${L - 20}" y="${T + 4}" width="${w + 40}" height="10" fill="#000" opacity="0.12"/>`);
  } else {
    // corrugated arch
    p.push(`<path d="M${L - 12} ${T + 14} Q${cx} ${T - 150} ${R + 12} ${T + 14} Z" fill="url(#roof)" ${st}/>`);
    for (let x = L + 4; x < R; x += 14) {
      const u = (x - (L - 12)) / (w + 24);
      const y = T + 14 - 4 * u * (1 - u) * 82;
      p.push(`<line x1="${x}" y1="${y + 3}" x2="${x}" y2="${T + 12}" stroke="${OUTLINE}" stroke-width="1.2" opacity="0.3"/>`);
    }
  }

  // door and windows (the hangar gets big sliding doors)
  if (loc === 'hangar') {
    p.push(`<rect x="${cx - 108}" y="${B - 165}" width="216" height="165" fill="url(#dark)" ${st}/>`);
    for (let x = cx - 108 + 36; x < cx + 108; x += 36) p.push(`<line x1="${x}" y1="${B - 163}" x2="${x}" y2="${B}" stroke="#6b7b8c" stroke-width="2"/>`);
    p.push(`<ellipse cx="${cx}" cy="${B - 46}" rx="66" ry="22" fill="#2e86c1" stroke="${OUTLINE}" stroke-width="2"/><rect x="${cx - 5}" y="${B - 94}" width="10" height="90" fill="#566573"/>`);
  } else {
    p.push(`<rect x="${cx - 31}" y="${B - 96}" width="62" height="96" rx="2" fill="#e9dcc0" ${sw(2.5)}/>`);
    p.push(`<rect x="${cx - 24}" y="${B - 88}" width="48" height="88" rx="2" fill="url(#doorG)" ${sw(2)}/>`);
    p.push(`<rect x="${cx - 24}" y="${B - 88}" width="48" height="10" fill="#000" opacity="0.3"/>`);
    p.push(`<rect x="${cx - 17}" y="${B - 76}" width="34" height="28" rx="2" fill="none" stroke="${OUTLINE}" stroke-width="1.5" opacity="0.6"/><rect x="${cx - 17}" y="${B - 42}" width="34" height="34" rx="2" fill="none" stroke="${OUTLINE}" stroke-width="1.5" opacity="0.6"/>`);
    p.push(`<line x1="${cx - 15}" y1="${B - 75}" x2="${cx - 15}" y2="${B - 50}" stroke="#ffffff" stroke-width="1.5" opacity="0.25"/>`);
    p.push(`<circle cx="${cx + 15}" cy="${B - 44}" r="3.5" fill="#f5b041" stroke="${OUTLINE}" stroke-width="1"/>`);
    p.push(`<rect x="${cx - 36}" y="${B - 6}" width="72" height="6" fill="#8d8170" ${sw(1.5)}/>`);
    const wins = loc === 'fuel' ? [] : w >= 170 ? [L + 20, R - 64] : [L + 18];
    for (const wx of wins) {
      // windows sit below an awning, never on top of it
      const wy = shape === 'awning' ? T + 74 : T + 34;
      const ww = 40, wh = 46;
      // frame with a little pediment and a sill
      p.push(`<rect x="${wx - 5}" y="${wy - 5}" width="${ww + 10}" height="${wh + 10}" rx="2" fill="#f3e6c8" ${sw(2)}/>`);
      p.push(`<path d="M${wx - 8} ${wy - 5} L${wx + ww / 2} ${wy - 15} L${wx + ww + 8} ${wy - 5} Z" fill="#f3e6c8" ${sw(2)}/>`);
      // warm glass with curtains and a glint
      p.push(`<rect x="${wx}" y="${wy}" width="${ww}" height="${wh}" fill="url(#glass)" stroke="${OUTLINE}" stroke-width="2"/>`);
      p.push(`<path d="M${wx} ${wy} L${wx + 13} ${wy} Q${wx + 7} ${wy + 24} ${wx + 11} ${wy + wh} L${wx} ${wy + wh} Z" fill="${hex(t.shutter)}" opacity="0.85"/>`);
      p.push(`<path d="M${wx + ww} ${wy} L${wx + ww - 13} ${wy} Q${wx + ww - 7} ${wy + 24} ${wx + ww - 11} ${wy + wh} L${wx + ww} ${wy + wh} Z" fill="${hex(t.shutter)}" opacity="0.85"/>`);
      p.push(`<line x1="${wx + ww / 2}" y1="${wy}" x2="${wx + ww / 2}" y2="${wy + wh}" stroke="${OUTLINE}" stroke-width="1.5"/><line x1="${wx}" y1="${wy + wh / 2}" x2="${wx + ww}" y2="${wy + wh / 2}" stroke="${OUTLINE}" stroke-width="1.5"/>`);
      p.push(`<path d="M${wx + 4} ${wy + 18} L${wx + 16} ${wy + 4}" stroke="#ffffff" stroke-width="3" opacity="0.55" stroke-linecap="round"/>`);
      p.push(`<rect x="${wx - 8}" y="${wy + wh + 4}" width="${ww + 16}" height="6" rx="1" fill="#e9d8b4" ${sw(1.5)}/>`);
    }
  }

  // little props that say what each place is
  if (loc === 'fuel') {
    for (const k of [0, 1]) {
      const px = R + 12 + k * 40;
      if (px + 34 > SW) break;
      p.push(`<rect x="${px}" y="${B - 96}" width="30" height="96" rx="7" fill="#c0392b" ${sw(2.5)}/><circle cx="${px + 15}" cy="${B - 72}" r="9" fill="#fdfefe" stroke="${OUTLINE}" stroke-width="2"/><rect x="${px + 3}" y="${B - 110}" width="24" height="16" rx="3" fill="#f4d03f" ${sw(2)}/>`);
    }
    for (const [dx, dy] of [[-62, 0], [-32, 0], [-47, -36]]) p.push(`<rect x="${L + dx}" y="${B - 36 + dy}" width="28" height="36" rx="4" fill="#1f618d" ${sw(2)}/><line x1="${L + dx}" y1="${B - 24 + dy}" x2="${L + dx + 28}" y2="${B - 24 + dy}" stroke="${OUTLINE}" stroke-width="1.5"/>`);
  }
  if (loc === 'market') {
    for (let k = 0; k < 3; k++) {
      const x = L + 18 + k * 46;
      p.push(`<rect x="${x}" y="${B - 34}" width="40" height="34" fill="#a1785a" ${sw(2)}/>`);
      const fruit = ['#f4d03f', '#e67e22', '#27ae60'][k];
      for (let f = 0; f < 3; f++) p.push(`<circle cx="${x + 9 + f * 11}" cy="${B - 38}" r="7" fill="${fruit}" stroke="${OUTLINE}" stroke-width="1.5"/>`);
    }
  }
  if (loc === 'tavern') {
    for (const lx of [L + 10, R - 10]) p.push(`<line x1="${lx}" y1="${T + 4}" x2="${lx}" y2="${T + 24}" stroke="${OUTLINE}" stroke-width="2"/><circle cx="${lx}" cy="${T + 34}" r="20" fill="#ffd27a" opacity="0.35"/><rect x="${lx - 8}" y="${T + 24}" width="16" height="20" rx="4" fill="#f5b041" ${sw(2)}/>`);
    if (R + 46 < SW) p.push(`<rect x="${R + 8}" y="${B - 48}" width="38" height="48" rx="9" fill="#7b3f1d" ${sw(2.5)}/><line x1="${R + 8}" y1="${B - 34}" x2="${R + 46}" y2="${B - 34}" stroke="${OUTLINE}" stroke-width="2"/><line x1="${R + 8}" y1="${B - 14}" x2="${R + 46}" y2="${B - 14}" stroke="${OUTLINE}" stroke-width="2"/>`);
  }
  if (loc === 'repairs') {
    const gx = R - 40, gy = T + h * 0.55;
    let teeth = '';
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      teeth += `<rect x="${gx + Math.cos(a) * 24 - 5}" y="${gy + Math.sin(a) * 24 - 5}" width="10" height="10" fill="#95a5a6" ${sw(1.5)} transform="rotate(${(a * 180) / Math.PI} ${gx + Math.cos(a) * 24} ${gy + Math.sin(a) * 24})"/>`;
    }
    p.push(teeth + `<circle cx="${gx}" cy="${gy}" r="22" fill="#95a5a6" ${sw(2)}/><circle cx="${gx}" cy="${gy}" r="8" fill="${hex(wall)}" ${sw(2)}/>`);
  }
  if (loc === 'office') {
    p.push(`<rect x="${cx + 66}" y="${T - 110}" width="6" height="96" fill="#5d4037" stroke="${OUTLINE}" stroke-width="1.5"/><path d="M${cx + 72} ${T - 108} Q${cx + 98} ${T - 100} ${cx + 124} ${T - 94} Q${cx + 98} ${T - 86} ${cx + 72} ${T - 76} Z" fill="${hex(t.flag)}" stroke="${OUTLINE}" stroke-width="2"/>`);
    p.push(`<circle cx="${cx}" cy="${T + h * 0.62}" r="0" />`);
  }
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${SW}" height="${SH}" viewBox="0 0 ${SW} ${SH}">${p.join('')}</svg>`, width: SW, height: SH };
}

/** A coconut palm with a curved trunk and drooping fronds. lean: 1 bends right, -1 bends left. */
export function palmSvg(lean: number) {
  const SW = 360, SH = 340;
  const bx = 180 - lean * 30, by = SH;
  const tx = bx + lean * 55, ty = 70;
  const p: string[] = [];
  p.push(`<defs><linearGradient id="trunk" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#a1887f"/><stop offset="1" stop-color="#5d4037"/></linearGradient>
    <linearGradient id="frond" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3fae5a"/><stop offset="1" stop-color="#1b6b35"/></linearGradient></defs>`);
  // trunk: tapering curve with ring marks
  const c1x = bx + lean * 5, c1y = by - 140, c2x = tx - lean * 8, c2y = ty + 90;
  p.push(`<path d="M${bx - 11} ${by} C${c1x - 11} ${c1y} ${c2x - 6} ${c2y} ${tx - 5} ${ty} L${tx + 5} ${ty} C${c2x + 6} ${c2y} ${c1x + 11} ${c1y} ${bx + 11} ${by} Z" fill="url(#trunk)" stroke="${OUTLINE}" stroke-width="2.5"/>`);
  for (let k = 1; k < 12; k++) {
    const u = k / 12;
    const x = (1 - u) ** 3 * bx + 3 * (1 - u) ** 2 * u * c1x + 3 * (1 - u) * u * u * c2x + u ** 3 * tx;
    const y = (1 - u) ** 3 * by + 3 * (1 - u) ** 2 * u * c1y + 3 * (1 - u) * u * u * c2y + u ** 3 * ty;
    const hw = 11 - u * 6;
    p.push(`<path d="M${x - hw} ${y} q${hw} 5 ${hw * 2} 0" stroke="${OUTLINE}" stroke-width="1.5" fill="none" opacity="0.5"/>`);
  }
  // fronds: each a leaf shape bending under its own weight
  const angles = [-170, -140, -110, -70, -40, -10, 15, 200];
  for (const deg of angles) {
    const a = (deg * Math.PI) / 180;
    const len = 130 + ((deg * 7) % 20);
    const right = Math.cos(a) >= 0 ? 1 : -1;
    const ex = tx + Math.cos(a) * len, ey = ty + Math.sin(a) * len * 0.6 + 70;
    const mx = tx + Math.cos(a) * len * 0.55, my = ty + Math.sin(a) * len * 0.5 - 18;
    const nx = -(ey - ty), ny = ex - tx;
    const nl = Math.hypot(nx, ny) || 1;
    const wdt = 16;
    const ox = (nx / nl) * wdt, oy = (ny / nl) * wdt;
    p.push(`<path d="M${tx} ${ty} Q${mx + ox} ${my + oy} ${ex} ${ey} Q${mx - ox} ${my - oy} ${tx} ${ty} Z" fill="url(#frond)" stroke="${OUTLINE}" stroke-width="2"/>`);
    // leaflet notches along the frond
    for (let k = 1; k < 7; k++) {
      const u = k / 7;
      const qx = (1 - u) ** 2 * tx + 2 * (1 - u) * u * mx + u * u * ex;
      const qy = (1 - u) ** 2 * ty + 2 * (1 - u) * u * my + u * u * ey;
      p.push(`<path d="M${qx} ${qy} l${right * 6} ${14 - u * 4}" stroke="#14532a" stroke-width="2" opacity="0.6"/>`);
    }
    p.push(`<path d="M${tx} ${ty} Q${mx} ${my} ${ex} ${ey}" stroke="#14532a" stroke-width="2" fill="none" opacity="0.7"/>`);
  }
  for (const [dx, dy] of [[-9, 10], [8, 12], [0, 20]]) p.push(`<circle cx="${tx + dx}" cy="${ty + dy}" r="10" fill="#6e4b2a" stroke="${OUTLINE}" stroke-width="2"/>`);
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${SW}" height="${SH}" viewBox="0 0 ${SW} ${SH}">${p.join('')}</svg>`, width: SW, height: SH, baseX: bx };
}
