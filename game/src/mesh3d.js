// True-3D helpers for Meridian Sky Courier V: a low-poly 3D aircraft model, a
// volumetric ring torus and 3-D cloud puffs, all drawn with the plain Canvas 2D
// API — no WebGL, no library, no network, no images. Pure functions of their
// inputs (plus the clock for the propeller blur and strobe, exactly like the
// existing rain and nav-light animation), so a staged screenshot replays the
// same frame for the same seed.
//
// The aircraft lives in its own local space: x right, y up, z forward toward
// the nose, seen from a chase camera behind the tail. Faces are rotated by the
// bank and pitch, projected with a pinhole camera and painted far-to-near, each
// face shaded by its orientation to a fixed sun — so the plane reads as a solid
// volume that banks, not as a flat sprite.

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${c(r)},${c(g)},${c(b)})`;
}

/** Multiply a hex colour's brightness by `f` (0..~1.3). */
export function shadeHex(hex, f) {
  const [r, g, b] = hexRgb(hex);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r * f)}${c(g * f)}${c(b * f)}`;
}

/** Blend two hex colours; t=0 gives a, t=1 gives b. */
export function mixHex(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  return rgbHex(ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t);
}

/** Rotate a point by bank (roll about z) then pitch (about x), in degrees. */
function rotatePoint(p, bankDeg, pitchDeg) {
  const bank = (bankDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const cb = Math.cos(bank);
  const sb = Math.sin(bank);
  const x1 = p[0] * cb - p[1] * sb;
  const y1 = p[0] * sb + p[1] * cb;
  const z1 = p[2];
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return [x1, y1 * cp - z1 * sp, y1 * sp + z1 * cp];
}

function faceNormal(a, b, c) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / len, n[1] / len, n[2] / len];
}

// The sun the aircraft is lit by: high, ahead-left, so top faces are bright,
// the belly stays dark and the left flank catches a warm edge.
const SUN = [0.45, 0.78, 0.42];

function sunShade(normal) {
  const dot = normal[0] * SUN[0] + normal[1] * SUN[1] + normal[2] * SUN[2];
  // Wider range than v4: polished metal goes near-white in the sun and deep
  // grey in shadow, instead of one flat mid-grey all over.
  return 0.76 + 0.58 * dot;
}

/**
 * Draw the M-27 as a true 3-D low-poly model.
 * cx, cy: screen centre of the aircraft. focal/depth0: pinhole camera.
 * bank/pitch in degrees, throttle 0..1, timeMs for prop blur + strobe.
 */
export function drawAircraft3D(ctx, cx, cy, focal, depth0, bank, pitch, throttle, timeMs) {
  // Chase camera sits above and behind: tilt the model so its sunlit top,
  // wings and canopy face the viewer instead of reading edge-on.
  const tilt = pitch - 22;
  // Fuselage cross-sections (z from tail 0 to nose 10). Each ring: [top, upperR,
  // lowerR, bottom] as [x, y] offsets, radius r. A hexagon reads as a round body
  // once its faces are shaded, at a sixth of a lathe's cost.
  const sections = [
    { z: 0.0, r: 0.55 },
    { z: 2.5, r: 0.85 },
    { z: 5.0, r: 0.95 },
    { z: 7.5, r: 0.90 },
    { z: 9.2, r: 0.55 },
    { z: 10.0, r: 0.18 },
  ];
  const ringPts = (r) => [
    [0, r],
    [0.82 * r, 0.55 * r],
    [0.72 * r, -0.55 * r],
    [0, -0.72 * r],
    [-0.72 * r, -0.55 * r],
    [-0.82 * r, 0.55 * r],
  ];
  const faces = [];
  const pushFace = (pts, color, stroke) => faces.push({ pts, color, stroke: stroke || null });

  // Fuselage skin: quads between consecutive section rings, six around.
  for (let s = 0; s < sections.length - 1; s += 1) {
    const a = ringPts(sections[s].r);
    const b = ringPts(sections[s + 1].r);
    const z0 = sections[s].z;
    const z1 = sections[s + 1].z;
    for (let k = 0; k < 6; k += 1) {
      const k2 = (k + 1) % 6;
      pushFace(
        [[a[k][0], a[k][1], z0], [a[k2][0], a[k2][1], z0], [b[k2][0], b[k2][1], z1], [b[k][0], b[k][1], z1]],
        '#e9eef4',
      );
    }
  }
  // Nose cap fan and tail cap fan.
  const nose = ringPts(sections[5].r);
  for (let k = 0; k < 6; k += 1) {
    const k2 = (k + 1) % 6;
    pushFace([[0, 0, 10.15], [nose[k][0], nose[k][1], 10.0], [nose[k2][0], nose[k2][1], 10.0]], '#d7dee8');
  }
  const tail = ringPts(sections[0].r);
  for (let k = 0; k < 6; k += 1) {
    const k2 = (k + 1) % 6;
    pushFace([[0, 0, -0.15], [tail[k2][0], tail[k2][1], 0], [tail[k][0], tail[k][1], 0]], '#8b98a8');
  }
  // Canopy: a dark glossy wedge riding the top of the fuselage, nose-ward.
  pushFace([[0, 1.02, 6.2], [-0.55, 0.78, 6.2], [-0.5, 0.72, 8.6], [0, 0.95, 8.6]], '#1d3a5f');
  pushFace([[0, 1.02, 6.2], [0, 0.95, 8.6], [0.5, 0.72, 8.6], [0.55, 0.78, 6.2]], '#274b78');
  pushFace([[-0.55, 0.78, 6.2], [0, 1.02, 6.2], [0, 0.95, 8.6], [-0.5, 0.72, 8.6]], '#16294a');
  pushFace([[0.55, 0.78, 6.2], [0, 1.02, 6.2], [0, 0.95, 8.6], [0.5, 0.72, 8.6]], '#16294a');
  // Wings: thin tapered slabs at z 3.6..6.6, y ~0.15; top face sunlit, edge gold.
  for (const side of [-1, 1]) {
    const root = 0.7 * side;
    const tip = 8.0 * side;
    pushFace([[root, 0.28, 3.6], [tip, 0.28, 4.1], [tip, 0.28, 6.0], [root, 0.28, 6.6]], '#dde4ec');
    pushFace([[root, 0.02, 3.6], [root, 0.02, 6.6], [tip, 0.02, 6.0], [tip, 0.02, 4.1]], '#8b98a8');
    pushFace([[root, 0.28, 3.6], [root, 0.02, 3.6], [tip, 0.02, 4.1], [tip, 0.28, 4.1]], '#b7c2cf');
    pushFace([[tip, 0.28, 4.1], [tip, 0.02, 4.1], [tip, 0.02, 6.0], [tip, 0.28, 6.0]], '#ffb454');
  }
  // Engine nacelles under the wings: boxes with a dark intake face and a hot exhaust.
  for (const side of [-1, 1]) {
    const x = 3.2 * side;
    pushFace([[x - 0.55, -0.35, 4.0], [x + 0.55, -0.35, 4.0], [x + 0.55, -0.35, 6.4], [x - 0.55, -0.35, 6.4]], '#9aa7b5');
    pushFace([[x - 0.55, -1.0, 4.0], [x - 0.55, -1.0, 6.4], [x + 0.55, -1.0, 6.4], [x + 0.55, -1.0, 4.0]], '#6b7885');
    pushFace([[x - 0.55, -0.35, 6.4], [x + 0.55, -0.35, 6.4], [x + 0.55, -1.0, 6.4], [x - 0.55, -1.0, 6.4]], '#2b3440');
    pushFace([[x - 0.55, -0.35, 4.0], [x - 0.55, -1.0, 4.0], [x + 0.55, -1.0, 4.0], [x + 0.55, -0.35, 4.0]], '#3a4552');
  }
  // Tail: vertical fin (red, both sides) and horizontal stabilisers.
  pushFace([[-0.07, 0.6, 0.4], [-0.07, 2.7, 1.1], [-0.07, 2.3, 2.3], [-0.07, 0.6, 2.5]], '#e2574c');
  pushFace([[0.07, 0.6, 0.4], [0.07, 0.6, 2.5], [0.07, 2.3, 2.3], [0.07, 2.7, 1.1]], '#c74338');
  for (const side of [-1, 1]) {
    pushFace([[0, 0.3, 0.6], [3.1 * side, 0.3, 0.9], [3.1 * side, 0.3, 2.0], [0, 0.3, 2.2]], '#dde4ec');
  }
  // Courier stripe along each flank, offset just proud of the skin.
  for (const side of [-1, 1]) {
    pushFace(
      [[0.98 * side, 0.18, 3.0], [0.98 * side, 0.18, 7.0], [0.98 * side, -0.12, 7.0], [0.98 * side, -0.12, 3.0]],
      '#e2574c',
    );
  }

  // Rotate, project, sort far-to-near, paint.
  const projected = faces.map((face) => {
    const rotated = face.pts.map((p) => rotatePoint(p, bank, tilt));
    const depth = rotated.reduce((sum, p) => sum + p[2], 0) / rotated.length;
    const normal = faceNormal(rotated[0], rotated[1], rotated[2]);
    const screen = rotated.map((p) => {
      const d = p[2] + depth0;
      return [cx + (p[0] * focal) / d, cy - (p[1] * focal) / d];
    });
    return { screen, depth, color: shadeHex(face.color, sunShade(normal)) };
  });
  projected.sort((a, b) => b.depth - a.depth);
  for (const face of projected) {
    ctx.fillStyle = face.color;
    ctx.beginPath();
    ctx.moveTo(face.screen[0][0], face.screen[0][1]);
    for (let i = 1; i < face.screen.length; i += 1) ctx.lineTo(face.screen[i][0], face.screen[i][1]);
    ctx.closePath();
    ctx.fill();
  }

  // Realism overlays, painted after the solid faces:
  // (a) a glossy sun streak along the fuselage spine — polished metal catching
  // the low sun; (b) a glass canopy with a sky reflection and a specular dot;
  // (c) faint panel lines across each wing.
  const spine = (z) => {
    const p = rotatePoint([0, 0.98, z], bank, tilt);
    const d = p[2] + depth0;
    return [cx + (p[0] * focal) / d, cy - (p[1] * focal) / d];
  };
  const spineA = spine(1.5);
  const spineB = spine(9.0);
  const streak = ctx.createLinearGradient(spineA[0], spineA[1], spineB[0], spineB[1]);
  streak.addColorStop(0, 'rgba(255,255,255,0)');
  streak.addColorStop(0.45, 'rgba(255,255,255,0.5)');
  streak.addColorStop(1, 'rgba(255,255,255,0.12)');
  ctx.strokeStyle = streak;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(spineA[0], spineA[1]);
  ctx.lineTo(spineB[0], spineB[1]);
  ctx.stroke();
  const canopyPts = [[0, 1.02, 6.2], [-0.55, 0.78, 6.2], [-0.5, 0.72, 8.6], [0, 0.95, 8.6]].map((p) => {
    const r = rotatePoint(p, bank, tilt);
    const d = r[2] + depth0;
    return [cx + (r[0] * focal) / d, cy - (r[1] * focal) / d];
  });
  const glass = ctx.createLinearGradient(canopyPts[1][0], canopyPts[1][1], canopyPts[3][0], canopyPts[3][1]);
  glass.addColorStop(0, 'rgba(190,225,247,0.95)');
  glass.addColorStop(0.5, 'rgba(70,110,160,0.95)');
  glass.addColorStop(1, 'rgba(22,41,74,0.95)');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(canopyPts[0][0], canopyPts[0][1]);
  for (let i = 1; i < canopyPts.length; i += 1) ctx.lineTo(canopyPts[i][0], canopyPts[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc((canopyPts[0][0] + canopyPts[2][0]) / 2 - 6, (canopyPts[0][1] + canopyPts[2][1]) / 2 - 4, 4, 0, Math.PI * 2);
  ctx.fill();
  for (const side of [-1, 1]) {
    const panel = [[0.7 * side, 0.28, 4.6], [8.0 * side, 0.28, 4.9]].map((p) => {
      const r = rotatePoint(p, bank, tilt);
      const d = r[2] + depth0;
      return [cx + (r[0] * focal) / d, cy - (r[1] * focal) / d];
    });
    ctx.strokeStyle = 'rgba(40,55,70,0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(panel[0][0], panel[0][1]);
    ctx.lineTo(panel[1][0], panel[1][1]);
    ctx.stroke();
  }

  // Propeller: a translucent disc at the nose plus two blurred blades, spinning
  // with the clock — the one moving part that sells the engine is running.
  const noseTip = rotatePoint([0, 0, 10.15], bank, tilt);
  const nd = noseTip[2] + depth0;
  const nx = cx + (noseTip[0] * focal) / nd;
  const ny = cy - (noseTip[1] * focal) / nd;
  const propR = (1.35 * focal) / nd;
  ctx.fillStyle = 'rgba(200,210,220,0.18)';
  ctx.beginPath();
  ctx.ellipse(nx, ny, propR, propR * 0.96, 0, 0, Math.PI * 2);
  ctx.fill();
  const ang = (timeMs / 60) % (Math.PI * 2);
  ctx.strokeStyle = 'rgba(60,70,80,0.35)';
  ctx.lineWidth = Math.max(2, propR * 0.09);
  for (const a of [ang, ang + Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(nx + Math.cos(a) * propR * 0.25, ny + Math.sin(a) * propR * 0.25);
    ctx.lineTo(nx + Math.cos(a) * propR, ny + Math.sin(a) * propR);
    ctx.stroke();
  }
  // Exhaust glow behind each nacelle at high throttle.
  if (throttle > 0.55) {
    const flicker = 0.5 + 0.5 * Math.sin(timeMs / 90);
    for (const side of [-1, 1]) {
      const e = rotatePoint([3.2 * side, -0.7, 3.9], bank, tilt);
      const ed = e[2] + depth0;
      const ex = cx + (e[0] * focal) / ed;
      const ey = cy - (e[1] * focal) / ed;
      ctx.fillStyle = `rgba(255,${Math.round(140 + 60 * flicker)},60,${0.5 + 0.3 * flicker})`;
      ctx.beginPath();
      ctx.ellipse(ex, ey, (0.35 * focal) / ed, (0.5 * focal) / ed, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Nav lights at the projected wingtips: red port, green starboard, white strobe on the fin.
  const tipL = rotatePoint([-8.0, 0.15, 5.0], bank, tilt);
  const tipR = rotatePoint([8.0, 0.15, 5.0], bank, tilt);
  const finTop = rotatePoint([0, 2.7, 1.1], bank, tilt);
  for (const [pt, color] of [[tipL, '#ff3b30'], [tipR, '#34d399']]) {
    const d = pt[2] + depth0;
    const x = cx + (pt[0] * focal) / d;
    const y = cy - (pt[1] * focal) / d;
    const halo = ctx.createRadialGradient(x, y, 1, x, y, 18);
    halo.addColorStop(0, color);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - 18, y - 18, 36, 36);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (Math.floor(timeMs / 500) % 2 === 0) {
    const d = finTop[2] + depth0;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + (finTop[0] * focal) / d, cy - (finTop[1] * focal) / d, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  return { noseX: nx, noseY: ny };
}

/**
 * A sky ring as a volumetric torus: a thick base stroke, a bright lit face,
 * shaded beads around the circumference (top lit, belly dark) and a highlight
 * arc on the sunlit quadrant. `centre` is the projected centre {x, y, scale,
 * forward}; `next` marks the gate the pilot is aiming for.
 */
export function drawRingTorus(ctx, centre, radius, isNext, timeMs) {
  const rr = radius * centre.scale * (isNext ? 1 + Math.sin(timeMs / 280) * 0.06 : 1);
  if (rr < 3) return;
  const tube = Math.max(2.5, rr * 0.16);
  ctx.save();
  ctx.globalAlpha = clamp(1.2 - centre.forward / 5200, 0.25, 1);
  // Beam down to the ground so a far gate still reads as a gate.
  // (The caller draws the beam; here we only draw the torus itself.)
  // Dark tube under-stroke, then the bright lit stroke.
  ctx.lineWidth = Math.max(3, tube * 2.4);
  ctx.strokeStyle = isNext ? 'rgba(120,60,10,0.9)' : 'rgba(10,60,80,0.9)';
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, rr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = Math.max(2, tube * 2.3);
  ctx.strokeStyle = isNext ? '#ffb454' : '#67e8f9';
  ctx.shadowColor = isNext ? '#ff9a2e' : '#22d3ee';
  ctx.shadowBlur = isNext ? 22 : 8;
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, rr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  // Shaded beads around the tube: bright on top, dark underneath — the volume cue.
  const beads = 24;
  for (let i = 0; i < beads; i += 1) {
    const a = (i / beads) * Math.PI * 2;
    const bx = centre.x + Math.cos(a) * rr;
    const by = centre.y + Math.sin(a) * rr;
    // Top of the ring (by < centre.y) catches the sun.
    const lit = 0.5 + 0.5 * Math.cos(a - -Math.PI / 2);
    const beadR = tube * (0.7 + 0.3 * lit);
    ctx.fillStyle = isNext
      ? `rgba(${Math.round(200 + 55 * lit)},${Math.round(110 + 80 * lit)},${Math.round(30 + 40 * lit)},0.95)`
      : `rgba(${Math.round(60 + 60 * lit)},${Math.round(180 + 60 * lit)},${Math.round(200 + 55 * lit)},0.95)`;
    ctx.beginPath();
    ctx.arc(bx, by, beadR, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sunlit highlight arc across the top-left quadrant.
  ctx.lineWidth = Math.max(1.5, tube * 0.55);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, rr, Math.PI * 0.95, Math.PI * 1.55);
  ctx.stroke();
  ctx.restore();
}

/**
 * A 3-D cloud puff: world position (wx, wy, wz) projected by the caller's
 * project(); a cluster of shaded spheres, bright on top, grey-blue below,
 * sized and faded by distance. Deterministic for a given world state.
 */
export function drawCloud3D(ctx, project, state, index) {
  const seeds = [
    [0.12, 0.30, 620], [0.55, 0.22, 1150], [0.85, 0.38, 1750], [0.30, 0.16, 2350],
    [0.68, 0.42, 2950], [0.05, 0.48, 3500], [0.45, 0.30, 900], [0.78, 0.20, 2100],
  ];
  const [fx, fy, fz] = seeds[index % seeds.length];
  const wx = state.plane.x + (fx - 0.5) * 2600 + Math.sin(state.plane.heading * 0.02 + index) * 200;
  const wz = state.plane.z + fz;
  const wy = 400 + fy * 160;
  const centre = project(state, wx, wy, wz);
  if (!centre || centre.forward < 150 || centre.forward > 4200) return;
  const s = centre.scale;
  const alpha = clamp(1.15 - centre.forward / 4200, 0.2, 0.85);
  const storm = state.mission.storm;
  const dusk = state.mission.dusk;
  const dawn = state.mission.dawn;
  const top = storm ? 'rgba(150,160,172,ALPHA)' : dusk ? 'rgba(255,205,200,ALPHA)' : dawn ? 'rgba(255,225,205,ALPHA)' : 'rgba(255,255,255,ALPHA)';
  const bottom = storm ? 'rgba(70,80,95,ALPHA)' : dusk ? 'rgba(150,110,140,ALPHA)' : dawn ? 'rgba(230,170,160,ALPHA)' : 'rgba(200,215,230,ALPHA)';
  const puffs = [[0, 0, 1], [-0.9, 0.25, 0.7], [0.9, 0.3, 0.75], [-0.45, -0.3, 0.6], [0.5, -0.25, 0.65]];
  for (const [dx, dy, r] of puffs) {
    const px = centre.x + dx * 34 * s;
    const py = centre.y + dy * 20 * s;
    const pr = Math.max(3, r * 26 * s);
    const grad = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.4, pr * 0.1, px, py, pr);
    grad.addColorStop(0, top.replace('ALPHA', String(alpha)));
    grad.addColorStop(1, bottom.replace('ALPHA', String(alpha * 0.9)));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
}
