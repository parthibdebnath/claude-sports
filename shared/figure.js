// shared/figure.js: people, drawn by Art (load shared/art.js first). A jointed figure in 3D, so one rig works from any camera.
// pt(x, y, z, o) is the game's camera: it writes screen x, screen y, depth (bigger is further) and pixels per metre into o.
// A pose is 20 numbers. Angles are radians from straight down, pitch towards the front, splay away from the body:
// 0 lean, 1 side lean, 2 twist of the shoulders, left thigh pitch, splay, shin pitch, 6 the same for the right leg,
// 9 left upper arm pitch, splay, forearm pitch, splay, 13 the same for the right arm, 17 what the right hand holds: pitch, splay, 19 hop (m)
Object.assign(Art, (() => {
  const T = Math.PI * 2, { OUT, FONT, shade } = Art, mixN = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => v < a ? a : v > b ? b : v;
  const POSE = {
    stand: [.04, 0, 0, .06, .1, -.04, -.02, .1, -.08, .12, .16, .4, .1, .1, .16, .4, .1, 1.2, 0, 0],
    ready: [.42, 0, 0, .75, .3, -.35, .6, .3, -.5, .75, .3, 1.5, -.2, .75, .3, 1.5, -.2, 2, .1, 0],
    cheer: [-.08, 0, 0, .15, .16, -.05, 0, .16, -.1, 2.75, .35, 2.95, .1, 2.75, .35, 2.95, .1, 3, 0, .16],
    sad: [.5, 0, 0, .25, .1, -.12, .1, .1, -.2, .35, .08, .2, .02, .35, .08, .2, .02, .4, 0, 0],
  };
  const B = { th: .45, sh: .46, ua: .3, fa: .29, to: .54, hip: .11, sw: .19 }, N = 18;
  // f: {x, y, z, h (heading: the front is (cos h, sin h), y up the screen), s (size), look, kit, pose, run 0..1, phase}
  // kit: {shirt, shorts, sock, shoe, trim, num, numCol, pat (stripes, hoops, halves, sash) with second, arm (sleeve colour), glove, long, sleeve, cap}
  function person(look, kit, s = 1) { return { x: 0, y: 0, z: 0, h: 0, s, look, kit, pose: POSE.stand, q: Float32Array.from(POSE.stand), run: 0, phase: 0, J: new Float32Array(N * 3), P: new Float32Array(N * 4), tool: null, tilt: 0, roll: 0, t: 0, dx: 0, dy: 0, dz: 0 }; }
  const cur = new Float32Array(20);
  // ease towards f.pose and work out the joints. rate: how fast poses change (per second)
  function solve(f, dt, rate = 14) {
    const q = f.q, e = 1 - Math.exp(-dt * rate); for (let i = 0; i < 20; i++) q[i] += (f.pose[i] - q[i]) * e; f.t += dt;
    cur.set(q); const k = f.run;
    if (k > .02) {
      const c = Math.sin(f.phase), l = .4 + c * .85, r = .4 - c * .85, w = (i, v) => { cur[i] += (v - cur[i]) * k; };
      w(3, l); w(5, l - .4 - Math.max(0, -c) * 1.2 - .1); w(6, r); w(8, r - .4 - Math.max(0, c) * 1.2 - .1); w(4, .04); w(7, .04); cur[0] += .22 * k;
      if (!f.hold) { w(9, .15 - c * .9); w(11, 1.35 - c * .7); w(13, .15 + c * .9); w(15, 1.35 + c * .7); w(10, .2); w(14, .2); }
    }
    const J = f.J, s = f.s, ch = Math.cos(f.h), sh = Math.sin(f.h), a = cur;
    const leg = (p, b) => Math.cos(p) * B.th + Math.cos(b) * B.sh, hop = a[19] ? Math.abs(Math.sin(f.t * 8 + f.phase)) * a[19] : 0, hz = Math.max(leg(a[3], a[5]), leg(a[6], a[8])) + .06 + hop;
    // tilt: the whole body pitched about the feet (negative falls backwards), roll: over to the figure's right. For slides, dives and falls
    const tc = Math.cos(f.tilt), tn = Math.sin(f.tilt), rc = Math.cos(f.roll), rn = Math.sin(f.roll);
    const put = (i, r, fw, z) => { if (tn) { const t = fw * tc + z * tn; z = z * tc - fw * tn; fw = t; } if (rn) { const t = r * rc + z * rn; z = z * rc - r * rn; r = t; } J[i * 3] = f.x + (r * sh + fw * ch) * s; J[i * 3 + 1] = f.y + (-r * ch + fw * sh) * s; J[i * 3 + 2] = f.z + z * s; };
    const go = (i, r, fw, z, sd, p, sp, l, tw) => { let dr = sd * Math.sin(sp), df = Math.sin(p) * Math.cos(sp); if (tw) { const c = Math.cos(tw), n = Math.sin(tw), t = dr * c - df * n; df = dr * n + df * c; dr = t; } G[0] = r + dr * l; G[1] = fw + df * l; G[2] = z - Math.cos(p) * Math.cos(sp) * l; put(i, G[0], G[1], G[2]); };
    for (const sd of [-1, 1]) {
      const o = sd < 0 ? 0 : 3, p = sd < 0 ? 3 : 6; put(o, sd * B.hip, 0, hz); go(o + 1, sd * B.hip, 0, hz, sd, a[p], a[p + 1], B.th); go(o + 2, G[0], G[1], G[2], sd, a[p + 2], a[p + 1] * .4, B.sh);
      put(14 + o / 3, G[0] + sd * .02, G[1] + .17, G[2] - .03);
    }
    const nf = Math.sin(a[0]) * B.to, nr = Math.sin(a[1]) * B.to, nz = hz + Math.cos(a[0]) * Math.cos(a[1]) * B.to, tw = a[2], ct = Math.cos(tw), st = Math.sin(tw);
    put(12, nr, nf, nz); put(13, nr * 1.3, nf * 1.28 + .03, nz + .2); put(16, 0, 0, hz);
    for (const sd of [-1, 1]) {
      const o = sd < 0 ? 6 : 9, p = sd < 0 ? 9 : 13, r = nr + sd * B.sw * ct, fw = nf + sd * B.sw * st, z = nz - .05; put(o, r, fw, z);
      go(o + 1, r, fw, z, sd, a[p], a[p + 1], B.ua, tw); go(o + 2, G[0], G[1], G[2], sd, a[p + 2], a[p + 3], B.fa, tw);
      if (sd > 0) { const x = G[0], y = G[1], w = G[2]; go(17, x, y, w, 1, a[17], a[18], 1, tw); f.dx = (J[51] - J[33]) / s; f.dy = (J[52] - J[34]) / s; f.dz = (J[53] - J[35]) / s; }
    }
  }
  const G = [0, 0, 0], O = [0, 0, 0, 1], SEG = [0, 1, 1, 2, 3, 4, 4, 5, 6, 7, 7, 8, 9, 10, 10, 11, 6, 9, 6, 0, 9, 3, 12, 16, 12, 13];
  // the figure's own shadow on the ground at height f.z0 (or 0): light from the right (lx) and a little behind (ly), per metre of height
  function shadow(g, f, pt, lx = .55, ly = .25, col = 'rgba(38,14,60,.32)') {
    const J = f.J, z0 = f.z0 || 0; g.beginPath();
    for (let i = 0; i < SEG.length; i++) { const j = SEG[i] * 3, h = J[j + 2] - z0; pt(J[j] - h * lx, J[j + 1] - h * ly, z0, O); if (i % 2) g.lineTo(O[0], O[1]); else g.moveTo(O[0], O[1]); }
    pt(f.x, f.y, z0, O); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = col; g.lineWidth = Math.max(1.5, O[3] * f.s * .13); g.stroke();
  }
  const ORD = [0, 1, 2, 3, 4, 5], DEP = [0, 0, 0, 0, 0, 0]; let lo = false;   // lo: a small figure, drawn with fewer strokes
  function limb(g, P, a, b, c, w, ol, col, hi, cloth, part, tip) {
    a *= 4; b *= 4; c *= 4; g.lineCap = g.lineJoin = 'round'; const X = P[a], Y = P[a + 1], KX = P[b], KY = P[b + 1], EX = P[c], EY = P[c + 1];
    g.beginPath(); g.moveTo(X, Y); g.lineTo(KX, KY); g.lineTo(EX, EY); g.strokeStyle = OUT; g.lineWidth = w + ol * 2; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke();
    if (tip) { g.beginPath(); g.moveTo(mixN(KX, EX, .45), mixN(KY, EY, .45)); g.lineTo(EX, EY); g.strokeStyle = tip; g.stroke(); }
    if (cloth) { g.beginPath(); g.moveTo(X, Y); g.lineTo(mixN(X, KX, part), mixN(Y, KY, part)); if (!lo) { g.strokeStyle = OUT; g.lineWidth = w * 1.3 + ol * 2; g.stroke(); } g.strokeStyle = cloth; g.lineWidth = w * 1.3; g.stroke(); }
    if (hi && !lo) { const o = w * .22; g.beginPath(); g.moveTo(X + o, Y - o * .4); g.lineTo(KX + o, KY - o * .4); g.lineTo(EX + o, EY - o * .4); g.strokeStyle = hi; g.lineWidth = w * .26; g.stroke(); }
  }
  function fig(g, f, pt) {
    const J = f.J, P = f.P, L = f.look, K = f.kit; let i, j;
    for (i = 0; i < N; i++) { pt(J[i * 3], J[i * 3 + 1], J[i * 3 + 2], O); P[i * 4] = O[0]; P[i * 4 + 1] = O[1]; P[i * 4 + 2] = O[2]; P[i * 4 + 3] = O[3]; }
    const k = P[51] * f.s, w = Math.max(2, k * .125), ol = Math.max(.8, Math.min(2.4, k * .03)), D = n => P[n * 4 + 2], dark = shade(L.skin, -.2), hi = shade(L.skin, .35);
    lo = k < (f.lo || 52); DEP[0] = (D(1) + D(2)) / 2; DEP[1] = (D(4) + D(5)) / 2; DEP[2] = D(16) * .4 + D(12) * .6; DEP[3] = D(13) - .02; DEP[4] = (D(7) + D(8)) / 2; DEP[5] = (D(10) + D(11)) / 2;
    if (DEP[3] > DEP[2]) DEP[3] = DEP[2] - .001;
    for (i = 1; i < 6; i++) { const v = ORD[i]; for (j = i - 1; j >= 0 && DEP[ORD[j]] < DEP[v]; j--) ORD[j + 1] = ORD[j]; ORD[j + 1] = v; }
    let behind = true;
    for (i = 0; i < 6; i++) {
      const n = ORD[i];
      if (n < 2) {
        const o = n * 3; limb(g, P, o, o + 1, o + 2, w * 1.08, ol, behind ? dark : L.skin, behind ? null : hi, behind ? shade(K.shorts, -.25) : K.shorts, K.long ? .98 : .55, K.sock);
        const x = P[(o + 2) * 4], y = P[(o + 2) * 4 + 1], t = (14 + n) * 4; g.beginPath(); g.moveTo(x, y); g.lineTo(P[t], P[t + 1]); if (!lo) { g.strokeStyle = OUT; g.lineWidth = w * .95 + ol * 2; g.stroke(); } g.strokeStyle = K.shoe || '#f4efe6'; g.lineWidth = w * .95; g.stroke();
      } else if (n === 2) { torso(g, P, k, ol, K); behind = false; }
      else if (n === 3) head(g, f, P, k, ol, pt);
      else { const o = n === 4 ? 6 : 9; if (n === 5 && f.tool && behind) f.tool(g, f, pt); limb(g, P, o, o + 1, o + 2, w * .82, ol, behind ? dark : L.skin, behind ? null : hi, behind ? shade(K.arm || K.shirt, -.25) : K.arm || K.shirt, K.sleeve || .55, K.glove); if (n === 5 && f.tool && !behind) f.tool(g, f, pt); }
    }
  }
  function torso(g, P, k, ol, K) {
    const x = i => P[i * 4], y = i => P[i * 4 + 1], th = k * .17; let a = 6, b = 9, c = 0, d = 3; if (x(6) > x(9)) { a = 9; b = 6; c = 3; d = 0; }   // a, c: the screen's left side
    g.lineJoin = 'round'; g.beginPath(); g.moveTo(x(a), y(a) + k * .03); g.lineTo(x(b), y(b) + k * .03); g.lineTo(x(d), y(d)); g.lineTo(x(c), y(c)); g.closePath();
    g.strokeStyle = OUT; g.lineWidth = th + ol * 2; g.stroke(); g.strokeStyle = g.fillStyle = K.shirt; g.lineWidth = th; g.stroke(); g.fill();
    if (K.pat) {
      const L = (p, q, u, v, w) => { g.beginPath(); g.moveTo(mixN(x(p), x(q), u), mixN(y(p), y(q), u)); g.lineTo(mixN(x(c), x(d), v), mixN(y(c), y(d), v)); g.lineWidth = w; g.stroke(); }, wx = Math.abs(x(b) - x(a)) + th;
      g.strokeStyle = g.fillStyle = K.second; g.lineCap = 'butt';
      if (K.pat === 'stripes') for (const u of [0, .5, 1]) L(a, b, u, u, wx * .15);
      else if (K.pat === 'sash') { g.beginPath(); g.moveTo(x(a), y(a)); g.lineTo(x(d), y(d) - k * .1); g.lineWidth = k * .12; g.stroke(); }
      else if (K.pat === 'halves') { const e = th * .5; g.beginPath(); g.moveTo((x(a) + x(b)) / 2, (y(a) + y(b)) / 2 - e * .6); g.lineTo(x(b) + e, y(b)); g.lineTo(x(d) + e, y(d)); g.lineTo((x(c) + x(d)) / 2, (y(c) + y(d)) / 2); g.fill(); }
      else if (K.pat === 'hoops') for (const u of [.12, .42, .72]) { const e = th * .45, l = mixN(x(a), x(c), u), m = mixN(x(b), x(d), u); g.beginPath(); g.moveTo(l - e, mixN(y(a), y(c), u)); g.lineTo(m + e, mixN(y(b), y(d), u)); g.lineWidth = k * .075; g.stroke(); }
      g.lineCap = 'round';
    }
    // the shorts' waist, the shaded side, and the sunlit edge
    g.beginPath(); g.moveTo(x(c), y(c) + k * .02); g.lineTo(x(d), y(d) + k * .02); g.strokeStyle = K.shorts; g.lineWidth = th * .95; g.stroke();
    g.beginPath(); g.moveTo(x(a) - th * .22, y(a) + k * .03); g.lineTo(x(c) - th * .22, y(c)); g.strokeStyle = 'rgba(40,14,70,.26)'; g.lineWidth = th * .55; g.stroke();
    g.beginPath(); g.moveTo(x(b) + th * .28, y(b)); g.lineTo(x(d) + th * .28, y(d) - k * .1); g.strokeStyle = 'rgba(255,244,214,.42)'; g.lineWidth = Math.max(1, th * .22); g.stroke();
    const wd = Math.abs(x(b) - x(a)), cx = (x(a) + x(b) + x(c) + x(d)) / 4, cy = (y(a) + y(b)) * .29 + (y(c) + y(d)) * .21;
    if (K.trim && !lo) { g.beginPath(); g.moveTo(x(a), y(a) + k * .06); g.lineTo(x(12), y(12) + k * .09); g.lineTo(x(b), y(b) + k * .06); g.strokeStyle = K.trim; g.lineWidth = Math.max(1, k * .035); g.stroke(); }
    if (K.num && k > 26 && wd > k * .2) { g.font = `900 ${k * .25 | 0}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = K.numCol || '#fff'; g.fillText(K.num, cx, cy + k * .03); }
  }
  function head(g, f, P, k, ol, pt) {
    const x = P[52], y = P[53], r = k * .155, L = f.look, K = f.kit;
    // which way the face points on screen: sideways (sx, in radii) and towards the camera (to)
    const px = P[52], pz = P[54]; pt3(f, P, pt); const sx = FC[0], to = FC[1], back = to < -.25, side = Math.abs(sx) > .5;
    g.lineWidth = ol; g.strokeStyle = OUT; g.fillStyle = L.hair;
    if (L.style === 'pony') { g.beginPath(); g.ellipse(x - sx * r * 1.1, y + r * (back ? .5 : .15), r * .42, r * .75, sx * .5, 0, T); if (!back) { g.fill(); g.stroke(); } }
    if (L.style === 'bun') { g.beginPath(); g.arc(x - sx * r * .6, y - r * .95, r * .45, 0, T); g.fill(); g.stroke(); }
    if (L.style === 'long') { g.beginPath(); g.ellipse(x - sx * r * .35, y + r * .35, r * 1.05, r * 1.15, 0, 0, T); g.fill(); g.stroke(); }
    g.beginPath(); g.arc(x, y, r, 0, T); g.fillStyle = L.skin; g.fill(); g.stroke();
    g.fillStyle = 'rgba(60,20,70,.2)'; g.beginPath(); g.arc(x, y, r, Math.PI * .5, Math.PI * 1.45); g.fill();
    g.fillStyle = L.hair;
    if (L.style !== 'bald') {
      if (back) { g.beginPath(); g.arc(x, y - r * .08, r * 1.02, Math.PI * .88, Math.PI * 2.12); g.fill(); }
      else { g.beginPath(); g.arc(x - sx * r * .12, y - r * .12, r * 1.03, Math.PI * (sx > .3 ? .86 : 1.04), Math.PI * (sx < -.3 ? 2.14 : 1.96)); g.quadraticCurveTo(x + sx * r * .3, y - r * .55, x - sx * r * .12 + Math.cos(Math.PI * (sx > .3 ? .86 : 1.04)) * r, y - r * .12 + Math.sin(Math.PI * (sx > .3 ? .86 : 1.04)) * r); g.fill(); }
      if (L.style === 'curls') for (let i = 0; i < 7; i++) { const a = Math.PI * (1 + i / 6); g.beginPath(); g.arc(x + Math.cos(a) * r * .85, y + Math.sin(a) * r * .8, r * .42, 0, T); g.fill(); }
      if (L.style === 'pony' && back) { g.beginPath(); g.ellipse(x, y + r * .55, r * .36, r * .75, 0, 0, T); g.fill(); g.stroke(); }
    }
    if (L.band) { g.strokeStyle = L.band === 1 ? K.shirt : L.band; g.lineWidth = r * .32; g.beginPath(); g.moveTo(x - r * .98, y - r * .3); g.quadraticCurveTo(x, y - r * (back ? .3 : .42), x + r * .98, y - r * .3); g.stroke(); }
    if (L.style === 'cap') { g.fillStyle = K.cap || K.shirt; g.strokeStyle = OUT; g.lineWidth = ol; g.beginPath(); g.arc(x, y - r * .16, r * 1.06, Math.PI, T); g.closePath(); g.fill(); g.stroke(); if (!back) { g.beginPath(); g.ellipse(x + sx * r * .9, y - r * .22, r * (side ? .62 : .8), r * .17, 0, 0, T); g.fill(); g.stroke(); } }
    if (!back && r > 3.5) {
      g.fillStyle = '#1b1414'; const e = Math.max(1, r * .12);
      if (L.glasses) { g.beginPath(); g.ellipse(x + sx * r * .45, y - r * .02, r * (side ? .4 : .62), r * .17, 0, 0, T); g.fill(); }
      else for (const s of [-1, 1]) { const ex = sx * .75 + s * .34 * Math.max(0, to); if (Math.abs(ex) < .85 && (s * sx <= .2 || to > .45 || s < 0 === sx < 0)) { g.beginPath(); g.arc(x + ex * r, y - r * .02, e, 0, T); g.fill(); } }
      if (r > 8) { g.strokeStyle = 'rgba(90,30,30,.7)'; g.lineWidth = Math.max(1, r * .09); g.beginPath(); g.arc(x + sx * r * .55, y + r * .28, r * .24, .3, 2.6); g.stroke(); }
    }
  }
  // the facing direction from the shoulders: across the screen (FC[0]) and towards the camera (FC[1])
  const FC = [0, 0];
  // The chest's front is a quarter turn from the line between the shoulders; projecting it works for any camera, whichever way its y runs
  function pt3(f, P, pt) { const J = f.J, a = J[19] - J[28], b = J[27] - J[18], n = Math.hypot(a, b) || 1; pt(J[39] + a / n * .2, J[40] + b / n * .2, J[41], O); const x = (O[0] - P[52]) / (.2 * P[55]), z = (O[2] - P[54]) / .2, m = Math.hypot(x, z) || 1; FC[0] = cl(x / m, -1, 1); FC[1] = cl(-z / m, -1, 1); }
  // a stick from the hand along the held direction: racket, club, bat. a, b: metres from the hand. The caller strokes with it
  function stick(g, f, pt, a, b) { const J = f.J; pt(J[33] + f.dx * a, J[34] + f.dy * a, J[35] + f.dz * a, O); g.beginPath(); g.moveTo(O[0], O[1]); pt(J[33] + f.dx * b, J[34] + f.dy * b, J[35] + f.dz * b, O); g.lineTo(O[0], O[1]); return O; }
  // a hoop at the end of the stick (a racket head), foreshortened: c metres from the hand, radii a along and b across
  function hoop(g, f, pt, c, a, b) {
    const J = f.J; let ux = -f.dy, uy = f.dx; const n = Math.hypot(ux, uy); if (n < .2) { ux = Math.sin(f.h); uy = -Math.cos(f.h); } else { ux /= n; uy /= n; }
    g.beginPath(); for (let i = 0; i < 16; i++) { const t = i * T / 16, p = c + Math.cos(t) * a, q = Math.sin(t) * b; pt(J[33] + f.dx * p + ux * q, J[34] + f.dy * p + uy * q, J[35] + f.dz * p, O); if (i) g.lineTo(O[0], O[1]); else g.moveTo(O[0], O[1]); } g.closePath();
  }
  return { POSE, person, solve, shadow, fig, stick, hoop };
})());
