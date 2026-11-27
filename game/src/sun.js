// The sun and the shadows it throws, as pure functions of the mission and the
// heading: render.js draws what these return, so the dawn patrol gets a low sun
// on the left and long shadows to the right, the dusk run a sun dead ahead, and
// the storm a pale disc behind cloud. No drawing and no browser in here — the
// same inputs always give the same sun, so a staged screenshot is deterministic.

/**
 * Where the sun sits and how it looks for this mission. `horizonY` is the
 * screen line of the horizon. Returns the disc centre, the glow colours, and
 * whether to paint a solid disc and a horizontal flare streak.
 */
export function sunFor(mission, headingDeg, horizonY) {
  const ahead = 640 + Math.sin((headingDeg * Math.PI) / 180) * 900;
  if (mission.dawn) {
    return {
      // Low and to the left, so the cover frame balances sun left, ring right —
      // high enough to clear the ridge crest, which would otherwise paint over it.
      x: ahead - 520,
      y: horizonY - 100,
      core: 'rgba(255,196,100,0.98)',
      halo: 'rgba(255,150,80,0.55)',
      glowRadius: 190,
      disc: true,
      discColor: '#ffd98a',
      discRadius: 26,
      flare: true,
    };
  }
  if (mission.dusk) {
    return {
      x: ahead,
      y: horizonY - 60,
      core: 'rgba(255,196,100,0.98)',
      halo: 'rgba(255,150,80,0.5)',
      glowRadius: 190,
      disc: true,
      discColor: '#ffd98a',
      discRadius: 26,
      flare: true,
    };
  }
  if (mission.storm) {
    return {
      x: ahead,
      y: 110,
      core: 'rgba(230,235,240,0.5)',
      halo: 'rgba(200,210,220,0.18)',
      glowRadius: 130,
      disc: false,
      discColor: '',
      discRadius: 0,
      flare: false,
    };
  }
  return {
    x: ahead,
    y: 110,
    core: 'rgba(255,250,220,0.95)',
    halo: 'rgba(255,244,200,0.4)',
    glowRadius: 130,
    disc: false,
    discColor: '',
    discRadius: 0,
    flare: false,
  };
}

/**
 * The long-shadow vector for this mission, in screen space, as a multiple of
 * the thing casting it: { dx, dy, alpha }, or null when the light is high and
 * the shadows are short. At dawn the sun is low in the west, so shadows run
 * long to the right and slightly down the frame.
 */
export function shadowFor(mission) {
  if (mission.dawn) return { dx: 4.5, dy: 0.9, alpha: 0.22 };
  return null;
}
