// The walk (widgets/cel-engine.js: paths.walk and links.walk) outside the browser: both are plain functions of the
// root's state, so a made-up ground and a made-up character are enough. Its own pace, the fall and the landing, the
// turn before the edge, and a foot that stays where it was put down while its leg carries the body.
//   bun test ./test
import { describe, expect, test } from "bun:test";
import { links, paths } from "../src/widgets/cel-engine.js";

interface WalkRoot { x: number; y: number; vx: number; vy: number; face: number; th?: number; air?: number; ground?: number; wp?: number; stride?: number; [k: string]: unknown }
interface WalkEnv { bounds: { left: number; top: number; right: number; bottom: number }; under(x: number, y: number): { r: { top: number } } | null }
interface WalkChar { radius: number; feet: number; scale: number; faceSign: number; event(name: string): void }
interface Turned { wa?: number; th?: number; sx?: number; sy?: number }
const walkPath = paths.walk as unknown as (c: WalkRoot, env: WalkEnv, dt: number, p: Record<string, unknown>, ch: WalkChar) => WalkRoot;
const slidePath = paths.slide as unknown as (c: WalkRoot, env: WalkEnv, dt: number, p: Record<string, unknown>, ch: WalkChar) => WalkRoot;
const rollPath = paths.roll as unknown as (c: WalkRoot, env: WalkEnv, dt: number, p: Record<string, unknown>, ch: WalkChar) => WalkRoot;
const wheelLink = links.wheel as unknown as (n: unknown, c: WalkRoot, env: unknown, dt: number, p: Record<string, unknown>) => { th: number };
const walkLink = links.walk as unknown as (n: { px: number; py: number; wa?: number }, c: WalkRoot, env: unknown, dt: number, p: Record<string, unknown>, ch?: unknown) => Turned;

const DEG = Math.PI / 180;
const env = (tops: { left: number; right: number; top: number }[] = []): WalkEnv => ({
  bounds: { left: 0, top: 0, right: 400, bottom: 200 },
  under: (x, y) => { const hit = tops.filter((r) => x > r.left - 10 && x < r.right + 10 && r.top > y).sort((a, b) => a.top - b.top)[0]; return hit ? { r: hit } : null; },
});
const char = (over: Partial<WalkChar> = {}) => { const said: string[] = []; const ch: WalkChar = { radius: 30, feet: 20, scale: 0.5, faceSign: 1, event: (n) => { said.push(n); }, ...over }; return { ch, said }; };
const root = (over: Partial<WalkRoot> = {}): WalkRoot => ({ x: 100, y: 140, vx: 1.6, vy: 0, face: 1, th: 0, air: 0, ground: 0, ...over });
const P = { speed: 1, stride: 20, baseline: 0.8 };               // the ground line is at 160, so the root rests at 140
const run = (c: WalkRoot, n: number, p = P, e = env(), who = char()) => { for (let i = 0; i < n; i++) c = walkPath(c, e, 1, p, who.ch); return c; };

describe("the walk path", () => {
  test("keeps its own pace, whatever speed it was left with", () => {
    expect(run(root({ vx: 9 }), 60).vx).toBeCloseTo(1, 3);
    expect(run(root({ vx: 0.2 }), 60).vx).toBeCloseTo(1, 3);
    expect(run(root({ x: 300, vx: -7 }), 80).vx).toBeCloseTo(-1, 3);
  });

  test("counts its steps by the ground it covers", () => {
    const a = run(root({ vx: 1 }), 30), b = run(a, 40);
    expect(b.wp! - a.wp!).toBeCloseTo((b.x - a.x) / P.stride, 6);
    expect(b.stride).toBe(P.stride / 0.5);                        // in the rig's units: screen px over the scale
    const left = char({ faceSign: -1 });
    expect(walkPath(root(), env(), 1, P, left.ch).stride).toBe(-P.stride / 0.5);
  });

  test("falls to the ground from where it was let go, lands once, and walks on", () => {
    const who = char();
    let c = root({ y: 40, vx: 3, air: 1, ground: 0 });
    const ys: number[] = [];
    let frames = 0;
    while (frames < 200 && !who.said.length) { c = walkPath(c, env(), 1, P, who.ch); ys.push(c.y); frames++; }
    expect(who.said).toEqual(["land"]);
    expect(c.y).toBe(140);
    expect(c.air).toBe(0);
    expect(ys.every((y, i) => i === 0 || y >= ys[i - 1]!)).toBe(true);     // down all the way: no jump at the end
    expect(Math.max(...ys.slice(1).map((y, i) => y - ys[i]!))).toBeLessThan(12);
    c = run(c, 60, P, env(), who);
    expect(who.said).toEqual(["land"]);
    expect(c.vx).toBeCloseTo(1, 3);
  });

  test("lands on what is under it, and falls off its end", () => {
    const shelf = [{ left: 50, right: 150, top: 100 }];
    const who = char();
    let c = root({ y: 20, vx: 0.5, air: 1 });
    for (let i = 0; i < 80 && !who.said.length; i++) c = walkPath(c, env(shelf), 1, P, who.ch);
    expect(c.y).toBe(80);                                        // the shelf's top less the feet
    expect(who.said).toEqual(["land"]);
    let fell = false;
    for (let i = 0; i < 300 && who.said.length < 2; i++) { c = walkPath(c, env(shelf), 1, P, who.ch); fell ||= c.air === 1; }
    expect(fell).toBe(true);
    expect(who.said).toEqual(["land", "land"]);
    expect(c.y).toBe(140);
  });

  test("turns before the edge, over several frames, and never leaves the box", () => {
    let c = root({ x: 330, vx: 1 }), flips = 0;
    const faces: number[] = [];
    for (let i = 0; i < 150; i++) { const was = c.face; c = walkPath(c, env(), 1, { ...P, margin: 60, turn: 12 }, char().ch); faces.push(c.face); if (Math.sign(was) !== Math.sign(c.face) && c.face !== 0 && was !== 0) flips++; expect(c.x).toBeLessThan(400 - 30); }
    expect(c.face).toBe(-1);
    expect(flips).toBeLessThanOrEqual(1);
    expect(faces.filter((f) => Math.abs(f) < 1).length).toBeGreaterThanOrEqual(10);   // a turn, not a flip
    expect(c.vx).toBeCloseTo(-1, 3);
    const flip = run(root({ x: 395, vx: 1 }), 3, { ...P, turn: 0 } as typeof P);
    expect(flip.face).toBe(-1);
  });

  test("a bounce turns it round", () => {
    let c = run(root({ x: 200, vx: 1 }), 20);
    c = run({ ...c, vx: -c.vx }, 80);
    expect(c.face).toBe(-1);
    expect(c.vx).toBeCloseTo(-1, 3);
  });
});

describe("the walk link", () => {
  // where the foot is on the ground, in screen px, for a leg with its hip at `hip` in a rig drawn at `scale`
  const footAt = (c: WalkRoot, node: { px: number; py: number }, foot: [number, number], scale: number, phase = 0, wa = 0) => {
    const r = walkLink({ ...node, wa }, c, null, 1, { foot, phase, duty: 0.6, lift: 6 });
    const vx = (foot[0] - node.px) * r.sx!, vy = (foot[1] - node.py) * r.sy!, t = r.th! * DEG;
    return { x: c.x + (node.px + vx * Math.cos(t) - vy * Math.sin(t)) * scale, y: (node.py + vx * Math.sin(t) + vy * Math.cos(t)) * scale, r };
  };

  test("a foot stays where it was put down while its leg carries the body, on a leg drawn at a slant too", () => {
    for (const [node, foot] of [[{ px: 0, py: 0 }, [0, 50]], [{ px: 331, py: 97 }, [302, 129]]] as [{ px: number; py: number }, [number, number]][]) {
      let c = run(root({ vx: 1 }), 30);
      const seen: { x: number; y: number; f: number }[] = [];
      for (let i = 0; i < 60; i++) { c = walkPath(c, env(), 1, P, char().ch); const f = ((c.wp! % 1) + 1) % 1; seen.push({ ...footAt(c, node, foot, 0.5), f }); }
      const stance = seen.filter((s) => s.f > 0.02 && s.f < 0.58);
      expect(stance.length).toBeGreaterThan(20);
      const runs: number[][] = [[]];
      seen.forEach((s) => { if (s.f > 0.02 && s.f < 0.58) runs[runs.length - 1]!.push(s.x); else if (runs[runs.length - 1]!.length) runs.push([]); });
      for (const xs of runs.filter((r) => r.length > 2)) expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.05);   // screen px
      const ys = stance.map((s) => s.y);
      expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.05);
      const swing = seen.filter((s) => s.f > 0.7 && s.f < 0.9);
      expect(Math.min(...swing.map((s) => s.y))).toBeLessThan(ys[0]! - 1);       // lifted on the way forward
    }
  });

  test("a foot under the leg undoes the leg's turn and stretch", () => {
    const c = { ...root(), wp: 0.2, stride: 40 };
    const leg = walkLink({ px: 331, py: 97 }, c, null, 1, { foot: [302, 129] });
    const foot = walkLink({ px: 302, py: 129 }, c, null, 1, { hip: [331, 97], level: true });
    expect(foot.th! + leg.th!).toBeCloseTo(0, 6);
    expect(foot.sx! * leg.sx!).toBeCloseTo(1, 3);
    // by node id: the engine hands the character to a link
    const ch = { nodes: { "leg-back": { px: 331, py: 97 }, "foot-back": { px: 302, py: 129 } } };
    expect(walkLink({ px: 331, py: 97 }, c, null, 1, { foot: "foot-back" }, ch)).toEqual(leg);
    expect(walkLink({ px: 302, py: 129 }, c, null, 1, { hip: "leg-back", level: true }, ch)).toEqual(foot);
  });

  test("the legs stop when the body does, and hang when it is in the air", () => {
    const still = { ...root(), wp: 0.37, stride: 40 };
    const a = walkLink({ px: 0, py: 0 }, still, null, 1, { foot: [0, 50] }), b = walkLink({ px: 0, py: 0, wa: a.wa }, still, null, 1, { foot: [0, 50] });
    expect(b.th).toBe(a.th);
    let n: { px: number; py: number; wa?: number } = { px: 0, py: 0 }, r = a;
    for (let i = 0; i < 60; i++) { r = walkLink(n, { ...still, air: 1 }, null, 1, { foot: [0, 50], air: 20 }); n = { ...n, wa: r.wa }; }
    expect(r.th).toBeCloseTo(20, 1);
    expect(r.sx).toBeCloseTo(1, 3);
  });

  test("the opposite leg is half a cycle away, and a leg with no length is left alone", () => {
    const c = { ...root(), wp: 0.1, stride: 40 };
    const a = walkLink({ px: 0, py: 0 }, c, null, 1, { foot: [0, 50], phase: 0.5 });
    const b = walkLink({ px: 0, py: 0 }, { ...c, wp: 0.6 }, null, 1, { foot: [0, 50] });
    expect(a.th).toBe(b.th);
    expect(walkLink({ px: 5, py: 5 }, c, null, 1, {})).toEqual({});
  });
});

// The roll and the wheel: the walk's numbers, read as turning.
describe("the roll path and the wheel link", () => {
  test("a round thing turns by the ground it covers, and comes back from the edge without being mirrored", () => {
    const who = char({ feet: 20 });
    let c = root({ x: 100, vx: 1 });
    const start = c.x;
    for (let i = 0; i < 100; i++) c = rollPath(c, env(), 1, { ...P, margin: 60 }, who.ch);
    expect(c.face).toBe(1);
    expect(c.th! * DEG * 20).toBeCloseTo(c.x - start, 6);         // arc = distance: it rolls, it does not skid
    let far = c.x, turned = 0;
    for (let i = 0; i < 700; i++) { const was = c.vx; c = rollPath(c, env(), 1, { ...P, margin: 60 }, who.ch); far = Math.max(far, c.x); if (Math.sign(was) !== Math.sign(c.vx)) turned++; expect(c.face).toBe(1); }
    expect(far).toBeLessThan(400 - 30);
    expect(turned).toBeGreaterThanOrEqual(1);
    expect(c.th! * DEG * 20).toBeCloseTo(c.x - start, 4);         // still true after rolling back
  });

  test("it falls and lands like the walk, still turning", () => {
    const who = char();
    let c = root({ y: 40, vx: 2, air: 1 });
    for (let i = 0; i < 200 && !who.said.length; i++) c = rollPath(c, env(), 1, P, who.ch);
    expect(who.said).toEqual(["land"]);
    expect(c.y).toBe(140);
    expect(c.th).toBeGreaterThan(0);
  });

  test("a wheel turns by the ground the body covers, and stops when it does", () => {
    let c = run(root({ vx: 1 }), 20);
    const a = wheelLink(null, c, null, 1, { radius: 10 });
    const x0 = c.x;
    c = run(c, 7);
    const b = wheelLink(null, c, null, 1, { radius: 10 });
    // 10 rig units at a scale of 0.5 is 5 px on the screen
    expect(((b.th - a.th + 360) % 360) * DEG * 5).toBeCloseTo(c.x - x0, 1);
    expect(wheelLink(null, c, null, 1, { radius: 10 })).toEqual(b);
    const left = { ...c, stride: -c.stride! };                    // a rig drawn facing left turns the other way
    expect(wheelLink(null, left, null, 1, { radius: 10 }).th).toBeCloseTo(-b.th, 6);
  });

  test("a wheel on a rolling body turns with the body, both ways (v0.3.224: it turned forward going left)", () => {
    const who = char({ feet: 20 });
    const turn = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;   // the short way round, in degrees
    for (const [x, vx, heading] of [[100, 1, 1], [300, -1, -1]] as const) {
      let c = root({ x, vx, heading });
      for (let i = 0; i < 30; i++) c = rollPath(c, env(), 1, P, who.ch);
      const w0 = wheelLink(null, c, null, 1, { radius: 10 }).th, r0 = c.th!, x0 = c.x;
      for (let i = 0; i < 10; i++) c = rollPath(c, env(), 1, P, who.ch);
      const dw = turn(w0, wheelLink(null, c, null, 1, { radius: 10 }).th), dr = c.th! - r0, dx = c.x - x0;
      expect(Math.sign(dx)).toBe(vx);
      expect(Math.sign(dw)).toBe(Math.sign(dr));                   // the same way as the body
      expect(dw * DEG * 5).toBeCloseTo(dx, 1);                     // 10 rig units at a scale of 0.5 is 5 px
      expect(dr * DEG * 20).toBeCloseTo(dx, 6);
    }
  });
});

describe("a walk that never turns round", () => {
  const S = { ...P, face: 1, wrap: 50 };

  test("goes out past one edge and comes back in from the other, facing the same way", () => {
    let c = root({ x: 380, vx: 1 }), laps = 0, far = c.x;
    for (let i = 0; i < 1200; i++) { const was = c.x; c = walkPath(c, env(), 1, S, char().ch); far = Math.max(far, c.x); if (c.x < was - 200) laps++; expect(c.face).toBe(1); }
    expect(laps).toBeGreaterThanOrEqual(2);
    expect(far).toBeGreaterThan(400 + 40);                         // it did leave
    expect(far).toBeLessThanOrEqual(400 + 50 + 1);
    expect(c.vx).toBeCloseTo(1, 3);
  });

  test("a negative pace backs it up: the same face, the steps counted backwards, and it wraps the other way", () => {
    let c = root({ x: 60, vx: 0 }), jumped = 0;
    const wp0 = c.wp ?? 0;
    for (let i = 0; i < 300; i++) { const was = c.x; c = walkPath(c, env(), 1, { ...S, speed: -0.5 }, char().ch); if (c.x > was + 200) jumped++; expect(c.face).toBe(1); }
    expect(c.vx).toBeCloseTo(-0.5, 3);
    expect(c.wp!).toBeLessThan(wp0);
    expect(jumped).toBe(1);
    const left = walkPath(root({ x: 200, face: -1, vx: -1 }), env(), 1, { ...P, face: -1, wrap: 50 }, char().ch);
    expect(left.face).toBe(-1);
    expect(left.vx).toBeLessThan(0);
  });

  test("a throw the other way does not turn it, and it comes back to its pace", () => {
    let c = root({ x: 200, vx: 1 });
    c = run(c, 10, S);
    c = run({ ...c, vx: -6 }, 1, S);
    expect(c.face).toBe(1);
    c = run(c, 80, S);
    expect(c.face).toBe(1);
    expect(c.vx).toBeCloseTo(1, 3);
  });

  test("a round thing wraps too, still turning by the ground it covers", () => {
    const who = char({ feet: 20 });
    let c = root({ x: 380, vx: 1 }), laps = 0, gone = 0;
    for (let i = 0; i < 700; i++) { const was = c.x; c = rollPath(c, env(), 1, S, who.ch); if (c.x < was - 200) { laps++; gone += c.x - was + 500; } else gone += c.x - was; }   // a lap is the box and 50 px past each edge
    expect(laps).toBeGreaterThanOrEqual(1);
    expect(c.th! * DEG * 20).toBeCloseTo(gone, 4);                 // the jump across is not ground covered
  });
});

describe("the slide path and the walk's settle", () => {
  const S = { at: 0.25, baseline: 0.8, amp: 12, rise: 3, rate: 0.1, phase: 0 };
  test("scenery keeps its place in the viewport and slides about it, side to side and a little up and down", () => {
    const who = char();
    let lo = Infinity, hi = -Infinity, top = Infinity, bottom = -Infinity;
    for (let t = 0; t < 200; t++) { const c = slidePath(root({ t }), env(), 1, S, who.ch); lo = Math.min(lo, c.x); hi = Math.max(hi, c.x); top = Math.min(top, c.y); bottom = Math.max(bottom, c.y); expect(c.face).toBe(1); expect(c.vx).toBe(0); }
    expect(lo).toBeCloseTo(100 - 12, 0);                          // a quarter of the way across 400 is 100
    expect(hi).toBeCloseTo(100 + 12, 0);
    expect(top).toBeCloseTo(140 - 3, 0);                          // the line is at 160 and the feet 20 under the root
    expect(bottom).toBeCloseTo(140 + 3, 0);
  });

  test("two rows a half turn apart pass each other, and with no time gone by a row does not move", () => {
    const who = char(), a = slidePath(root({ t: 16 }), env(), 1, S, who.ch), b = slidePath(root({ t: 16 }), env(), 1, { ...S, phase: Math.PI }, who.ch);
    expect(a.x - 100).toBeCloseTo(-(b.x - 100), 6);
    expect(slidePath(a, env(), 0, S, who.ch).x).toBe(a.x);
  });

  test("it is placed from the viewport, so it goes with a box that moved, and with no amp it stands", () => {
    const who = char(), moved: WalkEnv = { ...env(), bounds: { left: 50, top: -30, right: 450, bottom: 170 } };
    const c = slidePath(root({ t: 77 }), moved, 1, { at: 0.5, baseline: 0.8 }, who.ch);
    expect([c.x, c.y]).toEqual([250, 110]);
  });

  test("given a path with another baseline, a walker rises to the new line slowly when settle is near 1", () => {
    const quick = run(run(root(), 10), 12, { ...P, baseline: 0.6 }), slow = run(run(root(), 10), 12, { ...P, baseline: 0.6, settle: 0.95 });
    expect(quick.y).toBeLessThan(102);                            // the new line is at 120, so the root rests at 100: nearly there in a dozen frames
    expect(slow.y).toBeGreaterThan(115);                          // most of the way still to go
    expect(run(slow, 200, { ...P, baseline: 0.6, settle: 0.95 }).y).toBeCloseTo(100, 1);
  });
});
