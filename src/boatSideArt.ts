// Side views of the boats that visit the docks, drawn as SVG in the same style as the planes:
// curved hulls, soft gradient shading, plank lines, curved sails with seams, and thin rigging.
// Bow points right. The returned waterY is the waterline in the drawing.

const OUT = '#2b2118';
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
function shade(n: number, amt: number) {
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt > 0 ? c + (255 - c) * amt : c * (1 + amt))));
  return '#' + [f(r), f(g), f(b)].map((c) => c.toString(16).padStart(2, '0')).join('');
}

export type BoatKind = 'schooner' | 'steamer' | 'trawler' | 'outrigger' | 'ketch';
export interface BoatArt { svg: string; width: number; height: number; waterY: number }

const W = 460, H = 330, WL = 270; // canvas and waterline

function defs(hullCol: number, sailCol: number) {
  return `<defs>
    <linearGradient id="bh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(hullCol, 0.3)}"/><stop offset="0.35" stop-color="${hex(hullCol)}"/><stop offset="1" stop-color="${shade(hullCol, -0.45)}"/></linearGradient>
    <linearGradient id="bs" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${shade(sailCol, -0.18)}"/><stop offset="0.55" stop-color="${hex(sailCol)}"/><stop offset="1" stop-color="${shade(sailCol, 0.25)}"/></linearGradient>
    <linearGradient id="wood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a6243"/><stop offset="0.5" stop-color="#6d4c33"/><stop offset="1" stop-color="#4a3322"/></linearGradient>
    <linearGradient id="paintW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d9d4c7"/></linearGradient>
    <linearGradient id="glassB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d6eefa"/><stop offset="1" stop-color="#2f5770"/></linearGradient>
    <linearGradient id="funnel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#f0873a"/><stop offset="0.5" stop-color="#d35400"/><stop offset="1" stop-color="#8e3a00"/></linearGradient>
    <radialGradient id="smoke"><stop offset="0" stop-color="#cfd6da" stop-opacity="0.75"/><stop offset="1" stop-color="#cfd6da" stop-opacity="0"/></radialGradient>
    <filter id="bgrain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.02 0.7" numOctaves="2" seed="3" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.22 0"/>
      <feComposite in2="SourceGraphic" operator="in"/>
    </filter>
  </defs>`;
}

/** A curved hull from stern (x0) to bow (x1). deck = sheer height at the middle. */
function hull(x0: number, x1: number, deck: number, col: number, stripe: number, boot = '#8e2b1f') {
  const sternY = deck - 4, bowY = deck - 18, keel = WL + 16;
  const d = `M${x0} ${sternY} Q${(x0 + x1) / 2} ${deck + 10} ${x1} ${bowY} C${x1 - 6} ${bowY + 34} ${x1 - 30} ${keel} ${x1 - 80} ${keel} L${x0 + 34} ${keel} Q${x0 + 6} ${keel - 4} ${x0 + 2} ${sternY} Z`;
  const p: string[] = [];
  p.push(`<path d="${d}" fill="url(#bh)" stroke="${OUT}" stroke-width="3" stroke-linejoin="round"/>`);
  p.push(`<path d="${d}" fill="#000" filter="url(#bgrain)"/>`);
  // plank lines following the sheer
  for (let k = 1; k <= 3; k++) {
    const o = k * 12;
    p.push(`<path d="M${x0 + 4} ${sternY + o} Q${(x0 + x1) / 2} ${deck + 10 + o} ${x1 - 8 - k * 6} ${bowY + o + 2}" stroke="${OUT}" stroke-width="1" fill="none" opacity="0.28"/>`);
  }
  // boot top (anti-fouling) just above the waterline
  p.push(`<path d="M${x0 + 8} ${WL - 4} L${x1 - 38} ${WL - 4} Q${x1 - 30} ${WL + 4} ${x1 - 50} ${WL + 10} L${x0 + 20} ${WL + 10} Z" fill="${boot}" opacity="0.9"/>`);
  // rubbing strake / painted stripe and a top highlight
  p.push(`<path d="M${x0 + 2} ${sternY + 6} Q${(x0 + x1) / 2} ${deck + 16} ${x1 - 3} ${bowY + 6}" stroke="${hex(stripe)}" stroke-width="6" fill="none"/>`);
  p.push(`<path d="M${x0 + 6} ${sternY + 1} Q${(x0 + x1) / 2} ${deck + 6} ${x1 - 6} ${bowY + 1}" stroke="#ffffff" stroke-width="2" fill="none" opacity="0.35"/>`);
  // bulwark rail
  p.push(`<path d="M${x0} ${sternY - 6} Q${(x0 + x1) / 2} ${deck + 2} ${x1 + 2} ${bowY - 6}" stroke="${OUT}" stroke-width="3" fill="none"/>`);
  return p.join('');
}

function mast(x: number, top: number, base: number) {
  return `<path d="M${x - 4} ${base} L${x - 2.5} ${top} L${x + 2.5} ${top} L${x + 4} ${base} Z" fill="url(#wood)" stroke="${OUT}" stroke-width="2"/>`;
}

/** A gaff or bermuda sail with a curved leech and seam lines. */
function sail(x: number, top: number, foot: number, w: number) {
  const d = `M${x + 4} ${top} Q${x + w * 0.55} ${top + (foot - top) * 0.35} ${x + w} ${foot} L${x + 4} ${foot} Z`;
  const seams = [0.25, 0.5, 0.75].map((u) => {
    const y = top + (foot - top) * u;
    return `<line x1="${x + 5}" y1="${y}" x2="${x + 4 + w * Math.pow(u, 0.8)}" y2="${y + 6}" stroke="${OUT}" stroke-width="1" opacity="0.25"/>`;
  }).join('');
  return `<path d="${d}" fill="url(#bs)" stroke="${OUT}" stroke-width="2.5" stroke-linejoin="round"/>${seams}<line x1="${x}" y1="${foot}" x2="${x + w + 6}" y2="${foot}" stroke="${OUT}" stroke-width="4" stroke-linecap="round"/>`;
}

function jib(mx: number, top: number, bowX: number, foot: number) {
  return `<path d="M${mx + 4} ${top + 6} Q${(mx + bowX) / 2 + 18} ${(top + foot) / 2} ${bowX} ${foot} L${mx + 8} ${foot - 4} Z" fill="url(#bs)" stroke="${OUT}" stroke-width="2.5" stroke-linejoin="round"/>`;
}

const line = (x1: number, y1: number, x2: number, y2: number, op = 0.7) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${OUT}" stroke-width="1.3" opacity="${op}"/>`;

export function boatSideSvg(kind: BoatKind): BoatArt {
  const p: string[] = [];
  if (kind === 'schooner') {
    p.push(defs(0x1b2631, 0xf6efdc));
    p.push(mast(170, 36, 215), mast(270, 14, 210));
    p.push(sail(170, 50, 196, 92), sail(270, 26, 192, 104));
    p.push(jib(270, 22, 420, 196));
    p.push(line(270, 14, 440, 200), line(170, 36, 270, 20), line(170, 36, 60, 210, 0.5));
    p.push(`<path d="M270 14 l26 6 l-26 6 Z" fill="#c0392b" stroke="${OUT}" stroke-width="1.5"/>`);
    p.push(hull(50, 420, 214, 0x1b2631, 0xc9a227));
    p.push(`<line x1="418" y1="198" x2="446" y2="190" stroke="${OUT}" stroke-width="4" stroke-linecap="round"/>`); // bowsprit
  } else if (kind === 'steamer') {
    p.push(defs(0x2c3e50, 0xf6efdc));
    p.push(mast(110, 60, 200));
    for (let k = 0; k < 4; k++) p.push(`<circle cx="${262 - k * 34}" cy="${40 - k * 10}" r="${16 + k * 8}" fill="url(#smoke)"/>`);
    p.push(`<path d="M244 58 L247 150 L285 150 L288 58 Z" fill="url(#funnel)" stroke="${OUT}" stroke-width="3"/><rect x="243" y="56" width="46" height="12" fill="#1b2631" stroke="${OUT}" stroke-width="2"/><rect x="246" y="90" width="40" height="8" fill="#fdfefe" opacity="0.8"/>`);
    p.push(`<rect x="160" y="150" width="200" height="54" rx="4" fill="url(#paintW)" stroke="${OUT}" stroke-width="3"/>`);
    p.push(`<rect x="220" y="124" width="100" height="28" rx="3" fill="url(#paintW)" stroke="${OUT}" stroke-width="3"/><rect x="230" y="130" width="80" height="12" fill="url(#glassB)" stroke="${OUT}" stroke-width="1.5"/>`);
    for (let k = 0; k < 7; k++) p.push(`<circle cx="${176 + k * 27}" cy="${176}" r="7" fill="url(#glassB)" stroke="${OUT}" stroke-width="2"/>`);
    p.push(`<rect x="160" y="150" width="200" height="6" fill="#ffffff" opacity="0.5"/>`);
    p.push(line(110, 60, 250, 96), line(110, 60, 40, 210, 0.5));
    p.push(hull(36, 430, 212, 0x2c3e50, 0xc0392b));
  } else if (kind === 'trawler') {
    p.push(defs(0xeee5d0, 0xf6efdc));
    p.push(mast(170, 50, 215));
    // boom with hanging nets and floats
    p.push(`<line x1="170" y1="62" x2="70" y2="186" stroke="${OUT}" stroke-width="4" stroke-linecap="round"/>`);
    let net = '';
    for (let k = 0; k < 9; k++) net += `<path d="M${78 + k * 9} ${176 - k * 12} Q${84 + k * 9} ${196} ${80 + k * 9} ${214}" stroke="#4d5d6a" stroke-width="1.4" fill="none" opacity="0.8"/>`;
    for (let k = 0; k < 5; k++) net += `<line x1="74" y1="${190 - k * 12}" x2="${150}" y2="${110 - k * 8}" stroke="#4d5d6a" stroke-width="1.2" opacity="0.6"/>`;
    p.push(net, `<circle cx="96" cy="200" r="7" fill="#e67e22" stroke="${OUT}" stroke-width="1.5"/><circle cx="112" cy="204" r="7" fill="#e67e22" stroke="${OUT}" stroke-width="1.5"/>`);
    p.push(line(170, 50, 310, 140));
    p.push(`<rect x="240" y="138" width="86" height="68" rx="4" fill="url(#paintW)" stroke="${OUT}" stroke-width="3"/><rect x="232" y="128" width="102" height="14" rx="3" fill="#b03a2e" stroke="${OUT}" stroke-width="2.5"/>`);
    p.push(`<rect x="252" y="150" width="26" height="20" fill="url(#glassB)" stroke="${OUT}" stroke-width="2"/><rect x="288" y="150" width="26" height="20" fill="url(#glassB)" stroke="${OUT}" stroke-width="2"/>`);
    p.push(hull(56, 400, 216, 0xeee5d0, 0x1f618d, '#1f3b4d'));
  } else if (kind === 'outrigger') {
    p.push(defs(0x8d5a3b, 0xe59866));
    // crab-claw sail on a raked spar
    p.push(`<path d="M220 206 Q120 120 110 40 Q170 60 200 54 Q250 130 320 150 Z" fill="url(#bs)" stroke="${OUT}" stroke-width="2.5" stroke-linejoin="round"/>`);
    for (const u of [0.3, 0.55, 0.8]) p.push(`<path d="M${220 - 100 * u} ${206 - 150 * u} Q${200 - 40 * u} ${150 - 40 * u} ${210 + 110 * (1 - u)} ${80 + 70 * u}" stroke="${OUT}" stroke-width="1" fill="none" opacity="0.3"/>`);
    p.push(`<line x1="220" y1="206" x2="104" y2="34" stroke="${OUT}" stroke-width="4" stroke-linecap="round"/><line x1="320" y1="150" x2="196" y2="50" stroke="${OUT}" stroke-width="3" stroke-linecap="round"/>`);
    // canoe hull: long, low, upswept ends
    const d = `M80 226 Q60 214 66 202 Q240 236 404 200 Q412 212 396 228 Q240 262 80 246 Z`;
    p.push(`<path d="${d}" fill="url(#bh)" stroke="${OUT}" stroke-width="3"/><path d="${d}" fill="#000" filter="url(#bgrain)"/>`);
    p.push(`<path d="M74 214 Q240 246 400 212" stroke="#c9a227" stroke-width="5" fill="none"/>`);
    // outrigger float and booms
    p.push(`<line x1="170" y1="226" x2="190" y2="262" stroke="${OUT}" stroke-width="4"/><line x1="290" y1="224" x2="276" y2="262" stroke="${OUT}" stroke-width="4"/>`);
    p.push(`<ellipse cx="236" cy="266" rx="96" ry="9" fill="#a1785a" stroke="${OUT}" stroke-width="2.5"/>`);
  } else {
    p.push(defs(0x7b3f1d, 0xd7b98e));
    p.push(mast(250, 24, 210), mast(150, 80, 212));
    p.push(sail(250, 36, 192, 100), sail(150, 92, 196, 66));
    p.push(jib(250, 30, 410, 196));
    p.push(line(250, 24, 432, 200), line(250, 24, 150, 84), line(150, 80, 66, 212, 0.5));
    p.push(hull(60, 410, 214, 0x7b3f1d, 0xf0e6d2));
    p.push(`<line x1="408" y1="198" x2="436" y2="192" stroke="${OUT}" stroke-width="4" stroke-linecap="round"/>`);
  }
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${p.join('')}</svg>`, width: W, height: H, waterY: WL };
}
