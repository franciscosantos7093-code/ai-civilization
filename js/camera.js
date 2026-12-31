// A camera that circles a point on the map. It glides towards where you send it.
(() => {
  const S = Sandbox;
  class Camera {
    constructor(world) {
      this.world = world;
      this.target = [world.size / 2, 0, world.size / 2];      // where we want to look
      this.yaw = 0.6; this.pitch = 0.58; this.distance = 150;
      this.fov = 0.75; this.aspect = 1;
      this.jump();
    }
    jump() { this.now = { target: [...this.target], yaw: this.yaw, pitch: this.pitch, distance: this.distance }; }
    // How steeply must we look down so that no hill stands between us and the target?
    clearPitch(yaw) {
      const [tx, , tz] = this.target, ground = Math.max(this.world.water, this.world.heightAt(tx, tz)), sx = Math.sin(yaw), sz = Math.cos(yaw);
      let need = 0;
      for (let d = 4; d < this.distance; d += 2) {
        const x = tx + sx * d, z = tz + sz * d;
        if (x < 0 || z < 0 || x > this.world.size || z > this.world.size) break;
        const a = Math.atan2(this.world.heightAt(x, z) + 1.5 - ground, d);
        if (d * Math.tan(a) < this.distance * Math.sin(a) + 1 && d < this.distance * Math.cos(a)) need = Math.max(need, a);
      }
      return Math.min(need + 0.06, 1.45);
    }
    openYaw() {                                // turn to the side with the clearest view
      let best = this.yaw, low = 9;
      for (let k = 0; k < 16; k++) { const y = 0.6 + k * Math.PI / 8, p = this.clearPitch(y); if (p < low - 0.05) { low = p; best = y; } }
      this.yaw = best;
    }
    update(dt) {
      const n = this.now, t = 1 - Math.exp(-dt * 14), slow = 1 - Math.exp(-dt * 5);
      this.target[1] = Math.max(this.world.water, this.world.heightAt(this.target[0], this.target[2]));
      n.target[0] += (this.target[0] - n.target[0]) * t; n.target[2] += (this.target[2] - n.target[2]) * t;
      n.target[1] += (this.target[1] - n.target[1]) * slow;
      for (const k of ['yaw', 'distance']) n[k] += (this[k] - n[k]) * t;
      n.pitch += (Math.max(this.pitch, this.clearPitch(this.yaw)) - n.pitch) * (this.pitch > n.pitch ? t : slow);
    }
    orbit(dx, dy) { this.yaw += dx; this.pitch = S.clamp(this.pitch + dy, 0.16, 1.5); }
    zoom(factor) { this.distance = S.clamp(this.distance * factor, 4, 520); }
    pan(right, forward) {          // move across the ground, relative to where we look
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      this.target[0] = S.clamp(this.target[0] + right * c - forward * s, 0, this.world.size);
      this.target[2] = S.clamp(this.target[2] - right * s - forward * c, 0, this.world.size);
    }
    goTo(x, z, distance) { this.target[0] = x; this.target[2] = z; if (distance) this.distance = distance; }
    // The camera's position and its three directions.
    basis() {
      const n = this.now, cp = Math.cos(n.pitch), sp = Math.sin(n.pitch), sy = Math.sin(n.yaw), cy = Math.cos(n.yaw);
      const back = [sy * cp, sp, cy * cp], right = [cy, 0, -sy], up = [-sy * sp, cp, -cy * sp];
      const eye = n.target.map((t, i) => t + back[i] * n.distance);
      const floor = Math.max(this.world.water, this.world.heightAt(eye[0], eye[2])) + 1.2;   // never go underground
      eye[1] = Math.max(eye[1], floor);
      if (this.jolt) { eye[0] += (Math.random() - 0.5) * this.jolt; eye[1] += (Math.random() - 0.5) * this.jolt; }
      return { eye, right, up, back };
    }
    matrix() {
      const { eye, right: r, up: u, back: b } = this.basis();
      const dot = a => a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2];
      const view = [r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -dot(r), -dot(u), -dot(b), 1];
      const near = Math.max(0.3, this.now.distance * 0.03);
      return S.multiply(S.perspective(this.fov, this.aspect, near, 2400), view);
    }
    // The line from the camera through a screen point (x, y from -1 to 1).
    ray(x, y) {
      const { eye, right, up, back } = this.basis(), t = Math.tan(this.fov / 2);
      const d = [0, 1, 2].map(i => right[i] * x * t * this.aspect + up[i] * y * t - back[i]);
      const len = Math.hypot(...d);
      return { origin: eye, dir: d.map(v => v / len) };
    }
  }
  S.Camera = Camera;
})();
