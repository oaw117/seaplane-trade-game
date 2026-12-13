// Side-view artwork for each aircraft as SVG: curved hulls, soft gradient shading, panel lines,
// rivets and a light weathering texture. Nose points right. Colours come from the paint scheme.

const OUT = '#26313b';
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
function shade(n: number, amt: number) {
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt > 0 ? c + (255 - c) * amt : c * (1 + amt))));
  return '#' + [f(r), f(g), f(b)].map((c) => c.toString(16).padStart(2, '0')).join('');
}

export interface SideArt { svg: string; width: number; height: number; waterY: number }

function defs(body: number, wing: number) {
  return `<defs>
    <linearGradient id="hull" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${shade(body, 0.35)}"/><stop offset="0.25" stop-color="${shade(body, 0.12)}"/>
      <stop offset="0.6" stop-color="${hex(body)}"/><stop offset="1" stop-color="${shade(body, -0.35)}"/></linearGradient>
    <linearGradient id="belly" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4efe4"/><stop offset="1" stop-color="#b9b2a3"/></linearGradient>
    <linearGradient id="wingG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(wing, 0.4)}"/><stop offset="0.5" stop-color="${hex(wing)}"/><stop offset="1" stop-color="${shade(wing, -0.35)}"/></linearGradient>
    <linearGradient id="metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d5dbdf"/><stop offset="0.45" stop-color="#9aa4ab"/><stop offset="1" stop-color="#5b656c"/></linearGradient>
    <linearGradient id="glassG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d6eefa"/><stop offset="0.5" stop-color="#5d8aa8"/><stop offset="1" stop-color="#1f3b4d"/></linearGradient>
    <radialGradient id="prop"><stop offset="0" stop-color="#5b656c" stop-opacity="0.55"/><stop offset="1" stop-color="#5b656c" stop-opacity="0.05"/></radialGradient>
    <filter id="grain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.16 0"/>
      <feComposite in2="SourceGraphic" operator="in"/>
    </filter>
    <filter id="soft"><feGaussianBlur stdDeviation="1.2"/></filter>
  </defs>`;
}

const rivets = (pts: [number, number][]) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.9" fill="${OUT}" opacity="0.45"/>`).join('');
function rivetLine(x1: number, y1: number, x2: number, y2: number, step = 7) {
  const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / step));
  const pts: [number, number][] = [];
  for (let k = 0; k <= n; k++) pts.push([x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n]);
  return rivets(pts);
}

/** A radial engine seen from the side: nacelle, cowling ring, spinner and a blurred propeller. */
function engine(x: number, y: number, len: number, r: number) {
  return `<path d="M${x - len} ${y} C${x - len * 0.7} ${y - r * 1.05} ${x - 10} ${y - r} ${x} ${y - r * 0.92} L${x} ${y + r * 0.92} C${x - 10} ${y + r} ${x - len * 0.7} ${y + r * 1.05} ${x - len} ${y} Z" fill="url(#metal)" stroke="${OUT}" stroke-width="1.6"/>
    <rect x="${x - 4}" y="${y - r}" width="12" height="${r * 2}" rx="4" fill="url(#metal)" stroke="${OUT}" stroke-width="1.6"/>
    ${[0.35, 0.6].map((u) => `<line x1="${x - len * u}" y1="${y - r * 0.85}" x2="${x - len * u}" y2="${y + r * 0.85}" stroke="${OUT}" stroke-width="0.8" opacity="0.5"/>`).join('')}
    <path d="M${x - len * 0.75} ${y - r * 0.45} q${len * 0.3} -4 ${len * 0.6} -2" stroke="#ffffff" stroke-width="2" opacity="0.45" fill="none"/>
    <ellipse cx="${x + 14}" cy="${y}" rx="6" ry="${r * 2.3}" fill="url(#prop)"/>
    <path d="M${x + 8} ${y - 6} Q${x + 24} ${y} ${x + 8} ${y + 6} Z" fill="#3d454b" stroke="${OUT}" stroke-width="1.2"/>`;
}

function wrap(w: number, h: number, waterY: number, inner: string, body: number, wing: number): SideArt {
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs(body, wing)}${inner}</svg>`, width: w, height: h, waterY };
}

/** Twin-engine parasol-wing patrol flying boat. */
function pelican(body: number, wing: number, trim: number) {
  const hull = 'M30 92 C70 104 140 116 210 118 C290 120 360 116 430 118 C470 120 498 138 510 162 C512 172 500 186 480 194 L320 200 L306 190 L190 186 C140 168 80 140 40 112 Z';
  return wrap(540, 240, 182, `
    <!-- far wingtip float and its struts, behind the hull -->
    <line x1="352" y1="70" x2="356" y2="168" stroke="${OUT}" stroke-width="3"/><line x1="330" y1="70" x2="350" y2="166" stroke="${OUT}" stroke-width="2.5"/>
    <path d="M318 166 C340 160 380 160 404 168 C396 178 340 180 322 176 Z" fill="url(#hull)" stroke="${OUT}" stroke-width="1.5"/>
    <!-- tall fin and rudder with trim stripes -->
    <path d="M28 96 C34 60 48 20 70 8 C88 2 104 10 108 26 L118 100 Z" fill="url(#hull)" stroke="${OUT}" stroke-width="2"/>
    <path d="M70 8 C88 2 104 10 108 26 L116 92 L84 94 C80 60 76 30 70 8 Z" fill="${hex(trim)}" opacity="0.85"/>
    ${[22, 40, 58, 76].map((y) => `<path d="M${72 + y * 0.06} ${y} L${108 + y * 0.1} ${y}" stroke="#f4efe4" stroke-width="5" opacity="0.8"/>`).join('')}
    <line x1="84" y1="12" x2="86" y2="94" stroke="${OUT}" stroke-width="1" opacity="0.6"/>
    <!-- tailplane -->
    <path d="M30 70 C60 64 120 64 150 70 C120 76 60 76 30 70 Z" fill="url(#wingG)" stroke="${OUT}" stroke-width="1.5"/>
    <!-- hull: paint above, pale bottom below the chine -->
    <path d="${hull}" fill="url(#hull)" stroke="${OUT}" stroke-width="2.2"/>
    <clipPath id="hc"><path d="${hull}"/></clipPath>
    <g clip-path="url(#hc)">
      <path d="M40 130 C140 170 260 172 330 174 L520 176 L520 240 L0 240 Z" fill="url(#belly)"/>
      <rect width="540" height="240" filter="url(#grain)"/>
      ${[120, 170, 220, 270, 320, 370, 420].map((x) => `<line x1="${x}" y1="100" x2="${x - 4}" y2="200" stroke="${OUT}" stroke-width="0.8" opacity="0.35"/>`).join('')}
      <path d="M60 112 C160 140 300 146 500 150" stroke="${OUT}" stroke-width="0.8" opacity="0.35" fill="none"/>
      <path d="M80 104 C180 124 300 126 470 128" stroke="#ffffff" stroke-width="3" opacity="0.35" fill="none"/>
    </g>
    ${rivetLine(120, 104, 116, 190)}${rivetLine(270, 120, 266, 190)}${rivetLine(420, 120, 416, 192)}${rivetLine(70, 114, 500, 152, 9)}
    <!-- hull step and chine line -->
    <path d="M190 186 L306 190 L320 200" stroke="${OUT}" stroke-width="1.6" fill="none"/>
    <!-- waist blister -->
    <ellipse cx="236" cy="120" rx="34" ry="22" fill="url(#glassG)" stroke="${OUT}" stroke-width="2"/>
    <path d="M206 120 Q236 100 266 120 M236 98 L236 142 M214 108 L214 134 M258 108 L258 134" stroke="${OUT}" stroke-width="1.2" fill="none" opacity="0.8"/>
    <path d="M214 110 q12 -8 26 -8" stroke="#ffffff" stroke-width="2" opacity="0.6" fill="none"/>
    <!-- portholes and door -->
    ${[300, 322, 344].map((x) => `<circle cx="${x}" cy="136" r="4.5" fill="url(#glassG)" stroke="${OUT}" stroke-width="1.2"/>`).join('')}
    <rect x="372" y="132" width="20" height="30" rx="3" fill="none" stroke="${OUT}" stroke-width="1.2" opacity="0.7"/>
    <!-- cockpit glazing on the nose -->
    <path d="M430 120 L470 122 C482 128 490 136 494 142 L440 140 Z" fill="url(#glassG)" stroke="${OUT}" stroke-width="1.8"/>
    <path d="M452 121 L454 141 M472 124 L474 141" stroke="${OUT}" stroke-width="1.2"/>
    <circle cx="502" cy="160" r="5" fill="url(#glassG)" stroke="${OUT}" stroke-width="1.2"/>
    <!-- pylon up to the wing, with struts -->
    <path d="M262 118 C268 90 280 72 300 64 L360 62 C350 80 344 100 340 118 Z" fill="url(#hull)" stroke="${OUT}" stroke-width="2"/>
    <line x1="300" y1="118" x2="318" y2="64" stroke="${OUT}" stroke-width="1" opacity="0.4"/>
    <line x1="240" y1="118" x2="290" y2="66" stroke="${OUT}" stroke-width="3"/><line x1="380" y1="118" x2="350" y2="66" stroke="${OUT}" stroke-width="3"/>
    <!-- the wing seen edge-on: an airfoil, with the engine slung under its leading edge -->
    <path d="M230 58 C250 44 300 40 350 44 C390 46 420 52 432 58 C410 64 300 66 230 58 Z" fill="url(#wingG)" stroke="${OUT}" stroke-width="2"/>
    <path d="M250 52 Q320 44 400 50" stroke="#ffffff" stroke-width="2" opacity="0.5" fill="none"/>
    ${engine(452, 44, 110, 17)}
    <!-- radio wire from fin to pylon -->
    <line x1="72" y1="10" x2="300" y2="50" stroke="${OUT}" stroke-width="0.8" opacity="0.6"/>
  `, body, wing);
}

/** Single-engine high-wing float plane. */
function gull(body: number, wing: number, trim: number) {
  const fus = 'M40 88 C80 84 150 80 230 78 C270 77 300 80 318 90 C322 100 316 110 300 114 C240 120 140 118 60 104 Z';
  return wrap(380, 210, 176, `
    <!-- floats on struts -->
    <line x1="140" y1="112" x2="128" y2="160" stroke="${OUT}" stroke-width="3.5"/><line x1="240" y1="114" x2="252" y2="160" stroke="${OUT}" stroke-width="3.5"/>
    <line x1="140" y1="112" x2="252" y2="160" stroke="${OUT}" stroke-width="1.6" opacity="0.7"/>
    <path d="M70 160 L300 158 C330 160 348 166 352 172 C330 182 300 184 270 184 L230 184 L222 178 L90 176 C76 172 70 166 70 160 Z" fill="url(#belly)" stroke="${OUT}" stroke-width="2"/>
    <path d="M90 166 L330 166" stroke="${OUT}" stroke-width="0.8" opacity="0.4"/>
    ${rivetLine(96, 163, 320, 163, 9)}
    <!-- fin and tailplane -->
    <path d="M36 90 C40 66 52 40 70 32 C84 28 92 36 94 46 L100 86 Z" fill="url(#hull)" stroke="${OUT}" stroke-width="2"/>
    <path d="M70 32 C84 28 92 36 94 46 L99 84 L78 86 C76 64 74 46 70 32 Z" fill="${hex(trim)}" opacity="0.85"/>
    <path d="M24 86 C50 80 100 80 124 86 C100 92 50 92 24 86 Z" fill="url(#wingG)" stroke="${OUT}" stroke-width="1.5"/>
    <!-- fuselage -->
    <path d="${fus}" fill="url(#hull)" stroke="${OUT}" stroke-width="2.2"/>
    <clipPath id="fc"><path d="${fus}"/></clipPath>
    <g clip-path="url(#fc)">
      <rect width="380" height="210" filter="url(#grain)"/>
      <path d="M40 98 C120 104 220 106 320 100" stroke="#f4efe4" stroke-width="5" opacity="0.85" fill="none"/>
      ${[110, 160, 210, 260].map((x) => `<line x1="${x}" y1="76" x2="${x - 2}" y2="122" stroke="${OUT}" stroke-width="0.8" opacity="0.35"/>`).join('')}
      <path d="M70 88 C150 82 230 80 300 84" stroke="#ffffff" stroke-width="2.5" opacity="0.4" fill="none"/>
    </g>
    ${rivetLine(110, 80, 108, 118)}${rivetLine(210, 79, 208, 117)}
    <!-- cabin windows -->
    <path d="M196 80 L262 78 C272 80 280 86 284 92 L196 94 Z" fill="url(#glassG)" stroke="${OUT}" stroke-width="1.6"/>
    <path d="M226 79 L226 94 M254 79 L256 93" stroke="${OUT}" stroke-width="1.2"/>
    <!-- high wing on struts -->
    <line x1="200" y1="112" x2="168" y2="62" stroke="${OUT}" stroke-width="3"/><line x1="216" y1="112" x2="246" y2="62" stroke="${OUT}" stroke-width="2.5"/>
    <path d="M150 62 C164 50 210 46 250 48 C276 50 292 56 296 62 C276 68 200 70 150 62 Z" fill="url(#wingG)" stroke="${OUT}" stroke-width="2"/>
    <path d="M168 56 Q220 48 280 54" stroke="#ffffff" stroke-width="2" opacity="0.5" fill="none"/>
    ${engine(330, 96, 26, 18)}
  `, body, wing);
}

/** Big four-engine flying boat. */
function clipper(body: number, wing: number, trim: number) {
  const hull = 'M30 100 C80 112 160 118 240 118 C330 118 420 112 500 116 C540 118 568 134 580 160 C584 176 570 196 546 204 L360 212 L344 200 L210 196 C150 178 80 148 40 120 Z';
  return wrap(610, 250, 192, `
    <!-- three fins: the far ones show as outlines behind -->
    <path d="M44 96 C50 62 62 28 82 16 C96 10 110 18 112 32 L120 100 Z" fill="${shade(body, -0.25)}" stroke="${OUT}" stroke-width="1.5" transform="translate(30 4)"/>
    <path d="M26 100 C32 62 46 24 68 12 C86 6 100 14 104 30 L114 104 Z" fill="url(#hull)" stroke="${OUT}" stroke-width="2"/>
    <path d="M68 12 C86 6 100 14 104 30 L112 96 L82 98 C78 62 74 34 68 12 Z" fill="${hex(trim)}" opacity="0.85"/>
    <path d="M20 80 C60 72 150 72 190 80 C150 88 60 88 20 80 Z" fill="url(#wingG)" stroke="${OUT}" stroke-width="1.5"/>
    <!-- hull -->
    <path d="${hull}" fill="url(#hull)" stroke="${OUT}" stroke-width="2.4"/>
    <clipPath id="cc"><path d="${hull}"/></clipPath>
    <g clip-path="url(#cc)">
      <path d="M40 140 C160 180 300 184 360 186 L600 186 L600 250 L0 250 Z" fill="url(#belly)"/>
      <rect width="610" height="250" filter="url(#grain)"/>
      ${[130, 190, 250, 310, 370, 430, 490].map((x) => `<line x1="${x}" y1="100" x2="${x - 4}" y2="212" stroke="${OUT}" stroke-width="0.8" opacity="0.35"/>`).join('')}
      <path d="M70 116 C200 138 400 140 570 146" stroke="${hex(trim)}" stroke-width="6" opacity="0.9" fill="none"/>
      <path d="M90 112 C200 126 380 126 540 128" stroke="#ffffff" stroke-width="3" opacity="0.35" fill="none"/>
    </g>
    ${rivetLine(130, 104, 126, 200)}${rivetLine(310, 118, 306, 200)}${rivetLine(490, 116, 486, 204)}
    <!-- passenger windows -->
    ${[200, 230, 260, 290, 320, 350, 380, 410, 440].map((x) => `<rect x="${x}" y="128" width="14" height="10" rx="3" fill="url(#glassG)" stroke="${OUT}" stroke-width="1"/>`).join('')}
    <path d="M206 196 L344 200 L360 212" stroke="${OUT}" stroke-width="1.6" fill="none"/>
    <!-- sponson -->
    <path d="M300 168 C340 160 410 160 440 168 C420 182 330 184 304 178 Z" fill="url(#hull)" stroke="${OUT}" stroke-width="1.8"/>
    <!-- flight deck -->
    <path d="M500 116 L540 118 C556 124 566 134 570 142 L506 140 Z" fill="url(#glassG)" stroke="${OUT}" stroke-width="1.8"/>
    <path d="M522 117 L524 140 M544 120 L546 140" stroke="${OUT}" stroke-width="1.2"/>
    <!-- broad wing on top with two engines showing -->
    <path d="M250 110 C262 92 290 82 330 80 L430 80 C440 92 446 104 448 116 Z" fill="url(#hull)" stroke="${OUT}" stroke-width="2"/>
    <path d="M220 82 C250 64 330 58 420 62 C460 64 490 72 500 80 C470 88 330 92 220 82 Z" fill="url(#wingG)" stroke="${OUT}" stroke-width="2"/>
    <path d="M240 74 Q340 62 470 70" stroke="#ffffff" stroke-width="2" opacity="0.5" fill="none"/>
    ${engine(470, 74, 120, 18)}${engine(530, 66, 100, 15)}
  `, body, wing);
}

export function planeSideSvg(id: string, paint: { body: number; wing: number; trim: number }): SideArt {
  if (id === 'gull') return gull(paint.body, paint.wing, paint.trim);
  if (id === 'clipper') return clipper(paint.body, paint.wing, paint.trim);
  return pelican(paint.body, paint.wing, paint.trim);
}
