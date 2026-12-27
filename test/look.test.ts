// The look widget's screen turn (src/widgets/look-math.js): a phone held in landscape sees the sky the right way up.
import { expect, test } from "bun:test";
import { anchorHeading, clipPolygon, clipRuns, groundPolygon, levelTurn, minZoom, onScreen, orthonormal, screenTurn } from "../src/widgets/look-math.js";

const R = Math.PI / 180;
const close = (a: { sx: number; sy: number }, b: { sx: number; sy: number }) => { expect(a.sx).toBeCloseTo(b.sx, 9); expect(a.sy).toBeCloseTo(b.sy, 9); };

test("upright, the device's axes are the screen's", () => close(onScreen(0.3, 0.2, 0), { sx: 0.3, sy: 0.2 }));

test("turned counter-clockwise (angle 90, top to the left): the device's right is the screen's up", () => {
  close(onScreen(1, 0, 90 * R), { sx: 0, sy: 1 });     // a point off the device's right side is above the middle
  close(onScreen(0, 1, 90 * R), { sx: -1, sy: 0 });    // off the device's top, which now points left, is left
});

test("turned clockwise (angle 270, top to the right): the device's left is the screen's up", () => {
  close(onScreen(-1, 0, 270 * R), { sx: 0, sy: 1 });
  close(onScreen(0, 1, 270 * R), { sx: 1, sy: 0 });
});

test("upside down (angle 180): everything flips", () => close(onScreen(0.3, 0.2, 180 * R), { sx: -0.3, sy: -0.2 }));

// the ground below the horizon: R as tc-look's aim() makes it, a phone upright facing north, raised `el` degrees
const aimNorth = (el: number) => { const c = Math.cos(el * R), s = Math.sin(el * R); return [1, 0, 0, 0, -s, -c, 0, c, -s]; };
const ys = (p: number[][]) => p.map(([, y]) => y);

test("level, the ground is the lower half of the screen", () => {
  const p = groundPolygon(aimNorth(0), 0, 500, 400, 800);
  expect(Math.min(...ys(p))).toBeCloseTo(400, 6);
  expect(Math.max(...ys(p))).toBeCloseTo(800, 6);
});

test("raised 20 degrees, the horizon drops f * tan 20 below the middle; raised past the view, no ground", () => {
  const p = groundPolygon(aimNorth(20), 0, 500, 400, 800);
  expect(Math.min(...ys(p))).toBeCloseTo(400 + 500 * Math.tan(20 * R), 6);
  expect(groundPolygon(aimNorth(60), 0, 500, 400, 800)).toEqual([]);
});

test("pointed down, all ground; in landscape (angle 90), the ground is still at the bottom of the screen", () => {
  expect(groundPolygon(aimNorth(-60), 0, 500, 400, 800).length).toBe(4);
  // a phone level in landscape, its top to the left: the device as upright, the earth's up along the device's +x
  const land = [0, -1, 0, 0, 0, -1, 1, 0, 0];
  const p = groundPolygon(land, 90 * R, 500, 800, 400);
  expect(Math.min(...ys(p))).toBeCloseTo(200, 6);
});

// A path half behind the camera runs to where it leaves the view, not to its last point ahead
test("a path crossing behind the camera is cut at the plane in front of the lens", () => {
  const runs = clipRuns([[-1, 0, -1], [0, 0, -1], [1, 0, 1], [2, 0, -1]]);
  expect(runs.length).toBe(2);
  expect(runs[0].length).toBe(3);
  expect(runs[0][2][2]).toBeCloseTo(-0.05, 9);           // cut at the near plane, between (0,0,-1) and (1,0,1)
  expect(runs[0][2][0]).toBeCloseTo(0.475, 9);
  expect(runs[1][0][2]).toBeCloseTo(-0.05, 9);
  expect(clipRuns([[0, 0, 1], [1, 0, 2]])).toEqual([]);   // all behind
  expect(clipRuns([[0, 0, -1], [1, 0, -2]]).length).toBe(1);
});

test("a filled shape half behind keeps its part ahead, closed", () => {
  const sq = [[-1, -1, -1], [1, -1, 1], [1, 1, 1], [-1, 1, -1]];
  const poly = clipPolygon(sq);
  expect(poly.length).toBe(4);
  for (const p of poly) expect(p[2]).toBeLessThanOrEqual(-0.05 + 1e-9);
  expect(clipPolygon(sq.map(([x, y, z]) => [x, y, Math.abs(z) + 1]))).toEqual([]);
});

test("the heading is the gyroscope's, anchored to the compass near the horizon", () => {
  let h = anchorHeading(null, 100, 30, 10);               // first reading near the horizon: offset 70
  expect(h.a).toBeCloseTo(100, 9); expect(h.ofs).toBeCloseTo(70, 9);
  h = anchorHeading(h.ofs, 100 + 180, 40, 70);            // pointed high: the compass turned over, the gyro moved 10
  expect(h.a).toBeCloseTo(110, 9); expect(h.ofs).toBeCloseTo(70, 9);
  h = anchorHeading(h.ofs, 112, 40, 0);                   // back near the horizon, the compass a little off: eased
  expect(h.ofs).toBeCloseTo(70.2, 9);
  expect(anchorHeading(null, 200, 0, 80)).toEqual({ a: 200, ofs: null });   // nothing learnt yet: the compass as it is
});

test("a blended matrix is made a rotation again; zoom out stops at 150 degrees across", () => {
  const a = [1, 0, 0, 0, 1, 0, 0, 0, 1], b = [0, 1, 0, -1, 0, 0, 0, 0, 1];   // a quarter turn about up
  const m = orthonormal(a.map((v, i) => (v + b[i]) / 2));
  const col = (k: number) => [m[k], m[3 + k], m[6 + k]];
  for (const k of [0, 1, 2]) expect(Math.hypot(...col(k))).toBeCloseTo(1, 9);
  expect(col(0)[0] * col(1)[0] + col(0)[1] * col(1)[1] + col(0)[2] * col(1)[2]).toBeCloseTo(0, 9);
  expect(minZoom(72, "0.5")).toBe(0.5);
  expect(minZoom(72, "0.01")).toBeCloseTo(Math.tan(36 * R) / Math.tan(75 * R), 9);
  expect(minZoom(72, null)).toBe(1);
});

test("Level turns the view so the earth's up points up the screen, and lets go looking straight up", () => {
  // a phone upright, camera north and `el` up, twisted `roll` about the camera's line of sight (device z)
  const held = (el: number, roll: number) => {
    const e = el * R, f = [0, Math.cos(e), Math.sin(e)], up = [0, -Math.sin(e), Math.cos(e)], r = [1, 0, 0];
    const A = [r[0], up[0], -f[0], r[1], up[1], -f[1], r[2], up[2], -f[2]];
    const c = Math.cos(roll * R), s = Math.sin(roll * R), Z = [c, -s, 0, s, c, 0, 0, 0, 1];
    return [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => A[3 * i] * Z[j] + A[3 * i + 1] * Z[3 + j] + A[3 * i + 2] * Z[6 + j]));
  };
  for (const [roll, turn] of [[0, 0], [15, 0], [-40, 0], [25, Math.PI / 2], [170, 0]]) {
    const m = held(10, roll), d = levelTurn(m, turn);
    const { sx, sy } = onScreen(m[6], m[7], turn + d);
    expect(sx).toBeCloseTo(0, 9);
    expect(sy).toBeGreaterThan(0);
  }
  expect(levelTurn(held(10, 0), 0)).toBeCloseTo(0, 9);              // held level: nothing to do
  expect(Math.abs(levelTurn(held(10, 20), 0))).toBeCloseTo(20 * R, 9);
  expect(levelTurn(held(85, 20), 0)).toBeCloseTo(0, 9);             // nearly straight up: no horizon, no turn
  const mid = Math.abs(levelTurn(held(70, 20), 0)) / (20 * R);
  expect(mid).toBeGreaterThan(0.2); expect(mid).toBeLessThan(0.8);  // fading between 60 and 80 degrees
});

// The screen's turn, with Safari's wrong screen.orientation.angle not believed (WebKit bugs 254863, 269630)
test("the screen's turn is screen.orientation.angle where that is all there is", () => {
  for (const a of [0, 90, 180, 270]) expect(screenTurn({ screen: { orientation: { angle: a } } })).toBe(a);
  expect(screenTurn({})).toBe(0);
  expect(screenTurn({ screen: {} })).toBe(0);
});
test("on iPhone and iPad window.orientation is believed over a wrong angle", () => {
  expect(screenTurn({ orientation: -90, screen: { orientation: { angle: 90 } } })).toBe(270);   // bug 254863: turned the other way
  expect(screenTurn({ orientation: 0, screen: { orientation: { angle: 90 } } })).toBe(0);       // bug 269630: an iPad upright
  expect(screenTurn({ orientation: 90, screen: { orientation: { angle: 90 } } })).toBe(90);     // where they agree, nothing changes
  expect(screenTurn({ orientation: 180 })).toBe(180);
  expect(screenTurn({ orientation: -90 })).toBe(270);
});
test("a window.orientation that is not a number is passed over", () => {
  expect(screenTurn({ orientation: undefined, screen: { orientation: { angle: 270 } } })).toBe(270);
  expect(screenTurn({ orientation: NaN, screen: { orientation: { angle: 180 } } })).toBe(180);
});
