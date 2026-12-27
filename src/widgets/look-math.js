// The look widget's screen turn (tc-look.js), apart so it can be tested without a browser (test/look.test.ts). A
// direction in the device's own axes (x right, y up the screen as the phone is held upright) onto the screen as it is
// shown: `turn` is the screen's turn (screenTurn below) in radians, the angle the phone is turned counter-clockwise
// from upright (90 when its top points left). Turned that way, the screen's up is the device's +x and its right the
// device's -y. This turned the other way, so a landscape view was half a turn off: tilting up moved the sky the wrong
// way.
export function onScreen(x, y, turn) {
  const c = Math.cos(turn), s = Math.sin(turn);
  return { sx: x * c - y * s, sy: x * s + y * c };
}

// How far the screen is turned from upright, in degrees counter-clockwise (0, 90, 180 or 270; 90 with the phone's top
// pointing left): what `turn` above is made from. screen.orientation.angle says it, but Safari on iPhone and iPad has
// had it wrong (WebKit bug 254863: 90 where the phone is turned the other way; bug 269630: an iPad upright says 90),
// and a view drawn from it sits a quarter or half turn off. Where the older window.orientation is there (it is on
// iPhone and iPad, 90 and -90 by the same convention, and has stayed right) it is the one believed. Every reader of
// the screen's turn asks here (tc-look's view and its state; an app's own overlay).
/** @param {{ orientation?: unknown, screen?: { orientation?: { angle?: unknown } } }} [w] the window; a test gives its own
 *  @returns {number} */
export function screenTurn(w = globalThis) {
  const whole = (/** @type {unknown} */ a) => (typeof a === "number" && Number.isFinite(a) ? ((Math.round(a) % 360) + 360) % 360 : null);
  return whole(w.orientation) ?? whole(w.screen?.orientation?.angle) ?? 0;
}

// The ground below the horizon as a polygon on the screen. The horizon's plane passes through the camera, so its
// picture is a straight line and the ground is the screen on one side of it: the W by H rectangle cut by that line. R
// is device-to-earth (row by row), so the earth's up in the device's axes is its last row; a pixel is ground when its
// ray, (sx, sy, -1) turned back from the screen into the device's axes, points below that plane. `f` is the focal
// length in pixels (the zoom in it). Returns the corners, [] when the ground is out of view.
export function groundPolygon(R, turn, f, W, H) {
  const c = Math.cos(turn), s = Math.sin(turn), u0 = R[6], u1 = R[7], u2 = R[8];
  const up = (X, Y) => { const sx = (X - W / 2) / f, sy = -(Y - H / 2) / f; return (sx * c + sy * s) * u0 + (-sx * s + sy * c) * u1 - u2; };
  const corners = [[0, 0], [W, 0], [W, H], [0, H]], poly = [];
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4], da = up(a[0], a[1]), db = up(b[0], b[1]);
    if (da < 0) poly.push(a);
    if ((da < 0) !== (db < 0)) { const t = da / (da - db); poly.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
  }
  return poly.length > 2 ? poly : [];
}

// Paths that run out of view. A direction in the camera's own axes (x right, y up, z out of the screen, so a point
// ahead has z < 0) is drawn only in front of the camera: a segment from a point ahead to one behind is cut where it
// crosses the plane `near` in front of the lens, so a path half behind the phone runs to the edge of the picture
// instead of stopping short of it (the last point ahead was where it stopped, and one near the plane, projected far
// off the screen, was dropped). Returns the pieces in front, each a list of [x, y, z].
export function clipRuns(pts, near = 0.05) {
  const runs = []; let run = [];
  const ahead = (p) => p[2] <= -near;
  const cut = (a, b) => { const t = (-near - a[2]) / (b[2] - a[2]); return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), -near]; };
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = i ? pts[i - 1] : null;
    if (ahead(p)) {
      if (q && !ahead(q)) run.push(cut(q, p));
      run.push(p);
    } else if (q && ahead(q)) {
      run.push(cut(q, p));
      runs.push(run); run = [];
    }
  }
  if (run.length) runs.push(run);
  return runs.filter((r) => r.length > 1);
}

// A closed shape (a ring drawn filled) cut to the part in front of the camera, the same plane: one polygon, or [].
export function clipPolygon(pts, near = 0.05) {
  const out = [];
  const ahead = (p) => p[2] <= -near;
  const cut = (a, b) => { const t = (-near - a[2]) / (b[2] - a[2]); return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), -near]; };
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    if (ahead(a)) out.push(a);
    if (ahead(a) !== ahead(b)) out.push(cut(a, b));
  }
  return out.length > 2 ? out : [];
}

// iPhone's compass heading (webkitCompassHeading) is good with the camera near the horizon and turns over when the
// phone points high, so the view spun half round as one looked up. Its alpha comes from the gyroscope, smooth at
// every angle, but from an arbitrary zero. So the offset between the two is learnt while the camera is within `band`
// degrees of the horizon, eased so the compass's jitter is calmed too, and the heading used everywhere is alpha plus
// that offset. `ofs` is the offset learnt so far (null at first), `compass` the compass's alpha (360 less its
// heading), `elev` the camera's height above the horizon. Returns { a, ofs }: the alpha to use, and the offset to
// keep.
export function anchorHeading(ofs, compass, alpha, elev, band = 35) {
  const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180, n = (d) => ((d % 360) + 360) % 360;
  if (Math.abs(elev) <= band) {
    const seen = n(compass - alpha);
    const d = ofs == null ? 0 : wrap(seen - ofs);
    ofs = ofs == null || Math.abs(d) > 60 ? seen : n(ofs + d * 0.1);   // a big jump (the compass re-calibrated) is taken at once
  }
  return { a: ofs == null ? n(compass) : n(alpha + ofs), ofs };
}

// A blend of two rotation matrices, element by element, is not quite a rotation (it shrinks between two far apart), and
// the drawing skews with it. Its columns (the device's axes in the earth's) made unit and square again, row by row.
export function orthonormal(R) {
  const z = [R[2], R[5], R[8]], y = [R[1], R[4], R[7]];
  const nz = Math.hypot(...z) || 1; for (let i = 0; i < 3; i++) z[i] /= nz;
  const d = y[0] * z[0] + y[1] * z[1] + y[2] * z[2]; for (let i = 0; i < 3; i++) y[i] -= d * z[i];
  const ny = Math.hypot(...y) || 1; for (let i = 0; i < 3; i++) y[i] /= ny;
  const x = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]];
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

// The widest the view may zoom out: below 1x the picture shrinks in the middle and the drawing runs on past it, up to
// `widest` degrees across the long side.
export function minZoom(fovLong, asked, widest = 150) {
  const floor = Math.tan((fovLong / 2) * Math.PI / 180) / Math.tan((widest / 2) * Math.PI / 180);
  return Math.min(1, Math.max(floor, Number(asked) || 1));
}

// Level: how far to turn the view, picture and drawing together, so the horizon lies flat on the screen however the
// phone is twisted about the camera's line of sight. The earth's up, in the device's axes, is R's last row; flattened
// onto the screen it is (R[6], R[7]) (the screen is square to the line of sight, so its part along the line drops
// out), and the view is turned until that points straight up the screen. Its length is the cosine of the camera's
// elevation: looking straight up there is no horizon and no "level", so the turn fades out between fadeFrom and
// fadeTo degrees up (or down). Returns the turn in radians, counter-clockwise, to add to the screen's own turn.
export function levelTurn(R, turn, fadeFrom = 60, fadeTo = 80) {
  const { sx, sy } = onScreen(R[6], R[7], turn);
  const len = Math.hypot(sx, sy);
  if (len < 1e-6) return 0;
  const lo = Math.cos(fadeTo * Math.PI / 180), hi = Math.cos(fadeFrom * Math.PI / 180);
  const w = Math.max(0, Math.min(1, (len - lo) / (hi - lo)));
  const d = Math.atan2(sx, sy);   // the earth's up, clockwise from the screen's up: turning the view back by it levels it
  return d * w;
}
