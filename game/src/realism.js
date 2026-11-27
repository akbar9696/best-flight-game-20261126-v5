// Realism helpers for Meridian Sky Courier V: the coat of paint that makes the
// valley read like a photograph instead of a flat cartoon. All Canvas 2D, no
// images, no network, no library — every effect is layered gradients, soft
// alpha and deterministic noise, so a staged screenshot replays the same frame
// for the same seed. Pure functions of their inputs (plus the clock, exactly
// like the existing rain animation), so determinism is untouched.

import { hash2, noise1 } from './random.js';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbStr(r, g, b, a) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return a === undefined ? `rgb(${c(r)},${c(g)},${c(b)})` : `rgba(${c(r)},${c(g)},${c(b)},${a})`;
}

/** Blend hex a toward hex b by t (0..1), returned as an rgb() string. */
export function blendHex(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  return rgbStr(ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t);
}

/** Five-stop dawn/day/dusk/storm skies: deep zenith, mid sky, warm band, horizon haze. */
export function skyStops(mission) {
  if (mission.storm) return ['#2e3a47', '#4d5f70', '#6f8598', '#93a8b5', '#b8c6cf'];
  if (mission.dusk) return ['#1d1b45', '#4a2d63', '#8a3f6d', '#d96a6a', '#f7a45e'];
  if (mission.dawn) return ['#2e4a7d', '#6f7fb0', '#c98d9a', '#f2a56b', '#ffd9a0'];
  return ['#3f7fd0', '#6fa8e0', '#9cc8ee', '#cfe8f7', '#eaf6fd'];
}

/** Warm haze colour hugging the horizon, per mission. */
export function hazeColor(mission) {
  if (mission.storm) return '#aebec9';
  if (mission.dusk) return '#e88a6d';
  if (mission.dawn) return '#ffd9a0';
  return '#cfe8f7';
}

/**
 * Paint a realistic sky: a five-stop vertical gradient, a wide soft sun glow
 * (three nested radial gradients: haze, halo, core), a soft-edged sun disc,
 * a warm haze band above the horizon, and thin high cirrus drawn as several
 * faint offset streaks so no single hard edge shows.
 */
export function paintSky(ctx, width, horizonY, mission, sun, timeMs, headingDeg) {
  const stops = skyStops(mission);
  const gradient = ctx.createLinearGradient(0, 0, 0, horizonY + 60);
  gradient.addColorStop(0, stops[0]);
  gradient.addColorStop(0.38, stops[1]);
  gradient.addColorStop(0.62, stops[2]);
  gradient.addColorStop(0.84, stops[3]);
  gradient.addColorStop(1, stops[4]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, horizonY + 60);
  // Sun glow: a wide wash of warm haze first, then the halo, then the core.
  const wide = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, sun.glowRadius * 2.4);
  wide.addColorStop(0, sun.halo);
  wide.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = wide;
  ctx.fillRect(sun.x - sun.glowRadius * 2.4, sun.y - sun.glowRadius * 2.4, sun.glowRadius * 4.8, sun.glowRadius * 4.8);
  const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, sun.glowRadius);
  glow.addColorStop(0, sun.core);
  glow.addColorStop(0.35, sun.halo);
  glow.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sun.x - sun.glowRadius, sun.y - sun.glowRadius, sun.glowRadius * 2, sun.glowRadius * 2);
  // Soft-edged sun disc: bright core fading to transparent, not a flat coin.
  if (sun.disc) {
    const disc = ctx.createRadialGradient(sun.x, sun.y, 1, sun.x, sun.y, sun.discRadius * 1.6);
    disc.addColorStop(0, '#fff6d8');
    disc.addColorStop(0.55, sun.discColor);
    disc.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, sun.discRadius * 1.6, 0, Math.PI * 2);
    ctx.fill();
    // Long low flare, soft at both ends.
    const flare = ctx.createLinearGradient(sun.x - 300, sun.y, sun.x + 300, sun.y);
    flare.addColorStop(0, 'rgba(255,210,140,0)');
    flare.addColorStop(0.5, 'rgba(255,210,140,0.4)');
    flare.addColorStop(1, 'rgba(255,210,140,0)');
    ctx.fillStyle = flare;
    ctx.fillRect(sun.x - 300, sun.y - 2, 600, 4);
  }
  // Haze band: the horizon breathes warm light, softening where sky meets land.
  const haze = ctx.createLinearGradient(0, horizonY - 46, 0, horizonY + 40);
  haze.addColorStop(0, 'rgba(255,220,170,0)');
  haze.addColorStop(0.6, hazeColor(mission));
  haze.addColorStop(1, 'rgba(255,220,170,0)');
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizonY - 46, width, 86);
  ctx.globalAlpha = 1;
  // High cirrus: each streak is three faint offset ellipses, so the edge
  // dissolves instead of reading as a painted white bar.
  const streakTint = mission.dusk || mission.dawn ? '255,190,170' : '255,255,255';
  for (let i = 0; i < 6; i += 1) {
    const drift = ((i * 613 + headingDeg * 9 + timeMs * 0.004) % 1500) - 110;
    const cy = 30 + (i % 3) * 26;
    const len = 150 + (i % 2) * 60;
    for (const [dy, alpha] of [[-3, 0.16], [0, 0.28], [3, 0.14]]) {
      ctx.fillStyle = `rgba(${streakTint},${alpha})`;
      ctx.beginPath();
      ctx.ellipse(drift, cy + dy, len, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * A natural ground colour for one terrain quad: two greens and an olive/khaki
 * mixed by fine 2-D noise, so neighbouring fields read as real farmland with
 * mottled grass instead of flat coloured tiles. `fine` is a per-quad noise
 * value 0..1; `tones` are [deep, mid, light, dry] hex colours. Returns HEX —
 * the caller blends it again with the haze, so it must stay in hex space
 * (an rgb() string here would poison the next blend, the way v4's shadeHex
 * bug did: invalid fillStyle, dark ground).
 */
export function terrainTone(tones, fine, sunFace) {
  const mix = (a, b, t) => {
    const ca = hexRgb(a);
    const cb = hexRgb(b);
    return [ca[0] + (cb[0] - ca[0]) * t, ca[1] + (cb[1] - ca[1]) * t, ca[2] + (cb[2] - ca[2]) * t];
  };
  const toHex = (rgb) => {
    const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return `#${c(rgb[0])}${c(rgb[1])}${c(rgb[2])}`;
  };
  let rgb = fine < 0.45
    ? mix(tones[0], tones[1], fine / 0.45)
    : mix(tones[1], tones[2], (fine - 0.45) / 0.55);
  // Dry grass patches where the noise runs hot.
  if (fine > 0.82) rgb = mix(toHex(rgb), tones[3], (fine - 0.82) / 0.18);
  return toHex([rgb[0] * sunFace, rgb[1] * sunFace, rgb[2] * sunFace]);
}

/** Atmospheric perspective: fade a colour toward the horizon haze by `fog` (0..1). */
export function hazeFade(ctx, color, haze, fog) {
  return blendHex(color, haze, fog);
}

/**
 * A soft shadow: three concentric radial-gradient ellipses, dark in the middle
 * and transparent at the edge — a blurred contact shadow, never a hard disc.
 */
export function softShadow(ctx, x, y, rx, ry, alpha) {
  for (const [scale, a] of [[1, alpha], [0.66, alpha * 0.7], [0.36, alpha * 0.55]]) {
    const grad = ctx.createRadialGradient(x, y, 1, x, y, rx * scale);
    grad.addColorStop(0, `rgba(0,0,0,${a})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, rx * scale, ry * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * One tree as a living canopy, not a triangle: a dark trunk hint, then three
 * overlapping radial-gradient puffs (shadowed base, lit mid, bright top) so
 * the crown has volume, plus a soft ground shadow stretched toward the sun.
 */
export function drawRealTree(ctx, x, y, s, mission, shadow) {
  const storm = mission.storm;
  const dusk = mission.dusk;
  const dawn = mission.dawn;
  if (shadow) {
    ctx.fillStyle = `rgba(20,20,10,${shadow.alpha * 0.8})`;
    ctx.beginPath();
    ctx.ellipse(x + s * shadow.dx * 0.5, y + s * 0.3, s * 1.5, s * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Trunk.
  ctx.fillStyle = storm ? '#241d16' : '#4a3626';
  ctx.fillRect(x - s * 0.12, y - s * 0.5, s * 0.24, s * 0.6);
  const base = storm ? '#1d2b20' : dusk ? '#24331f' : '#24401f';
  const mid = storm ? '#2c4030' : dusk ? '#35512c' : '#2f5d2a';
  const top = storm ? '#3d5a40' : dusk ? '#4a6b35' : dawn ? '#5d7d33' : '#4a7d33';
  const puffs = [
    [-0.45, -0.5, 0.72, base],
    [0.45, -0.45, 0.68, base],
    [0, -1.05, 0.8, mid],
    [-0.25, -1.35, 0.55, top],
    [0.3, -1.25, 0.5, top],
  ];
  for (const [dx, dy, r, color] of puffs) {
    const px = x + dx * s;
    const py = y + dy * s;
    const pr = r * s;
    const grad = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.4, pr * 0.1, px, py, pr);
    grad.addColorStop(0, color);
    grad.addColorStop(1, base);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sun-kissed rim on the crown's lit side.
  ctx.fillStyle = dawn || dusk ? 'rgba(255,200,130,0.35)' : 'rgba(220,240,190,0.3)';
  ctx.beginPath();
  ctx.arc(x - s * 0.2, y - s * 1.35, s * 0.32, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * A realistic cloud: 11 overlapping radial-gradient puffs with soft edges,
 * bright warm tops and cool shadowed bellies, alpha fading with distance.
 * No hard circles — each puff dissolves into the sky around it.
 */
export function drawRealCloud(ctx, project, state, index) {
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
  const alpha = clamp(1.15 - centre.forward / 4200, 0.2, 0.8);
  const storm = state.mission.storm;
  const dusk = state.mission.dusk;
  const dawn = state.mission.dawn;
  const top = storm ? [168, 178, 190] : dusk ? [255, 205, 198] : dawn ? [255, 226, 205] : [255, 255, 255];
  const bottom = storm ? [74, 84, 98] : dusk ? [148, 106, 138] : dawn ? [228, 168, 158] : [198, 214, 230];
  // Irregular silhouette: puffs of different sizes, denser in the middle.
  const puffs = [
    [0, -0.25, 1.0, 0.95], [-0.85, 0.05, 0.72, 0.8], [0.85, 0.1, 0.78, 0.82],
    [-0.45, 0.35, 0.62, 0.7], [0.45, 0.4, 0.66, 0.72], [0, 0.45, 0.7, 0.68],
    [-1.25, 0.3, 0.45, 0.5], [1.3, 0.35, 0.48, 0.52], [-0.2, -0.6, 0.55, 0.75],
    [0.35, -0.55, 0.5, 0.7], [0, 0, 0.85, 0.6],
  ];
  for (const [dx, dy, r, a] of puffs) {
    const px = centre.x + dx * 30 * s;
    const py = centre.y + dy * 17 * s;
    const pr = Math.max(3, r * 24 * s);
    // Top-lit: the gradient's bright point sits up-left, fading to the belly.
    const grad = ctx.createRadialGradient(px - pr * 0.35, py - pr * 0.45, pr * 0.08, px, py, pr);
    grad.addColorStop(0, rgbStr(top[0], top[1], top[2], alpha * a));
    grad.addColorStop(0.65, rgbStr((top[0] + bottom[0]) / 2, (top[1] + bottom[1]) / 2, (top[2] + bottom[2]) / 2, alpha * a * 0.9));
    grad.addColorStop(1, rgbStr(bottom[0], bottom[1], bottom[2], 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Fine mottling for one terrain quad: a handful of deterministic speckles in
 * a slightly darker/lighter tone, so close ground has grass texture instead
 * of a flat fill. Only for near quads (the caller gates on distance).
 */
export function speckleGround(ctx, p00, p10, p11, p01, row, col, dark) {
  ctx.fillStyle = dark ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.08)';
  for (let k = 0; k < 5; k += 1) {
    const u = hash2(row * 7 + k, col * 3 + k, 83);
    const v = hash2(row * 5 + k, col * 11 + k, 97);
    const x = p00.x + (p10.x - p00.x) * u + (p01.x - p00.x) * v * 0.4;
    const y = p00.y + (p11.y - p00.y) * v + (p01.y - p00.y) * u * 0.3;
    ctx.beginPath();
    ctx.arc(x, y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Deterministic 2-D value noise in 0..1, from the shared hash (for terrain mottling). */
export function fineNoise(x, z) {
  return noise1(x * 0.021 + z * 0.013, 41) * 0.6 + noise1(x * 0.11 + z * 0.07, 43) * 0.4;
}
