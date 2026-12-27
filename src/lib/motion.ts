// The phone's motion recorded as rows: every devicemotion event a row with the newest orientation, as a CSV whose
// columns say what each is:
//   t           seconds (the event's own clock)
//   gx gy gz    rotationRate, rad/s, phone axes. The web gives deg/s, and the spec says beta about x, gamma about y,
//               alpha about z; iOS and iPadOS (WebKit, every browser there) give alpha about x, beta about y, gamma
//               about z. bodyRate() reads each its own way (v0.3.146: an app's walks from an iPhone, fitted
//               against the orientation's own turning, 0.7 degrees a second apart read so, 17 to 34 read the spec's way).
//   ax ay az    accelerationIncludingGravity, m/s^2, phone axes, the web's sign (face up reads about +9.8 on z)
//   qw qx qy qz the phone's orientation, phone to world, from deviceorientation's alpha, beta, gamma: the web's
//               R = Rz(alpha) Rx(beta) Ry(gamma), so q = qz(alpha) qx(beta) qy(gamma). Its heading is wherever the
//               phone began (Android's relative orientation, iOS's arbitrary alpha).
// Rows before the first orientation are skipped. iOS's Safari reports the accelerometer the other way up: take().up
// says which way it reads, and csv() turns it the web's way round. Recorder.allow() asks iOS's permission, from a
// press. Beside lib/readings (the sensors page's live readings) and widgets/tc-imu. From an app.

import { isAppleTouch } from "./viewport";

export type Quat = [number, number, number, number];

const RAD = Math.PI / 180;

/** rotationRate as [x, y, z] about the phone's axes, deg/s: the spec's order (alpha about z), or WebKit's on iOS and
 *  iPadOS (alpha about x, beta about y, gamma about z). */
export function bodyRate(r: { alpha: number | null; beta: number | null; gamma: number | null }, apple = isAppleTouch()): [number, number, number] {
  const a = r.alpha ?? 0, b = r.beta ?? 0, g = r.gamma ?? 0;
  return apple ? [a, b, g] : [b, g, a];
}

function qmul(a: Quat, b: Quat): Quat {
  const [aw, ax, ay, az] = a, [bw, bx, by, bz] = b;
  return [aw * bw - ax * bx - ay * by - az * bz, aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw];
}

/** deviceorientation's angles (degrees) to the phone-to-world quaternion, w first. */
export function fromEuler(alpha: number, beta: number, gamma: number): Quat {
  const h = (d: number) => (d * RAD) / 2;
  const z: Quat = [Math.cos(h(alpha)), 0, 0, Math.sin(h(alpha))];
  const x: Quat = [Math.cos(h(beta)), Math.sin(h(beta)), 0, 0];
  const y: Quat = [Math.cos(h(gamma)), 0, Math.sin(h(gamma)), 0];
  return qmul(qmul(z, x), y);
}

/** v rotated by q (phone axes to world). */
export function rotate(q: Quat, v: [number, number, number]): [number, number, number] {
  const [w, x, y, z] = q;
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
}

/** What the phone has said so far. */
export interface Take {
  rows: number;
  seconds: number;
  /** samples a second over the take (the model wants 50 or more) */
  rate: number;
  /** the longest wait between two samples, seconds (the path finder refuses one over 0.1 s) */
  gap: number;
  /** gravity in the world frame, the mean so far, m/s^2: about +9.8 is the web's way, -9.8 upside down (iOS) */
  up: number;
}

export class Recorder {
  #t: number[] = [];
  #g: number[] = [];
  #a: number[] = [];
  #q: number[] = [];
  #ori: Quat | null = null;
  #upSum = 0;
  #gap = 0;
  #on = false;
  #onMotion = (e: DeviceMotionEvent) => this.#motion(e);
  #onOrientation = (e: DeviceOrientationEvent) => {
    if (e.alpha == null || e.beta == null || e.gamma == null) return;
    this.#ori = fromEuler(e.alpha, e.beta, e.gamma);
  };

  /** iOS asks first, and only from a press: call this from the Start button's handler. True when allowed. */
  static async allow(): Promise<boolean> {
    type Asks = { requestPermission?: () => Promise<"granted" | "denied"> };
    for (const api of [window.DeviceMotionEvent as unknown as Asks, window.DeviceOrientationEvent as unknown as Asks]) {
      if (api && typeof api.requestPermission === "function") {
        try { if ((await api.requestPermission()) !== "granted") return false; } catch { return false; }
      }
    }
    return true;
  }

  static get here(): boolean { return typeof window !== "undefined" && "DeviceMotionEvent" in window && "DeviceOrientationEvent" in window; }

  start(): void {
    if (this.#on) return;
    this.#on = true;
    window.addEventListener("deviceorientation", this.#onOrientation);
    window.addEventListener("devicemotion", this.#onMotion);
  }

  stop(): void {
    this.#on = false;
    window.removeEventListener("deviceorientation", this.#onOrientation);
    window.removeEventListener("devicemotion", this.#onMotion);
  }

  get on(): boolean { return this.#on; }

  #motion(e: DeviceMotionEvent) {
    const a = e.accelerationIncludingGravity, r = e.rotationRate;
    if (!this.#ori || !a || a.x == null || a.y == null || a.z == null || !r) return;
    const t = e.timeStamp / 1000;
    const n = this.#t.length;
    if (n && t <= this.#t[n - 1]) return;
    if (n) this.#gap = Math.max(this.#gap, t - this.#t[n - 1]);
    const q = this.#ori;
    this.#t.push(t);
    const [gx, gy, gz] = bodyRate(r);
    this.#g.push(gx * RAD, gy * RAD, gz * RAD);
    this.#a.push(a.x, a.y, a.z);
    this.#q.push(...q);
    this.#upSum += rotate(q, [a.x, a.y, a.z])[2];
  }

  take(): Take {
    const n = this.#t.length;
    const seconds = n > 1 ? this.#t[n - 1] - this.#t[0] : 0;
    return { rows: n, seconds, rate: seconds > 0 ? (n - 1) / seconds : 0, gap: this.#gap, up: n ? this.#upSum / n : 0 };
  }

  /** The take as a walk CSV, turned the web's way up if it reads upside down; null with nothing recorded. */
  csv(): { text: string; flipped: boolean } | null {
    const n = this.#t.length;
    if (!n) return null;
    const flip = this.take().up < 0 ? -1 : 1;
    const t0 = this.#t[0];
    const f = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d) : "0");
    const out = ["t,gx,gy,gz,ax,ay,az,qw,qx,qy,qz"];
    for (let i = 0; i < n; i++) {
      const g = this.#g, a = this.#a, q = this.#q, k = 3 * i, j = 4 * i;
      out.push([f(this.#t[i] - t0, 4), f(g[k], 5), f(g[k + 1], 5), f(g[k + 2], 5),
        f(flip * a[k], 4), f(flip * a[k + 1], 4), f(flip * a[k + 2], 4),
        f(q[j], 6), f(q[j + 1], 6), f(q[j + 2], 6), f(q[j + 3], 6)].join(","));
    }
    return { text: out.join("\n") + "\n", flipped: flip < 0 };
  }

  clear(): void {
    this.#t = []; this.#g = []; this.#a = []; this.#q = [];
    this.#upSum = 0; this.#gap = 0;
  }
}
