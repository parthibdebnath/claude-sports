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
  // Everybody made gets their own seed, in order, so no two people breathe, stand or look about in time and a match looks the same each time it is drawn
  let made = 0;
  function person(look, kit, s = 1) {
    made++; return { x: 0, y: 0, z: 0, h: 0, s, look, kit, pose: POSE.stand, q: Float32Array.from(POSE.stand), qv: new Float32Array(20), run: 0, phase: 0, J: new Float32Array(N * 3), P: new Float32Array(N * 4), tool: null, tilt: 0, roll: 0, t: 0, dx: 0, dy: 0, dz: 0,
      seed: made * .618034 % 1, ex: NaN, ey: NaN, yaw: 0, fx: 1, fy: 0, m: { n: 0, x: 0, y: 0, vx: 0, vy: 0, ar: 0, af: 0, k: 0, idle: 1, arms: 1, g: 0, ph: 0, still: 9, legs: 0, was: 0, feet: [0, 1].map(() => ({ x: 0, y: 0, down: 0, ox: 0, oy: 0, w0: 0, st: -1, sx: 0, sy: 0, w: 0 })) } };
  }
  const cur = new Float32Array(20), ease = (a, b, v) => { v = cl((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, FL = .17, FH = .03, REACH = .905;   // FL, FH: the toes are this far in front of the ankle and below it
  // How somebody gets about, from their speed in body lengths: v (m/s), side (0 forwards or back, 1 sideways). Sets GA: how much of a run it is,
  // steps by one foot a second, the share of a step the foot is down, and how far in front of and behind the hips it lands and leaves
  const GA = [0, 0, 0, 0];
  function gait(v, side) { const R = ease(1.8, 2.8, v), D = mixN(.62, Math.max(.26, .37 - .013 * (v - 2.5)), R); let c = Math.min(2.7, .62 + .42 * Math.pow(v, .7)) * (1 + .6 * side); let A = v * D / (2 * c); if (A > .5) A = .5; GA[0] = R; GA[1] = c; GA[2] = D; GA[3] = A; }
  const pace = run => run < .6 ? .3 + run * 2.2 : 1.62 + (run - .6) * 11;   // the speed f.run stands for in a picture
  // one foot at u (0 to 1) of its step. c: 1 going forwards, -1 backwards. Sets FO: along the way (-1 behind to 1 in front), height, pitch of the foot, share of the swing done
  const FO = [0, 0, 0, 0];
  function foot(u, v, c) {
    const R = GA[0], D = GA[2], on = c > 0 ? .32 * c : .5 * c, off = c > 0 ? -.5 - .4 * c : -.5 - .7 * c;
    if (u < D) { const a = u / D; FO[0] = 1 - 2 * a; FO[1] = 0; FO[2] = on * (1 - ease(0, .24, a)) + off * Math.pow(ease(.45, 1.12, a) , 1.2) / Math.pow(ease(.45, 1.12, 1), 1.2); FO[3] = -1; return; }
    const w = (u - D) / (1 - D), m = -2 * (1 - D) / D, w2 = w * w, w3 = w2 * w; FO[3] = w;
    FO[0] = -(2 * w3 - 3 * w2 + 1) + (w3 - 2 * w2 + w) * m * mixN(.8, .72, R) + (3 * w2 - 2 * w3) + (w3 - w2) * m * mixN(.55, .45, R);
    FO[1] = mixN(.05, .1 + Math.min(.3, v * .04), R) * Math.pow(Math.sin(Math.PI * Math.pow(w, .82)), 1.15);
    const top = mixN(-.75, -1.15, R); FO[2] = w < .3 ? mixN(off, top, ease(0, .3, w)) : w < .8 ? mixN(top, .1, ease(.3, .8, w)) : mixN(.1, on, ease(.8, 1, w));
  }
  const smin = (a, b, k) => { const d = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - d * d * k * .25; };
  // the ankle AN (right, front, up) and the toes TO from where the toes touch, how high the foot is and its pitch: it rolls over the heel, then over the toes
  const AN = [0, 0, 0], TO = [0, 0, 0];
  function shoe(r, fw, z, p) { const c = Math.cos(p), n = Math.sin(p), a = FL * c + FH * n, b = FL * n - FH * c; if (p >= 0) { AN[1] = fw - FL; AN[2] = z + FH * 2; TO[1] = AN[1] + a; TO[2] = AN[2] + b; } else { TO[1] = fw; TO[2] = z + FH; AN[1] = fw - a; AN[2] = TO[2] - b; } AN[0] = TO[0] = r; }
  // Ease towards f.pose and work out the joints. rate: how fast poses change (per second). dt of 0 or over 0.12 s puts the figure straight into its pose.
  // Legs: f.run over 0 lets them walk or run. The steps come from how far f.x and f.y really move, so a foot that is down stays on its spot; a figure
  // that runs without moving (a picture, a treadmill) steps by f.phase instead. f.run = 0 keeps the legs in the pose. f.hold keeps the arms in the pose.
  // f.ex, f.ey: a place to look at (the ball). Without one the head looks about now and then. f.calm (0 to 1) takes away the breathing and swaying
  function solve(f, dt, rate = 14) {
    const q = f.q, V = f.qv || (f.qv = new Float32Array(20)), M = f.m, s = f.s, ch = Math.cos(f.h), sh = Math.sin(f.h), life = dt > 0 && dt <= .12 ? dt : 0, new_ = !M.n; let i; M.n = 1;
    // a spring, not a slide: poses start gently, arrive with some speed and settle. Worked out exactly, so a slow frame cannot blow it up
    { const w = rate * 1.7, z = .78, d = w * Math.sqrt(1 - z * z), T1 = dt > 0 ? dt : 0, e = Math.exp(-z * w * T1), c = Math.cos(d * T1) * e, n = Math.sin(d * T1) * e / d; for (i = 0; i < 20; i++) { const x = q[i] - f.pose[i], v = V[i]; q[i] = f.pose[i] + x * (c + z * w * n) + v * n; V[i] = v * (c - z * w * n) - x * w * w * n; } }
    if (dt < .5) f.t += dt; const a = cur, t = f.t, S = f.seed || 0; a.set(q);
    // how the figure really moves. A jump too far for a person is a cut, not a step
    let mx = f.x - M.x, my = f.y - M.y; M.x = f.x; M.y = f.y; const cut = new_ || !life || Math.hypot(mx, my) > (16 * life + .02) * s; if (cut) { mx = my = 0; M.feet[0].w = M.feet[1].w = 0; M.feet[0].st = M.feet[1].st = -1; M.was = 0; if (new_ || life) M.vx = M.vy = M.ar = M.af = 0; }
    if (life && !cut) { const e = 1 - Math.exp(-life * 14), ax = (mx / life - M.vx) * e, ay = (my / life - M.vy) * e; M.vx += ax; M.vy += ay; const e2 = 1 - Math.exp(-life * 9); M.ar += ((ax * sh - ay * ch) / life / s - M.ar) * e2; M.af += ((ax * ch + ay * sh) / life / s - M.af) * e2; }
    let vf = (M.vx * ch + M.vy * sh) / s, vr = (M.vx * sh - M.vy * ch) / s, sp = Math.hypot(vf, vr); const walks = f.run > .02; M.still = Math.hypot(mx, my) > .05 * life * s ? 0 : M.still + life;
    const pic = walks && (cut && !life || M.still > .15), dph = (f.phase - M.ph) / T; M.ph = f.phase; if (pic) { sp = pace(f.run); vr = 0; vf = dph < 0 && life ? -sp : sp; }
    const side = sp > .01 ? Math.abs(vr) / sp : 0, dr = sp > .01 ? vr / sp : 0, df = sp > .01 ? vf / sp : 1; gait(sp, side * side); const R = GA[0], D = GA[2], A = GA[3];
    if (pic) { if (!life || new_) M.g = f.phase / T; else M.g += dph * (vf < 0 ? -1 : 1); } else if (walks) M.g += life * GA[1]; M.g -= Math.floor(M.g);
    { const k = walks ? pic ? Math.min(1, f.run * 3) : Math.min(1, f.run * 5) * ease(.12, .7, sp) : 0; M.k = life ? M.k + (k - M.k) * (1 - Math.exp(-life * (k > M.k ? 22 : 11))) : k; if (M.k < .004) M.k = 0; }
    const k = M.k, g = M.g, upright = !f.tilt && !f.roll, up = f.z - (f.z0 || 0), c = Math.cos((g + .04) * T), cl8 = Math.cos((g - .01) * T), am = Math.min(1, .24 + .13 * sp), sg = df < -.3 ? -1 : 1;
    { const w = upright && up < .03 && up > -.03 ? 1 : 0, h = f.hold ? 0 : 1; M.idle = life ? M.idle + (w - M.idle) * (1 - Math.exp(-life * 6)) : w; M.arms = life ? M.arms + (h - M.arms) * (1 - Math.exp(-life * (h ? 9 : rate))) : h; } const I = (1 - k * .85) * (1 - (f.calm || 0)), I2 = I * M.idle;   // I: the upper body, always alive. I2: the hips, only over feet on the ground
    // standing: breathing, the weight going from one leg to the other, and everybody's own way of standing. Bent knees bounce a little
    let px = 0, pz = 0, breath = 0; const crouch = ease(.5, 1.1, (a[3] - a[5] + a[6] - a[8]) / 2) * I2;
    if (I > .01) {
      const w = (Math.sin(t * .5 + S * 40) + .55 * Math.sin(t * .83 + S * 71)) * (1 - crouch * .4); breath = Math.sin(t * 1.55 + S * 23) * I; px = w * .03 * I2; pz = -Math.abs(w) * .006 * I2 - (crouch ? (1 + Math.sin(t * 6.2 + S * 9)) * .012 * crouch : 0);
      a[0] += (-.012 * breath + Math.sin(t * .37 + S * 17) * .02 * I); a[1] += (S - .5) * .05 * I - w * .035 * I2; a[2] += (Math.sin(t * .31 + S * 31) * .05 + (S * 7 % 1 - .5) * .12) * I; const o = (S * 13 % 1 - .5) * .14 * I, h = Math.sin(t * .9 + S * 51) * .035 * I;
      a[9] += o + h; a[11] += o * 1.6 + h * 1.5; a[13] += h - o * .6; a[15] += h * 1.6 + (S * 5 % 1 - .4) * .18 * I; a[10] += .02 * breath + .03 * I; a[14] += .02 * breath + .03 * I;
    }
    let hp = 0; const face = a[2] * .6;
    if (k) {
      // the upper body of a walk or a run: arms against legs, shoulders against hips, a lean that grows with speed, into turns and against stopping
      const ka = k * M.arms, kh = k * (1 - M.arms), w = (j, v) => { a[j] += (v - a[j]) * ka; }, e = mixN(.3, 1.6, R), sw = am * sg, cr = mixN(.06, -.38, R), sl = mixN(.13, .2, R) + side * .15;
      w(9, .04 + .12 * R - c * sw); w(13, .04 + .12 * R + c * sw); w(11, .04 + .12 * R + e - cl8 * sw * 1.05); w(15, .04 + .12 * R + e + cl8 * sw * 1.05); w(10, sl); w(14, sl); w(12, cr * (.6 - .4 * c * sg)); w(16, cr * (.6 + .4 * c * sg)); a[9] -= c * .07 * kh; a[13] += c * .07 * kh; a[11] -= cl8 * .1 * kh; a[15] += cl8 * .1 * kh;
      hp = -.2 * am * c * k * df; a[2] += (.3 * am * c * df) * k * (.4 + .6 * M.arms) - a[2] * ka * .3; a[0] += (.02 + Math.min(.2, sp * .03) * Math.max(0, df) + cl(M.af * .012, -.2, .16)) * k; a[1] += (cl(M.ar * .03, -.3, .3) + Math.sin(g * T) * .025) * k; px += cl(M.ar * .006, -.06, .06) * k;
    }
    const J = f.J, leg = (p, b) => Math.cos(p) * B.th + Math.cos(b) * B.sh, hop = a[19] ? Math.abs(Math.sin(t * 8 + S * 6)) * a[19] : 0; let hz = Math.max(leg(a[3], a[5]), leg(a[6], a[8])) + .06 + hop;
    // tilt: the whole body pitched about the feet (negative falls backwards), roll: over to the figure's right. For slides, dives and falls
    const tc = Math.cos(f.tilt), tn = Math.sin(f.tilt), rc = Math.cos(f.roll), rn = Math.sin(f.roll);
    const put = (i, r, fw, z) => { if (tn) { const t = fw * tc + z * tn; z = z * tc - fw * tn; fw = t; } if (rn) { const t = r * rc + z * rn; z = z * rc - r * rn; r = t; } J[i * 3] = f.x + (r * sh + fw * ch) * s; J[i * 3 + 1] = f.y + (-r * ch + fw * sh) * s; J[i * 3 + 2] = f.z + z * s; };
    const along = (r, fw, z, sd, p, sp, l, tw) => { let dr = sd * Math.sin(sp), df = Math.sin(p) * Math.cos(sp); if (tw) { const c = Math.cos(tw), n = Math.sin(tw), t = dr * c - df * n; df = dr * n + df * c; dr = t; } G[0] = r + dr * l; G[1] = fw + df * l; G[2] = z - Math.cos(p) * Math.cos(sp) * l; }, go = (i, ...w) => { along(...w); put(i, G[0], G[1], G[2]); };
    // legs. First where the pose has the knees, ankles and toes, then where the steps want the feet, and then the hips go between and the knees follow
    const HZ = hz; for (let n = 0; n < 2; n++) {
      const sd = n ? 1 : -1, p = n ? 6 : 3, o = n * 9; along(sd * B.hip, 0, HZ, sd, a[p], a[p + 1], B.th); L[o] = G[0] - sd * B.hip; L[o + 1] = G[1]; L[o + 2] = G[2] - HZ; const kr = G[0], kf = G[1], kz = G[2]; along(kr, kf, kz, sd, a[p + 2], a[p + 1] * .4, B.sh);
      const ar = G[0], af = G[1], az = G[2], lift = ease(.02, .24, az - .06 + Math.max(0, up) * .5), pt = lift * cl(a[p + 2] * .8 - .15, -1.1, .35), c1 = Math.cos(pt), n1 = Math.sin(pt); L[o + 3] = ar; L[o + 4] = af; L[o + 5] = az; L[o + 6] = sd * .02; L[o + 7] = FL * c1 + FH * n1; L[o + 8] = FL * n1 - FH * c1;
    }
    // Where the feet are. Each has a place on the ground and leaves it only by a step: the steps of a walk or a run, or a small one of its own to get
    // under somebody who has stopped, turned or been moved. Feet the pose lifts, and everybody in the air, falling or never walking, follow the pose
    const go_ = walks && !pic && k > 0, on = upright && up < .03 && !cut; if (walks) M.legs = 1; else if (sp > 1.2) { if ((M.legs -= life * 1.5) < 0) M.legs = 0; } let low = 9; const wide = .085 + mixN(.02, 0, R) + A * .8 * side, F = M.feet;
    if (go_ && !M.was) { const d0 = (F[0].x - F[1].x) * (dr * sh + df * ch) + (F[0].y - F[1].y) * (-dr * ch + df * sh); M.g = (d0 < 0 ? D : D + .5) % 1; }   // the foot at the back goes first
    for (let n = 0; n < 2; n++) {
      const sd = n ? 1 : -1, o = n * 9, E = F[n], pr = L[o + 3] + L[o + 6], pf = L[o + 4] + L[o + 7]; let r = pr, fw = pf, lift = 0, w = 0;
      if (k) {   // the shape of the step: height, pitch, and the way the knee points
        let u = g_(M.g + n * .5); foot(u, sp, df); r = sd * wide + dr * A * FO[0]; fw = .1 + df * A * FO[0]; shoe(r, fw, FO[1], FO[2]); const j = o + 3;
        L[j + 2] += (AN[2] - L[j + 2]) * k + (go_ ? FO[1] * (1 - k) : 0); L[j + 4] += (TO[1] - AN[1] - L[j + 4]) * k; L[j + 5] += (TO[2] - AN[2] - L[j + 5]) * k; L[j + 3] *= 1 - k; L[o] += (sd * .06 - L[o]) * k; L[o + 1] += (.45 - L[o + 1]) * k; L[o + 2] += (-.1 - L[o + 2]) * k;
        const tx = TO[1]; if (pic) { E.x = r; E.y = tx; E.w = 0; w = k; fw = tx; }   // a picture: no ground to stand on
        else if (go_) {
          const x = (E.x - f.x) / s, y = (E.y - f.y) / s; let r1 = x * sh - y * ch, f1 = x * ch + y * sh;
          if (FO[3] < 0) {   // down: it stays where it landed while the body goes over it
            if (!E.down) { E.down = 1; if (M.was || E.w < .5) { r1 = r; f1 = fw; } } const e = Math.hypot(r1 - r, f1 - fw); if (e > .36) { const q = .36 / e; r1 = r + (r1 - r) * q; f1 = fw + (f1 - fw) * q; } E.ox = r1 - r; E.oy = f1 - fw; E.w0 = 0; r = r1; fw = f1;
          } else { if (!M.was && E.w >= .5) { E.ox = r1 - r; E.oy = f1 - fw; E.w0 = Math.min(.8, FO[3]); } E.down = 0; const q = (1 - ease(0, 1, FO[3])) / (1 - ease(0, 1, E.w0)); r += E.ox * Math.min(1, q); fw += E.oy * Math.min(1, q); }   // in the air: from where it really left to where it should land
          E.x = f.x + (r * sh + fw * ch) * s; E.y = f.y + (-r * ch + fw * sh) * s; E.st = -1; E.w = Math.min(1, E.w + life * 25); w = E.w; fw += FO[3] < 0 && FO[2] > 0 ? tx - (.1 + df * A * FO[0]) : 0;
        }
      }
      if (!go_ && !pic) {
        const stands = on && M.legs > 0 && L[o + 5] < .1 + k * .5; if (stands) {
          const lead = Math.min(.12, 1 / (sp * 9 + .01)), tx = f.x + (pr * sh + pf * ch) * s + M.vx * lead, ty = f.y + (-pr * ch + pf * sh) * s + M.vy * lead; if (E.w < .01) { E.x = tx; E.y = ty; E.st = -1; } E.w = Math.min(1, E.w + life * 25);
          if (E.st < 0) { const d = Math.hypot(tx - E.x, ty - E.y) / s; if (d > .07 && (F[1 - n].st < 0 || d > .3)) { E.st = 0; E.sx = E.x; E.sy = E.y; } } if (E.st >= 0) { E.st += life * (4.6 + sp * 1.6); const e = ease(0, 1, E.st); E.x = E.sx + (tx - E.sx) * e; E.y = E.sy + (ty - E.sy) * e; lift = Math.sin(Math.min(1, E.st) * Math.PI) * .06; if (E.st >= 1) E.st = -1; }
        } else { E.w = Math.max(0, E.w - life * 14); if (E.w <= 0) E.st = -1; }
        E.down = 0; const x = (E.x - f.x) / s, y = (E.y - f.y) / s; r = x * sh - y * ch; fw = x * ch + y * sh; w = E.w;
      }
      const ar = pr + (r - pr) * w - L[o + 6], af = pf + (fw - pf) * w - L[o + 7]; L[o + 3] = ar; L[o + 4] = af; L[o + 5] += lift * w; if (w > 0 && L[o + 5] + L[o + 8] < .045) { const h = Math.hypot(ar - sd * B.hip, af); low = smin(low, L[o + 5] + Math.sqrt(Math.max(.2, REACH * REACH - h * h)), .03); }
    }
    M.was = go_ ? 1 : 0; if (k) { const b = Math.cos((M.g - D / 2) * T * 2); hz += (mixN(.935 + b * .016, .895 - b * (.022 + Math.min(.02, sp * .003)), R) - hz) * k; } if (low < 9) hz = smin(hz, low, .03);
    hz += pz; const ik = k || I2 > .01, cp = Math.cos(hp), np = Math.sin(hp), ls = Math.sin(g * T) * .013 * k;
    for (let n = 0; n < 2; n++) {
      const sd = n ? 1 : -1, o = n * 9, j = n * 3, hr = px + sd * B.hip * cp, hf = sd * B.hip * np, h = hz - sd * ls; let ar = L[o + 3], af = L[o + 4], az = L[o + 5]; put(j, hr, hf, h);
      if (ik) {
        let x = ar - hr, y = af - hf, z = az - h, d = Math.hypot(x, y, z) || .01; const e = cl(d, .16, REACH); if (e !== d) { const q = e / d; x *= q; y *= q; z *= q; ar = hr + x; af = hf + y; az = h + z; d = e; } x /= d; y /= d; z /= d;
        const b1 = (B.th * B.th - B.sh * B.sh + d * d) / (2 * d), b2 = Math.sqrt(Math.max(0, B.th * B.th - b1 * b1)); let u = L[o], v = L[o + 1] + .004, w = L[o + 2]; const dp = u * x + v * y + w * z; u -= x * dp; v -= y * dp; w -= z * dp; const m = b2 / (Math.hypot(u, v, w) || 1); put(j + 1, hr + x * b1 + u * m, hf + y * b1 + v * m, h + z * b1 + w * m);
      } else put(j + 1, hr + L[o], hf + L[o + 1], h + L[o + 2]);
      put(j + 2, ar, af, az); put(14 + n, ar + L[o + 6], af + L[o + 7], az + L[o + 8]);
    }
    const nf = Math.sin(a[0]) * B.to, nr = px * .75 + Math.sin(a[1]) * B.to, nz = hz + Math.cos(a[0]) * Math.cos(a[1]) * B.to + breath * .005, tw = a[2], ct = Math.cos(tw), st = Math.sin(tw);
    put(12, nr, nf, nz); put(13, px * .75 + (nr - px * .75) * mixN(1.3, 1.1, k), nf * mixN(1.28, 1.2, k) + .03, nz + .2 - k * R * .008); put(16, px, 0, hz);
    for (const sd of [-1, 1]) {
      const o = sd < 0 ? 6 : 9, p = sd < 0 ? 9 : 13, r = nr + sd * B.sw * ct, fw = nf + sd * B.sw * st, z = nz - .05 + breath * .004; put(o, r, fw, z);
      go(o + 1, r, fw, z, sd, a[p], a[p + 1], B.ua, tw); go(o + 2, G[0], G[1], G[2], sd, a[p + 2], a[p + 3], B.fa, tw);
      if (sd > 0) { const x = G[0], y = G[1], w = G[2]; go(17, x, y, w, 1, a[17], a[18], 1, tw); f.dx = (J[51] - J[33]) / s; f.dy = (J[52] - J[34]) / s; f.dz = (J[53] - J[35]) / s; }
    }
    // the head turns to what matters, or looks about
    let y = 0; if (f.ex === f.ex) { y = Math.atan2(f.ey - f.y, f.ex - f.x) - f.h; y -= Math.round(y / T) * T; y = Math.hypot(f.ex - f.x, f.ey - f.y) < .3 ? 0 : Math.abs(y) > 2.6 ? 0 : cl(y, -1.15, 1.15); } else if (I2 > .3) { const n = Math.sin(Math.floor(t / 2.3 + S * 9) * 12.9898 + S * 78.2) * 43758.5453, r = n - Math.floor(n); y = r > .5 ? (r - .75) * 3.2 * I : 0; }
    f.yaw += (y - f.yaw) * (life ? 1 - Math.exp(-life * 7) : new_ ? 1 : 0); const d = f.h + f.yaw + face; f.fx = Math.cos(d); f.fy = Math.sin(d);
  }
  const g_ = v => v - Math.floor(v), L = new Float64Array(18);   // both legs in the body's own frame: which way the knee bends, the ankle, and the toes from it
  const G = [0, 0, 0], O = [0, 0, 0, 1], SEG = [0, 1, 1, 2, 3, 4, 4, 5, 6, 7, 7, 8, 9, 10, 10, 11, 6, 9, 6, 0, 9, 3, 12, 16, 12, 13];
  // the figure's own shadow on the ground at height f.z0 (or 0): light from the right (lx) and a little behind (ly), per metre of height
  function shadow(g, f, pt, lx = .55, ly = .25, col = 'rgba(38,14,60,.32)') {
    const J = f.J, z0 = f.z0 || 0; g.beginPath();
    for (let i = 0; i < SEG.length; i++) { const j = SEG[i] * 3, h = J[j + 2] - z0; pt(J[j] - h * lx, J[j + 1] - h * ly, z0, O); if (i % 2) g.lineTo(O[0], O[1]); else g.moveTo(O[0], O[1]); }
    pt(f.x, f.y, z0, O); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = col; g.lineWidth = Math.max(1.5, O[3] * f.s * .13); g.stroke();
  }
  const ORD = [0, 1, 2, 3, 4, 5], DEP = [0, 0, 0, 0, 0, 0]; let lo = false;   // lo: a small figure, drawn with fewer strokes
  function limb(g, P, a, b, c, w, ol, col, hi, cloth, part, tip, hand) {
    a *= 4; b *= 4; c *= 4; g.lineCap = g.lineJoin = 'round'; const X = P[a], Y = P[a + 1], KX = P[b], KY = P[b + 1], EX = P[c], EY = P[c + 1];
    if (lo) { g.beginPath(); g.moveTo(X, Y); g.lineTo(KX, KY); g.lineTo(EX, EY); g.strokeStyle = OUT; g.lineWidth = w + ol * 2; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
    else {   // the lower half is slimmer, and an arm ends in a hand
      const v = w * .84; for (let i = 0; i < 2; i++) { g.strokeStyle = g.fillStyle = i ? col : OUT; const e = i ? 0 : ol * 2; g.beginPath(); g.moveTo(X, Y); g.lineTo(KX, KY); g.lineWidth = w + e; g.stroke(); g.beginPath(); g.moveTo(KX, KY); g.lineTo(EX, EY); g.lineWidth = v + e; g.stroke(); if (hand) { g.beginPath(); g.arc(EX, EY, w * .56 + e / 2, 0, T); g.fill(); } }
      w = v; if (cloth) w = v / .84;
    }
    if (tip) { g.beginPath(); g.moveTo(mixN(KX, EX, .45), mixN(KY, EY, .45)); g.lineTo(EX, EY); g.strokeStyle = tip; g.lineWidth = lo ? w : w * .86; g.stroke(); if (hand && !lo) { g.beginPath(); g.arc(EX, EY, w * .56, 0, T); g.fillStyle = tip; g.fill(); } }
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
      else if (n === 3) { if (!lo) { g.lineCap = 'round'; g.beginPath(); g.moveTo(P[48], P[49] + k * .02); g.lineTo(mixN(P[48], P[52], .6), mixN(P[49], P[53], .6)); g.strokeStyle = OUT; g.lineWidth = k * .115 + ol * 2; g.stroke(); g.strokeStyle = dark; g.lineWidth = k * .115; g.stroke(); } head(g, f, P, k, ol, pt); }
      else { const o = n === 4 ? 6 : 9; if (n === 5 && f.tool && behind) f.tool(g, f, pt); limb(g, P, o, o + 1, o + 2, w * .82, ol, behind ? dark : L.skin, behind ? null : hi, behind ? shade(K.arm || K.shirt, -.25) : K.arm || K.shirt, K.sleeve || .55, K.glove, true); if (n === 5 && f.tool && !behind) f.tool(g, f, pt); }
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
    const M = f.m, sw = M.k * Math.sin(M.g * T * 2 - 1) * .3 + M.idle * Math.sin(f.t * .5 + f.seed * 40 - .8) * .06;   // hair swings a little after the body
    if (L.style === 'pony') { g.beginPath(); g.ellipse(x - sx * r * (1.1 + M.k * .15), y + r * ((back ? .5 : .15) - sw), r * .42, r * .75, sx * (.5 + M.k * .3 + sw), 0, T); if (!back) { g.fill(); g.stroke(); } }
    if (L.style === 'bun') { g.beginPath(); g.arc(x - sx * r * .6, y - r * .95, r * .45, 0, T); g.fill(); g.stroke(); }
    if (L.style === 'long') { g.beginPath(); g.ellipse(x - sx * r * .35, y + r * .35, r * 1.05, r * 1.15, 0, 0, T); g.fill(); g.stroke(); }
    g.beginPath(); g.arc(x, y, r, 0, T); g.fillStyle = L.skin; g.fill(); g.stroke();
    g.fillStyle = 'rgba(60,20,70,.2)'; g.beginPath(); g.arc(x, y, r, Math.PI * .5, Math.PI * 1.45); g.fill();
    g.fillStyle = L.hair;
    if (L.style !== 'bald') {
      if (back) { g.beginPath(); g.arc(x, y - r * .06, r * 1.02, Math.PI * .8, Math.PI * 2.2); g.quadraticCurveTo(x, y + r * .95, x - r * .82, y + r * .54); g.fill(); }
      else { g.beginPath(); g.arc(x - sx * r * .12, y - r * .12, r * 1.03, Math.PI * (sx > .3 ? .86 : 1.04), Math.PI * (sx < -.3 ? 2.14 : 1.96)); g.quadraticCurveTo(x + sx * r * .3, y - r * .55, x - sx * r * .12 + Math.cos(Math.PI * (sx > .3 ? .86 : 1.04)) * r, y - r * .12 + Math.sin(Math.PI * (sx > .3 ? .86 : 1.04)) * r); g.fill(); }
      if (L.style === 'curls') for (let i = 0; i < 7; i++) { const a = Math.PI * (1 + i / 6); g.beginPath(); g.arc(x + Math.cos(a) * r * .85, y + Math.sin(a) * r * .8, r * .42, 0, T); g.fill(); }
      if (L.style === 'pony' && back) { g.beginPath(); g.ellipse(x + sw * r * .5, y + r * .55, r * .36, r * .75, -sw, 0, T); g.fill(); g.stroke(); }
    }
    if (L.band) { g.strokeStyle = L.band === 1 ? K.shirt : L.band; g.lineWidth = r * .32; g.beginPath(); g.moveTo(x - r * .98, y - r * .3); g.quadraticCurveTo(x, y - r * (back ? .3 : .42), x + r * .98, y - r * .3); g.stroke(); }
    if (L.style === 'cap') { g.fillStyle = K.cap || K.shirt; g.strokeStyle = OUT; g.lineWidth = ol; g.beginPath(); g.arc(x, y - r * .16, r * 1.06, Math.PI, T); g.closePath(); g.fill(); g.stroke(); if (!back) { g.beginPath(); g.ellipse(x + sx * r * .9, y - r * .22, r * (side ? .62 : .8), r * .17, 0, 0, T); g.fill(); g.stroke(); } }
    if (!back && r > 3.5) {
      g.fillStyle = '#1b1414'; const e = Math.max(1, r * .12), shut = (f.t + f.seed * 5) % (2.6 + f.seed * 2) < .11 && f.t > .5;
      if (L.glasses) { g.beginPath(); g.ellipse(x + sx * r * .45, y - r * .02, r * (side ? .4 : .62), r * .17, 0, 0, T); g.fill(); }
      else for (const s of [-1, 1]) { const ex = sx * .75 + s * .34 * Math.max(0, to); if (Math.abs(ex) < .85 && (s * sx <= .2 || to > .45 || s < 0 === sx < 0)) { g.beginPath(); if (shut) g.rect(x + ex * r - e, y, e * 2, Math.max(1, e * .5)); else g.arc(x + ex * r, y - r * .02, e, 0, T); g.fill(); } }
      if (r > 8) { g.strokeStyle = 'rgba(90,30,30,.7)'; g.lineWidth = Math.max(1, r * .09); g.beginPath(); g.arc(x + sx * r * .55, y + r * .28, r * .24, .3, 2.6); g.stroke(); }
    }
  }
  // the facing direction from the shoulders: across the screen (FC[0]) and towards the camera (FC[1])
  const FC = [0, 0];
  // solve() leaves the way the face points in f.fx, f.fy; projecting it works for any camera, whichever way its y runs
  function pt3(f, P, pt) { const J = f.J; pt(J[39] + f.fx * .2, J[40] + f.fy * .2, J[41], O); const x = (O[0] - P[52]) / (.2 * P[55]), z = (O[2] - P[54]) / .2, m = Math.hypot(x, z) || 1; FC[0] = cl(x / m, -1, 1); FC[1] = cl(-z / m, -1, 1); }
  // a stick from the hand along the held direction: racket, club, bat. a, b: metres from the hand. The caller strokes with it
  function stick(g, f, pt, a, b) { const J = f.J; pt(J[33] + f.dx * a, J[34] + f.dy * a, J[35] + f.dz * a, O); g.beginPath(); g.moveTo(O[0], O[1]); pt(J[33] + f.dx * b, J[34] + f.dy * b, J[35] + f.dz * b, O); g.lineTo(O[0], O[1]); return O; }
  // a hoop at the end of the stick (a racket head), foreshortened: c metres from the hand, radii a along and b across
  function hoop(g, f, pt, c, a, b) {
    const J = f.J; let ux = -f.dy, uy = f.dx; const n = Math.hypot(ux, uy); if (n < .2) { ux = Math.sin(f.h); uy = -Math.cos(f.h); } else { ux /= n; uy /= n; }
    g.beginPath(); for (let i = 0; i < 16; i++) { const t = i * T / 16, p = c + Math.cos(t) * a, q = Math.sin(t) * b; pt(J[33] + f.dx * p + ux * q, J[34] + f.dy * p + uy * q, J[35] + f.dz * p, O); if (i) g.lineTo(O[0], O[1]); else g.moveTo(O[0], O[1]); } g.closePath();
  }
  // metres of ground covered in one full cycle (two steps) by a figure of size 1 drawn at f.run without moving: for walks drawn in advance as pictures
  function stride(run) { const v = pace(run); gait(v, 0); return v / GA[1]; }
  return { POSE, person, solve, shadow, fig, stick, hoop, stride };
})());
