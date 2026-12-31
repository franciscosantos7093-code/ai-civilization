// Small maths helpers used by the whole app.
const Sandbox = window.Sandbox = {};

Sandbox.clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
Sandbox.mix = (a, b, t) => a + (b - a) * t;
Sandbox.smooth = (lo, hi, v) => { const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo))); return t * t * (3 - 2 * t); };

// A repeatable random number for a grid point: same input, same output.
Sandbox.hash = (x, y, seed) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// Smooth random hills ("value noise"), added together at several sizes.
Sandbox.noise = (x, y, seed) => {
  const { hash, mix } = Sandbox;
  const xi = Math.floor(x), yi = Math.floor(y);
  const u = (x - xi) ** 2 * (3 - 2 * (x - xi)), v = (y - yi) ** 2 * (3 - 2 * (y - yi));
  return mix(mix(hash(xi, yi, seed), hash(xi + 1, yi, seed), u),
             mix(hash(xi, yi + 1, seed), hash(xi + 1, yi + 1, seed), u), v);
};
Sandbox.fractal = (x, y, seed) => {
  let sum = 0, amp = 0.5;
  // Each layer is turned a little, so hills and coasts do not line up with the grid.
  for (let i = 0; i < 5; i++) {
    const a = x * 0.8 - y * 0.6 + 31.7, b = x * 0.6 + y * 0.8 + 17.3;
    sum += amp * Sandbox.noise(a, b, seed + i * 17); x = a * 2; y = b * 2; amp *= 0.5;
  }
  return sum / 0.96875;
};

// 4x4 matrices for the camera (column-major, as WebGL expects).
Sandbox.perspective = (fovY, aspect, near, far) => {
  const f = 1 / Math.tan(fovY / 2), d = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * d, -1, 0, 0, 2 * far * near * d, 0];
};
Sandbox.multiply = (a, b) => {
  const out = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return out;
};
