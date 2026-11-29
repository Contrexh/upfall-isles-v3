// Screen-space garnish: sparks where a block breaks, numbers that drift up,
// a colour flash on big beats and a shake for the ones that matter. All of it
// is drawn after the world, in canvas pixels.

export class FX {
  constructor() {
    this.particles = [];
    this.texts = [];
    this.embers = [];
    this.flashColor = '#ffcc66';
    this.flashAlpha = 0;
    this.shakeAmount = 0;
    this.shakeClock = 0;
    this.emberClock = 0;
  }

  burst(x, y, color, count = 14, spread = 130) {
    const n = count;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6;
      const v = spread * (0.35 + Math.random() * 0.9);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v * 0.5,
        vy: Math.sin(a) * v - 40,
        life: 1,
        decay: 1.1 + Math.random() * 0.9,
        size: 1.4 + Math.random() * 2.4,
        color: color || '#ffcc66',
        gravity: 240,
      });
    }
  }

  float(x, y, text, color) {
    this.texts.push({
      x,
      y,
      text,
      color: color || '#f4e8d8',
      life: 1,
      decay: 0.55,
    });
  }

  flash(color) {
    this.flashColor = color || '#ffcc66';
    this.flashAlpha = 0.42;
  }

  shake(amount) {
    this.shakeAmount = Math.max(this.shakeAmount, amount);
    this.shakeClock = 0;
  }

  update(dt, width, height) {
    const w = width || 1280;
    const h = height || 720;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= p.decay * dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 1.6 * dt;
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= t.decay * dt;
      t.y -= 26 * dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }

    // embers drifting off the isle, in screen space, so the air feels alive
    this.emberClock += dt;
    while (this.emberClock > 0.22) {
      this.emberClock -= 0.22;
      this.embers.push({
        x: w * (0.2 + Math.random() * 0.6),
        y: h * (0.35 + Math.random() * 0.45),
        vx: (Math.random() - 0.5) * 9,
        vy: -12 - Math.random() * 22,
        life: 1,
        decay: 0.28 + Math.random() * 0.22,
        size: 0.8 + Math.random() * 1.5,
      });
    }
    for (let i = this.embers.length - 1; i >= 0; i--) {
      const e = this.embers[i];
      e.life -= e.decay * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.life <= 0) this.embers.splice(i, 1);
    }

    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.6);
    this.shakeClock += dt;
    if (this.shakeAmount > 0) this.shakeAmount = Math.max(0, this.shakeAmount - dt * 26);
  }

  // Pixel offset for a frame, so main can nudge the whole canvas.
  offset() {
    if (this.shakeAmount <= 0.2) return { x: 0, y: 0 };
    const t = this.shakeClock * 60;
    return {
      x: Math.sin(t * 1.7) * this.shakeAmount,
      y: Math.cos(t * 2.3) * this.shakeAmount * 0.7,
    };
  }

  draw(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < this.embers.length; i++) {
      const e = this.embers[i];
      const a = e.life * 0.5;
      ctx.fillStyle = 'rgba(255,214,158,' + a + ')';
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const a = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = a * 0.9;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.8), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      const a = Math.max(0, Math.min(1, t.life * 1.4));
      ctx.font = '700 12px "Helvetica Neue", Helvetica, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10,7,20,' + (a * 0.55) + ')';
      ctx.fillText(t.text, t.x + 1, t.y + 1);
      ctx.fillStyle = t.color;
      ctx.globalAlpha = a;
      ctx.fillText(t.text, t.x, t.y);
      ctx.globalAlpha = 1;
    }
    ctx.textAlign = 'left';

    if (this.flashAlpha > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = this.flashColor;
      ctx.globalAlpha = this.flashAlpha * 0.5;
      ctx.fillRect(0, 0, ctx.canvas.clientWidth, ctx.canvas.clientHeight);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }
}
