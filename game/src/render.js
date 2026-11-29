import { VIEW, WORLD, RULES, PALETTE, BLOCKS } from './config.js';
import { hash2, makeRng } from './rng.js';

// Everything the player sees is painted here with flat polygons and radial
// gradients: no images, no textures. The isle floats, so its screen position
// moves with its altitude; the camera is refitted every frame from the whole
// scene's projected bounds so nothing is ever cut off at the frame edge.

const SKY_STARS = 130;

function sx(cam, x, z) {
  return cam.cx + (x - z) * (VIEW.tileW * 0.5) * cam.scale;
}

function sy(cam, x, y, z) {
  return cam.cy + ((x + z) * (VIEW.tileH * 0.5) - y * VIEW.blockH) * cam.scale;
}

function quadOnTop(cam, x, y, z) {
  return [
    sx(cam, x, z), sy(cam, x, y, z),
    sx(cam, x + 1, z), sy(cam, x + 1, y, z),
    sx(cam, x + 1, z + 1), sy(cam, x + 1, y, z + 1),
    sx(cam, x, z + 1), sy(cam, x, y, z + 1),
  ];
}

function quadRight(cam, x, y, z) {
  return [
    sx(cam, x + 1, z), sy(cam, x + 1, y, z),
    sx(cam, x + 1, z), sy(cam, x + 1, y + 1, z),
    sx(cam, x + 1, z + 1), sy(cam, x + 1, y + 1, z + 1),
    sx(cam, x + 1, z + 1), sy(cam, x + 1, y, z + 1),
  ];
}

function quadLeft(cam, x, y, z) {
  return [
    sx(cam, x, z + 1), sy(cam, x, y, z + 1),
    sx(cam, x + 1, z + 1), sy(cam, x + 1, y, z + 1),
    sx(cam, x + 1, z + 1), sy(cam, x + 1, y + 1, z + 1),
    sx(cam, x, z + 1), sy(cam, x, y + 1, z + 1),
  ];
}

function fillPoly(ctx, q, color) {
  ctx.beginPath();
  ctx.moveTo(q[0], q[1]);
  for (let i = 2; i < q.length; i += 2) ctx.lineTo(q[i], q[i + 1]);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, Math.round(((n >> 16) & 255) * k)));
  const g = Math.max(0, Math.min(255, Math.round(((n >> 8) & 255) * k)));
  const b = Math.max(0, Math.min(255, Math.round((n & 255) * k)));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  const camera = {
    cx: 0,
    cy: 0,
    scale: 1,
    width: 0,
    height: 0,
    midX: 0,
    midY: 0,
    tideY: 0,
    ringX: 0,
    ringY: 0,
  };

  // ---- deterministic scenery, built once -------------------------------
  const starRng = makeRng(90210);
  const stars = [];
  for (let i = 0; i < SKY_STARS; i++) {
    stars.push({
      u: starRng(),
      v: starRng() * 0.72,
      r: 0.5 + starRng() * 1.5,
      warm: starRng() > 0.55,
      phase: starRng() * Math.PI * 2,
      rate: 0.6 + starRng() * 1.9,
    });
  }

  const rockRng = makeRng(1337);
  const rocks = [];
  for (let i = 0; i < 7; i++) {
    const pts = [];
    const n = 7 + Math.floor(rockRng() * 4);
    for (let k = 0; k < n; k++) {
      pts.push([(k / n) * 2 - 1, 0.25 + rockRng() * 0.95]);
    }
    rocks.push({
      u: rockRng(),
      v: 0.3 + rockRng() * 0.5,
      w: 0.06 + rockRng() * 0.13,
      depth: rockRng(),
      pts,
      drift: (rockRng() - 0.5) * 0.006,
    });
  }

  const puffRng = makeRng(4242);
  const puffs = [];
  for (let i = 0; i < 70; i++) {
    puffs.push({
      u: puffRng(),
      off: puffRng() * 1.25,
      r: 0.05 + puffRng() * 0.16,
      warm: puffRng() > 0.42,
      alpha: 0.05 + puffRng() * 0.13,
      phase: puffRng() * Math.PI * 2,
      speed: 0.12 + puffRng() * 0.3,
    });
  }

  let dpr = 1;

  function resize() {
    const cssW = canvas.clientWidth || canvas.width || window.innerWidth;
    const cssH = canvas.clientHeight || canvas.height || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
    camera.width = cssW;
    camera.height = cssH;
  }

  // ---- framing ----------------------------------------------------------
  // Project every block (plus the ring and the keeper) into an unscaled space,
  // take its bounds, then solve for the scale and offset that fit them inside
  // the canvas with an 8% margin on every side.
  function fitFrame(world, player, lift, time) {
    if (!world) {
      camera.scale = 1;
      camera.cx = camera.width * 0.5;
      camera.cy = camera.height * 0.5;
      camera.midX = 0;
      camera.midY = 0;
      return;
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    const note = (px, py) => {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    };

    const order = world.drawOrder();
    for (let i = 0; i < order.length; i++) {
      const b = order[i];
      const vt = VIEW.tileW * 0.5;
      const ht = VIEW.tileH * 0.5;
      // widest corners: (x, z+1) on the left, (x+1, z) on the right
      const leftPx = (b.x - (b.z + 1)) * vt;
      const rightPx = (b.x + 1 - b.z) * vt;
      // highest point: top face at the far corner; lowest: base at the near corner
      const topPy = (b.x + b.z) * ht - (b.y + 1 + lift) * VIEW.blockH;
      const botPy = (b.x + b.z + 2) * ht - (b.y + lift) * VIEW.blockH;
      note(leftPx, topPy);
      note(rightPx, botPy);
    }

    // the Lantern Ring: part of the composition, never clipped
    const ringRx = VIEW.tileW * 1.45;
    const ringRy = VIEW.tileH * 1.6;
    const rx = (WORLD.centerX - WORLD.centerZ) * (VIEW.tileW * 0.5);
    const ry = (WORLD.centerX + WORLD.centerZ) * (VIEW.tileH * 0.5) - RULES.ringAlt * VIEW.blockH;
    note(rx - ringRx, ry - ringRy);
    note(rx + ringRx, ry + ringRy);

    if (player) {
      const ppx = (player.x - player.z) * (VIEW.tileW * 0.5);
      const ppy = (player.x + player.z) * (VIEW.tileH * 0.5) - (player.y + 1.2 + lift) * VIEW.blockH;
      note(ppx - 12, ppy - 34);
      note(ppx + 12, ppy + 10);
    }

    if (!isFinite(minX)) {
      minX = -100; maxX = 100; minY = -100; maxY = 100;
    }

    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    const margin = 0.84; // 8% clear on all four sides
    let scale = Math.min((camera.width * margin) / bw, (camera.height * margin) / bh);
    scale = Math.max(0.12, Math.min(scale, 1.35));

    camera.scale = scale;
    camera.midX = (minX + maxX) * 0.5;
    camera.midY = (minY + maxY) * 0.5;
    camera.cx = camera.width * 0.5 - camera.midX * scale;
    camera.cy = camera.height * 0.5 - camera.midY * scale;
  }

  // ---- sky --------------------------------------------------------------
  function drawSky(time) {
    const { width: W, height: H } = camera;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.44, PALETTE.skyMid);
    g.addColorStop(0.74, PALETTE.skyLow);
    g.addColorStop(1, PALETTE.horizon);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // dusk glow low on the right, as if a sun just went under the horizon
    const halo = ctx.createRadialGradient(W * 0.84, H * 0.66, 0, W * 0.84, H * 0.66, Math.max(W, H) * 0.62);
    halo.addColorStop(0, rgba(PALETTE.horizon, 0.34));
    halo.addColorStop(0.38, rgba(PALETTE.horizon, 0.12));
    halo.addColorStop(1, rgba(PALETTE.horizon, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(time * s.rate + s.phase));
      const fade = Math.pow(1 - s.v, 1.6);
      const a = tw * fade * 0.85;
      if (a <= 0.02) continue;
      const x = s.u * W;
      const y = s.v * H;
      const col = s.warm ? '255,226,190' : '206,222,255';
      ctx.fillStyle = 'rgba(' + col + ',' + a + ')';
      if (s.r > 1.35) {
        const glow = ctx.createRadialGradient(x, y, 0, x, y, s.r * 6);
        glow.addColorStop(0, 'rgba(' + col + ',' + a * 0.55 + ')');
        glow.addColorStop(1, 'rgba(' + col + ',0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, s.r * 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(' + col + ',' + a + ')';
      }
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- far scenery ------------------------------------------------------
  function drawDistantRocks(time) {
    const { width: W, height: H } = camera;
    for (let i = 0; i < rocks.length; i++) {
      const r = rocks[i];
      const drift = ((time * r.drift + r.u) % 1.4) - 0.2;
      const x = drift * W * 1.2;
      const y = (r.v + Math.sin(time * 0.11 + i) * 0.006) * H;
      const w = r.w * W;
      const h = w * (0.5 + r.depth * 0.5);
      const alpha = 0.08 + (1 - r.depth) * 0.11;

      ctx.beginPath();
      ctx.moveTo(x - w, y);
      for (let k = 0; k < r.pts.length; k++) {
        const p = r.pts[k];
        ctx.lineTo(x + p[0] * w, y - p[1] * h * (0.55 + r.depth * 0.6));
      }
      ctx.lineTo(x + w, y);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, y - h, 0, y + h * 0.3);
      g.addColorStop(0, 'rgba(88,66,96,' + alpha + ')');
      g.addColorStop(1, 'rgba(40,28,52,0)');
      ctx.fillStyle = g;
      ctx.fill();
    }
  }

  // ---- the rising cloud sea --------------------------------------------
  function drawCloudSea(tide) {
    const { width: W, height: H } = camera;
    const tideY = sy(camera, WORLD.centerX, tide, WORLD.centerZ);

    // luminous wavy band at the cloud line
    const wave = (x, t) =>
      tideY + Math.sin(x * 0.011 + t * 0.7) * 3.4 + Math.sin(x * 0.027 - t * 0.42) * 2.1;

    if (tideY < H + 260) {
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 12) ctx.lineTo(x, wave(x, 0));
      ctx.lineTo(W, H);
      ctx.closePath();
      const body = ctx.createLinearGradient(0, tideY, 0, H);
      body.addColorStop(0, 'rgba(201,158,168,0.10)');
      body.addColorStop(0.35, 'rgba(150,116,150,0.16)');
      body.addColorStop(1, 'rgba(58,44,78,0.42)');
      ctx.fillStyle = body;
      ctx.fill();

      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        const cxp = ((p.u + Math.sin(tide * 0.02 + p.phase) * 0.01 + 1) % 1) * W;
        const cyp = tideY + 34 + p.off * (H - tideY) * 0.75 + Math.sin(tide * 0.3 + p.phase) * 5;
        const rad = p.r * W * (0.7 + (H / 720) * 0.4);
        if (cyp - rad > H + 40 || cyp + rad < -40) continue;
        const col = p.warm ? '255,231,214' : '206,196,232';
        const grad = ctx.createRadialGradient(cxp, cyp, 0, cxp, cyp, rad);
        grad.addColorStop(0, 'rgba(' + col + ',' + p.alpha + ')');
        grad.addColorStop(0.55, 'rgba(' + col + ',' + p.alpha * 0.45 + ')');
        grad.addColorStop(1, 'rgba(' + col + ',0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cxp, cyp, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // the band itself: soft bloom under a bright core
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let x = 0; x <= W; x += 10) {
        const y = wave(x, tide);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(255,213,180,0.14)';
      ctx.lineWidth = 18;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,226,199,0.34)';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.shadowColor = 'rgba(255,206,150,0.75)';
      ctx.shadowBlur = 16;
      ctx.strokeStyle = 'rgba(255,240,219,0.85)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }

    // a few motes lifting off the line
    ctx.fillStyle = 'rgba(255,236,208,0.28)';
    for (let i = 0; i < 26; i++) {
      const t = (i / 26) * 6.283 + tide * 0.05;
      const x = ((Math.sin(t * 3.1) * 0.5 + 0.5) * W + i * 37) % W;
      const y = wave(x, tide) - 6 - ((tide * 26 + i * 21) % 90);
      ctx.globalAlpha = 0.35;
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
  }

  // ---- the isle ---------------------------------------------------------
  function drawIsland(world, lift, time) {
    if (!world) return;
    const order = world.drawOrder();
    const cam = camera;

    // soft shadow under the floating chunk
    const shadowCx = sx(cam, WORLD.centerX, WORLD.centerZ);
    const shadowCy = sy(cam, WORLD.centerX, -1 + lift, WORLD.centerZ) + 26 * cam.scale;
    const sr = VIEW.tileW * 4.4 * cam.scale;
    const sg = ctx.createRadialGradient(shadowCx, shadowCy, 0, shadowCx, shadowCy, sr);
    sg.addColorStop(0, 'rgba(12,8,22,0.34)');
    sg.addColorStop(0.6, 'rgba(12,8,22,0.12)');
    sg.addColorStop(1, 'rgba(12,8,22,0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(shadowCx, shadowCy, sr, sr * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < order.length; i++) {
      const b = order[i];
      const def = BLOCKS[b.type];
      if (!def) continue;
      const alt = b.y + lift;

      // grain: every block is its own shade, so stone reads as stone
      const grain = 0.93 + hash2(b.x * 13 + b.z * 7, b.y * 11 + 3) * 0.14;
      // deeper blocks sit in the isle's own shadow
      const depth = 1 - Math.max(0, Math.min(0.4, (WORLD.sizeY - b.y) * 0.035));

      if (b.top) {
        const q = quadOnTop(cam, b.x, alt, b.z);
        fillPoly(ctx, q, shade(def.top, grain * depth));
        // warm rim light along the two back edges
        ctx.beginPath();
        ctx.moveTo(q[0], q[1]);
        ctx.lineTo(q[2], q[3]);
        ctx.lineTo(q[4], q[5]);
        ctx.strokeStyle = rgba(PALETTE.gold, 0.16);
        ctx.lineWidth = Math.max(0.6, cam.scale * 0.9);
        ctx.stroke();
      }
      if (b.px) {
        fillPoly(ctx, quadRight(cam, b.x, alt, b.z), shade(def.right, grain * depth * 0.98));
      }
      if (b.pz) {
        fillPoly(ctx, quadLeft(cam, b.x, alt, b.z), shade(def.left, grain * depth * 0.94));
      }
    }

    // a faint glow where the isle meets the night
    const gc = sx(cam, WORLD.centerX, WORLD.centerZ);
    const gy = sy(cam, WORLD.centerX, 7 + lift, WORLD.centerZ);
    const gg = ctx.createRadialGradient(gc, gy, 0, gc, gy, VIEW.tileW * 5.2 * cam.scale);
    gg.addColorStop(0, 'rgba(255,196,140,0.10)');
    gg.addColorStop(1, 'rgba(255,196,140,0)');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.ellipse(gc, gy, VIEW.tileW * 5.2 * cam.scale, VIEW.tileW * 2.4 * cam.scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- the Lantern Ring -------------------------------------------------
  function drawRing(ringScreenX, ringScreenY, time) {
    const x = ringScreenX;
    const y = ringScreenY;
    const R = Math.max(26, Math.min(camera.width, camera.height) * 0.085);
    const pulse = 0.86 + Math.sin(time * 1.7) * 0.14;

    // bloom that also lights the blocks below
    const bloom = ctx.createRadialGradient(x, y, 0, x, y, R * 3.4);
    bloom.addColorStop(0, 'rgba(255,205,120,' + 0.22 * pulse + ')');
    bloom.addColorStop(0.4, 'rgba(255,175,110,0.10)');
    bloom.addColorStop(1, 'rgba(255,160,100,0)');
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.arc(x, y, R * 3.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = 'rgba(255,198,110,0.85)';
    ctx.shadowBlur = 22;

    // outer ring
    ctx.beginPath();
    ctx.ellipse(0, 0, R, R * 0.46, 0, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(PALETTE.gold, 0.9);
    ctx.lineWidth = Math.max(1.6, R * 0.045);
    ctx.stroke();

    // concentric shimmer rings, slowly turning
    for (let i = 1; i <= 3; i++) {
      const k = 1 - i * 0.19;
      ctx.beginPath();
      ctx.ellipse(0, 0, R * k, R * 0.46 * k, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,236,190,' + (0.34 - i * 0.07) * pulse + ')';
      ctx.lineWidth = Math.max(0.8, R * 0.016);
      ctx.stroke();
    }

    // lanterns strung around the ring
    const count = 9;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + time * 0.22;
      const lx = Math.cos(a) * R;
      const ly = Math.sin(a) * R * 0.46;
      const lr = Math.max(1.6, R * 0.055) * (0.85 + Math.sin(time * 3 + i) * 0.18);
      const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr * 2.6);
      lg.addColorStop(0, 'rgba(255,246,214,0.98)');
      lg.addColorStop(0.35, 'rgba(255,206,124,0.75)');
      lg.addColorStop(1, 'rgba(255,180,90,0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lx, ly, lr * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ---- the keeper -------------------------------------------------------
  function drawPlayer(player, lift, time) {
    if (!player) return;
    const cam = camera;
    const bob = Math.sin(time * 3.1) * 0.055;
    const px = player.x;
    const pz = player.z;
    const py = player.y + bob + lift;

    // lantern light pooling on the blocks beneath
    const lx = sx(cam, px + 0.42, pz - 0.42);
    const ly = sy(cam, px + 0.42, py + 0.35, pz - 0.42);
    const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 74 * cam.scale);
    glow.addColorStop(0, 'rgba(255,206,132,0.34)');
    glow.addColorStop(0.5, 'rgba(255,186,120,0.13)');
    glow.addColorStop(1, 'rgba(255,180,110,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(lx, ly, 74 * cam.scale, 0, Math.PI * 2);
    ctx.fill();

    // a small voxel keeper: two cubes and a lantern
    const bodyTop = '#4a5a72';
    const bodyL = '#2f3c50';
    const bodyR = '#3a475e';
    miniCube(cam, px - 0.24, py + 0.16, pz - 0.24, 0.5, bodyTop, bodyL, bodyR);

    const headTop = '#f0e2cb';
    const headL = '#c9b79c';
    const headR = '#dccbb1';
    miniCube(cam, px - 0.17, py + 0.68, pz - 0.17, 0.36, headTop, headL, headR);

    // lantern
    const ls = 0.22;
    miniCube(cam, px + 0.3, py + 0.38, pz - 0.34, ls, '#ffd98a', '#c99a4e', '#e8b968');
  }

  function miniCube(cam, x, y, z, size, top, left, right) {
    const x1 = x + size;
    const z1 = z + size;
    const y1 = y + size;
    fillPoly(ctx, [
      sx(cam, x, z), sy(cam, x, y1, z),
      sx(cam, x1, z), sy(cam, x1, y1, z),
      sx(cam, x1, z1), sy(cam, x1, y1, z1),
      sx(cam, x, z1), sy(cam, x, y1, z1),
    ], top);
    fillPoly(ctx, [
      sx(cam, x1, z), sy(cam, x1, y, z),
      sx(cam, x1, z), sy(cam, x1, y1, z),
      sx(cam, x1, z1), sy(cam, x1, y1, z1),
      sx(cam, x1, z1), sy(cam, x1, y, z1),
    ], right);
    fillPoly(ctx, [
      sx(cam, x, z1), sy(cam, x, y, z1),
      sx(cam, x1, z1), sy(cam, x1, y, z1),
      sx(cam, x1, z1), sy(cam, x1, y1, z1),
      sx(cam, x, z1), sy(cam, x, y1, z1),
    ], left);
  }

  // ---- cursor feedback --------------------------------------------------
  function drawTargetBlock(block, lift, time) {
    if (!block) return;
    const cam = camera;
    const alt = block.y + lift;
    ctx.save();
    ctx.beginPath();
    const q = quadOnTop(cam, block.x, alt, block.z);
    ctx.moveTo(q[0], q[1]);
    for (let i = 2; i < q.length; i += 2) ctx.lineTo(q[i], q[i + 1]);
    ctx.closePath();
    ctx.strokeStyle = rgba(PALETTE.ink, 0.55 + Math.sin(time * 5) * 0.18);
    ctx.lineWidth = Math.max(1, cam.scale * 1.6);
    ctx.stroke();
    // corner ticks
    ctx.fillStyle = rgba(PALETTE.gold, 0.9);
    for (let i = 0; i < 8; i += 2) {
      ctx.beginPath();
      ctx.arc(q[i], q[i + 1], Math.max(1, cam.scale * 1.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStackGhost(block, type, lift, time) {
    if (!block) return;
    const def = BLOCKS[type] || BLOCKS.chalk;
    const cam = camera;
    const alt = block.y + lift;
    ctx.save();
    ctx.globalAlpha = 0.42 + Math.sin(time * 4) * 0.1;
    const qTop = quadOnTop(cam, block.x, alt, block.z);
    const qR = quadRight(cam, block.x, alt, block.z);
    const qL = quadLeft(cam, block.x, alt, block.z);
    fillPoly(ctx, qTop, def.top);
    fillPoly(ctx, qR, def.right);
    fillPoly(ctx, qL, def.left);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = rgba(PALETTE.cyan, 0.85);
    ctx.lineWidth = Math.max(1, cam.scale * 1.4);
    for (const q of [qTop, qR, qL]) {
      ctx.beginPath();
      ctx.moveTo(q[0], q[1]);
      for (let i = 2; i < q.length; i += 2) ctx.lineTo(q[i], q[i + 1]);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- particles --------------------------------------------------------
  function drawParticles(particles, lift) {
    if (!particles || !particles.length) return;
    const cam = camera;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const x = sx(cam, p.x, p.z);
      const y = sy(cam, p.x, p.y + (lift || 0), p.z);
      const r = Math.max(0.8, (p.r || 2) * cam.scale);
      const a = Math.max(0, p.life || 1);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
      g.addColorStop(0, 'rgba(255,232,190,' + a * 0.95 + ')');
      g.addColorStop(0.4, 'rgba(255,196,128,' + a * 0.4 + ')');
      g.addColorStop(1, 'rgba(255,170,110,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawVignette() {
    const { width: W, height: H } = camera;
    const g = ctx.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.32, W * 0.5, H * 0.5, Math.max(W, H) * 0.78);
    g.addColorStop(0, 'rgba(8,5,16,0)');
    g.addColorStop(1, 'rgba(8,5,16,0.45)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // ---- frame ------------------------------------------------------------
  function draw(frame) {
    if (!camera.width) resize();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, camera.width, camera.height);

    const time = frame.time || 0;
    const lift = frame.lift || 0;
    const tide = frame.tide != null ? frame.tide : RULES.seaStart;

    fitFrame(frame.world, frame.player, lift, time);

    drawSky(time);
    drawDistantRocks(time);
    drawIsland(frame.world, lift, time);

    const ringX = sx(camera, WORLD.centerX, WORLD.centerZ);
    const ringY = sy(camera, WORLD.centerX, RULES.ringAlt, WORLD.centerZ);
    camera.ringX = ringX;
    camera.ringY = ringY;
    drawRing(ringX, ringY, time);

    drawPlayer(frame.player, lift, time);

    if (frame.target) drawTargetBlock(frame.target, lift, time);
    if (frame.ghost) drawStackGhost(frame.ghost, frame.ghostType, lift, time);
    drawParticles(frame.particles, lift);

    drawCloudSea(tide);
    camera.tideY = sy(camera, WORLD.centerX, tide, WORLD.centerZ);
    drawVignette();
  }

  // canvas pixels -> the unscaled world-pixel space the picker projects into
  // The drawing maps scene pixels to the canvas as
  //   screen = width/2 + (scene - mid) * scale
  // so inverting it needs the mid offsets, not the camera origin.
  function toScene(px, py) {
    return {
      x: (px - camera.width * 0.5) / camera.scale + camera.midX,
      y: (py - camera.height * 0.5) / camera.scale + camera.midY,
    };
  }

  return {
    camera,
    resize,
    draw,
    drawSky,
    drawDistantRocks,
    drawCloudSea,
    drawIsland,
    drawRing,
    drawPlayer,
    drawTargetBlock,
    drawStackGhost,
    drawParticles,
    toScene,
    project: (x, y, z) => ({ x: sx(camera, x, z), y: sy(camera, x, y, z) }),
    sx: (x, z) => sx(camera, x, z),
    sy: (x, y, z) => sy(camera, x, y, z),
  };
}
