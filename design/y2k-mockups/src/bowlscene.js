// Bright daytime bowling centre, drawn in perspective to match the current game's camera.
function bowlScene(withBowler = true) {
  const V = { x: 640, y: -40 }, Y0 = 214, H = 720;
  const X = (xb, y) => V.x + (xb - V.x) * (y - V.y) / (H - V.y);
  const poly = (a, b, y1 = Y0, y2 = H) => `${X(a, y1)},${y1} ${X(b, y1)},${y1} ${X(b, y2)},${y2} ${X(a, y2)},${y2}`;
  const defs = [];
  const pinG = sphere('#ffffff', '#c9d4da', defs), ballG = sphere('#ff9cbc', '#c22a5e', defs), headG = sphere('#8a5a3a', '#3c2414', defs);
  let s = '';
  // ceiling + back wall
  s += `<rect width="1280" height="720" fill="#eaf4fa"/>`;
  s += `<rect width="1280" height="120" fill="url(#ceil)"/>`;
  for (let i = 0; i < 7; i++) { const x = 100 + i * 180; s += `<ellipse cx="${x}" cy="40" rx="60" ry="12" fill="#fff" filter="url(#blur6)"/><ellipse cx="${x}" cy="40" rx="34" ry="6" fill="#fff"/>`; }
  // masking unit: sky-blue glossy panels with lane badges
  s += `<rect x="0" y="118" width="1280" height="72" fill="url(#mask)"/><rect x="0" y="118" width="1280" height="3" fill="#fff"/><rect x="0" y="186" width="1280" height="4" fill="#0f6fa8" opacity=".35"/>`;
  const lanes = [];
  for (let k = -3; k <= 3; k++) lanes.push([490 + k * 360, 790 + k * 360]);
  lanes.forEach(([a, b], i) => {
    const cx = (X(a, Y0) + X(b, Y0)) / 2, n = i + 1, me = i === 3;
    s += `<g transform="translate(${cx} 152)"><circle r="17" fill="${me ? '#ffcc33' : '#fff'}" stroke="${me ? '#e48a10' : '#9fd6ef'}" stroke-width="3"/>
      <text y="6" text-anchor="middle" font-family="Round" font-weight="800" font-size="17" fill="${me ? '#7a4300' : '#1386c4'}">${n}</text></g>`;
  });
  s += `<text x="640" y="137" text-anchor="middle" font-family="Round" font-weight="800" font-size="13" fill="#fff" opacity=".9" letter-spacing="3">STARLIGHT LANES</text>`;
  // pin decks (dim, behind)
  s += `<rect x="0" y="190" width="1280" height="26" fill="#cfe4ef"/>`;
  // gutters + lanes
  lanes.forEach(([a, b]) => {
    s += `<polygon points="${poly(a - 50, a)}" fill="url(#gut)"/><polygon points="${poly(b, b + 50)}" fill="url(#gut)"/>`;
    s += `<polygon points="${poly(a, b)}" fill="url(#wood)"/>`;
    for (let j = 1; j < 20; j++) { const xb = a + (b - a) * j / 20; s += `<line x1="${X(xb, Y0)}" y1="${Y0}" x2="${X(xb, H)}" y2="${H}" stroke="#d9a868" stroke-width="${j % 5 ? .7 : 1.2}" opacity=".55"/>`; }
    // arrows + dots
    for (let j = 1; j < 8; j++) { const xb = a + (b - a) * j / 8, y = 440 - Math.abs(4 - j) * 9; const x = X(xb, y), w = 9 * (y - V.y) / (H - V.y);
      s += `<path d="M${x} ${y - w * 1.6} l${w * .7} ${w * 2} h${-w * 1.4}z" fill="#3aa3dd"/>`; }
    // reflection sheen
    s += `<polygon points="${poly(a + (b - a) * .38, a + (b - a) * .62, Y0, H)}" fill="#fff" opacity=".18"/>`;
    // pins
    const rows = [[0], [-.5, .5], [-1, 0, 1], [-1.5, -.5, .5, 1.5]];
    rows.slice().reverse().forEach((r, ri) => {
      const y = 188 + ri * 7; const sc = (y - V.y) / (H - V.y);
      r.forEach(o => { const x = X((a + b) / 2 + o * 44, y); const w = 13 * sc * 2.4, h = 34 * sc * 2.4;
        s += `<ellipse cx="${x}" cy="${y}" rx="${w / 2}" ry="${h / 2}" fill="url(#${pinG})"/><rect x="${x - w * .34}" y="${y - h * .28}" width="${w * .68}" height="${h * .09}" fill="#e8455b"/>`; });
    });
  });
  // bloom over the pins
  s += `<ellipse cx="640" cy="205" rx="560" ry="30" fill="#fff" opacity=".5" filter="url(#bloom)"/>`;
  // floor in front of foul line
  s += `<rect x="0" y="660" width="1280" height="60" fill="url(#appr)" opacity=".0"/>`;
  if (withBowler) {
    // simple rounded bowler, seen from behind (original figure)
    s += `<ellipse cx="636" cy="712" rx="90" ry="16" fill="url(#shadow)"/>`;
    s += `<g transform="translate(632 0)">
      <path d="M-62 720 L-56 628 Q-54 590 -16 584 H16 Q54 590 56 628 L62 720Z" fill="url(#shirt)"/>
      <path d="M-40 600 Q0 590 40 600" stroke="#fff" stroke-width="5" fill="none" opacity=".7"/>
      <rect x="-12" y="560" width="24" height="28" rx="10" fill="#e9b48f"/>
      <circle cx="0" cy="536" r="40" fill="url(#${headG})"/><ellipse cx="-12" cy="516" rx="14" ry="8" fill="#fff" opacity=".22"/>
     </g>
     <circle cx="712" cy="640" r="30" fill="url(#${ballG})"/><ellipse cx="702" cy="626" rx="9" ry="5" fill="#fff" opacity=".7"/>`;
  }
  s += `<rect width="1280" height="720" fill="url(#vign)"/>`;
  return `${DEFS}<defs>${defs.join('')}
   <linearGradient id="ceil" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8fcff"/><stop offset="1" stop-color="#d4e9f5"/></linearGradient>
   <linearGradient id="mask" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fd6fa"/><stop offset=".5" stop-color="#36b9ee"/><stop offset=".52" stop-color="#22a7e2"/><stop offset="1" stop-color="#1891cf"/></linearGradient>
   <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6dcad"/><stop offset="1" stop-color="#eebd7a"/></linearGradient>
   <linearGradient id="gut" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c3d3dd"/><stop offset="1" stop-color="#8ea4b2"/></linearGradient>
   <linearGradient id="shirt" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e2467a"/><stop offset=".45" stop-color="#ff8db2"/><stop offset="1" stop-color="#d63b6f"/></linearGradient>
  </defs>${s}`;
}
