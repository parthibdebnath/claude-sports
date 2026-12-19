// Small helpers shared by the mockups.
function hand(x, y, rot = -18, col = '#29b6ec', n = 1) {
  const d = document.createElement('div');
  d.className = 'hand'; d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.transform = `rotate(${rot}deg)`;
  d.innerHTML = `<svg viewBox="0 0 64 76" width="64" height="76">
   <g stroke="#3a4650" stroke-width="2.6" stroke-linejoin="round" fill="#fff">
    <rect x="22" y="2" width="13" height="38" rx="6.5"/>
    <path d="M12 36 q-3-12 6-12 q5 0 6 8 l2 8z"/>
    <path d="M16 34 h36 q6 0 6 8 v10 q0 16-16 18 h-12 q-14 0-15-16z"/>
    <path d="M35 34 q0-7 7-7 q6 0 6 7"/><path d="M45 35 q0-6 6-6 q6 0 6 7"/>
   </g>
   <path d="M24 6 q3-2 6 0" stroke="#fff" stroke-width="3" fill="none" opacity=".9"/>
   <rect x="21" y="58" width="30" height="13" rx="6.5" fill="${col}" stroke="#3a4650" stroke-width="2.2"/>
   <text x="36" y="68.5" text-anchor="middle" font-family="Round" font-weight="800" font-size="11" fill="#fff">P${n}</text>
  </svg>`;
  document.body.appendChild(d);
}
// soft cumulus cloud for SVG skies
function cloud(x, y, s = 1, o = .95) {
  return `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}" filter="url(#soft)">
   <ellipse cx="0" cy="0" rx="70" ry="26" fill="#fff"/><circle cx="-28" cy="-14" r="26" fill="#fff"/><circle cx="12" cy="-26" r="34" fill="#fff"/>
   <circle cx="46" cy="-8" r="22" fill="#fff"/><ellipse cx="0" cy="10" rx="66" ry="12" fill="#dcefff"/></g>`;
}
const DEFS = `<defs>
 <filter id="soft"><feGaussianBlur stdDeviation="1.4"/></filter>
 <filter id="blur6"><feGaussianBlur stdDeviation="6"/></filter>
 <filter id="blur3"><feGaussianBlur stdDeviation="3"/></filter>
 <filter id="bloom" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="18"/></filter>
 <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3aa8ee"/><stop offset=".55" stop-color="#8fd3fa"/><stop offset="1" stop-color="#e3f6ff"/></linearGradient>
 <radialGradient id="shadow"><stop offset="0" stop-color="#14323f" stop-opacity=".45"/><stop offset="1" stop-color="#14323f" stop-opacity="0"/></radialGradient>
 <radialGradient id="vign" cx=".5" cy=".5" r=".75"><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".35"/></radialGradient>
</defs>`;
// glossy sphere gradient factory (ball, heads), returns id
let _g = 0;
function sphere(c1, c2, defs) {
  const id = 'sp' + (_g++);
  defs.push(`<radialGradient id="${id}" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#fff"/><stop offset=".18" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient>`);
  return id;
}
