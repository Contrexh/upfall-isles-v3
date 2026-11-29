import { WORLD, RULES } from './config.js';

// The player moves along the two isometric screen axes: forward is +x+z,
// strafe is +x-z, so "up" on screen is always the same key. The rim clamp
// means you never step off the isle by accident, only by mining your footing.

const HALF = Math.SQRT1_2;

export class Player {
  constructor() {
    this.x = WORLD.centerX;
    this.y = 0;
    this.z = WORLD.centerZ;
    this.vy = 0;
    this.onGround = false;
    this.alive = true;
  }

  reset(world) {
    this.x = WORLD.centerX;
    this.z = WORLD.centerZ;
    this.y = this.groundHeight(world);
    this.vy = 0;
    this.onGround = true;
    this.alive = true;
  }

  groundHeight(world) {
    const s = world.surfaceAt(this.x, this.z);
    return s < 0 ? 0 : s + 1;
  }

  step(dt, input, world) {
    const forward = (input.forward || 0) - (input.back || 0);
    const strafe = (input.strafe || 0) - (input.strafeLeft || 0);
    const speed = RULES.moveSpeed;

    if (forward || strafe) {
      this.x += (forward + strafe) * HALF * speed * dt;
      this.z += (forward - strafe) * HALF * speed * dt;
    }

    // stay on the slab: the isle's rim is a hard edge, not a fall
    const dx = this.x - WORLD.centerX;
    const dz = this.z - WORLD.centerZ;
    const d = Math.sqrt(dx * dx + dz * dz);
    const maxR = WORLD.radius - 0.6;
    if (d > maxR) {
      this.x = WORLD.centerX + (dx / d) * maxR;
      this.z = WORLD.centerZ + (dz / d) * maxR;
    }

    const ground = this.groundHeight(world);
    if (this.y > ground + 0.001) {
      this.vy -= RULES.gravity * dt;
      this.y += this.vy * dt;
      this.onGround = false;
      if (this.y <= ground) {
        this.y = ground;
        this.vy = 0;
        this.onGround = true;
      }
    } else {
      // stepping up onto a raised block happens a little at a time
      const gap = ground - this.y;
      this.y += gap * Math.min(1, dt * 14);
      if (Math.abs(ground - this.y) < 0.02) this.y = ground;
      this.vy = 0;
      this.onGround = true;
    }
  }
}
