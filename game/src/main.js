import { WORLD, RULES, PALETTE, BLOCKS } from './config.js';
import { World } from './world.js';
import { Player } from './player.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createSound } from './sound.js';
import { FX } from './fx.js';
import { drawHud } from './hud.js';
import { pickBlock } from './iso.js';
import { scenarioFor } from './shots.js';

// LEVITY. The isle's altitude is its weight: every block you take out lifts it,
// every block you stack pushes it back down. Climb to the Lantern Ring hanging
// over the heart while the cloud tide climbs the keel from below.
//
// ?seed=N fixes the isle. ?shot=title|quarry|tide|ring stages that scene, paints
// it a few times and sets window.__shotReady for a screenshot.

const CARRIED = ['loam', 'chalk', 'pumice', 'basalt'];
const ZERO_CAM = { cx: 0, cy: 0 };
const MAX_FRAME = 0.05;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') || '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const fx = new FX();
const sound = createSound();

const bootText = document.getElementById('hint');
if (bootText) bootText.classList.add('gone');

const game = {
  world: null,
  player: new Player(),
  lift: 0,
  mass: 0,
  baseMass: 1,
  tide: RULES.seaStart,
  tideV: RULES.seaRate,
  elapsed: 0,
  phase: 'title',
  hint: 1,
  carried: 1,
  soundOn: true,
  keel: 0,
  order: [],
  orderDirty: true,
  dust: [],
  bestAltitude: 0,
};

// ---- world helpers ----------------------------------------------------
function keelOf(world) {
  let low = WORLD.sizeY;
  for (const [k] of world.blocks) {
    const y = Number(k.split(',')[1]);
    if (y < low) low = y;
  }
  return low === WORLD.sizeY ? 0 : low;
}

function liftFor(mass) {
  return (game.baseMass - mass) * RULES.liftPerWeight;
}

function orderNow() {
  if (game.orderDirty) {
    game.order = game.world ? game.world.drawOrder() : [];
    game.orderDirty = false;
  }
  return game.order;
}

function pickTarget() {
  if (!game.world) return null;
  const sc = renderer.toScene(input.state.mx, input.state.my);
  return pickBlock(ZERO_CAM, orderNow(), sc.x, sc.y, game.lift);
}

function overlapsKeeper(c) {
  const p = game.player;
  return (
    Math.abs(p.x - (c.x + 0.5)) < 0.62 &&
    Math.abs(p.z - (c.z + 0.5)) < 0.62 &&
    p.y < c.y + 1 &&
    p.y + 1.35 > c.y
  );
}

function reachFromPlayer(x, y, z) {
  const dx = x - game.player.x;
  const dy = y - (game.player.y + 0.9 + game.lift);
  const dz = z - game.player.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function toast(text) {
  fx.float(canvas.clientWidth * 0.5, canvas.clientHeight * 0.66, text, PALETTE.ink);
}

// ---- dust in the isle's own space -------------------------------------
function spawnDust(x, y, z, count) {
  for (let i = 0; i < count; i++) {
    game.dust.push({
      x,
      y,
      z,
      vx: (Math.random() - 0.5) * 2.4,
      vy: 1 + Math.random() * 2.4,
      vz: (Math.random() - 0.5) * 2.4,
      life: 1,
      decay: 0.9 + Math.random() * 0.8,
      r: 1 + Math.random() * 1.6,
    });
  }
}

function updateDust(dt) {
  for (let i = game.dust.length - 1; i >= 0; i--) {
    const d = game.dust[i];
    d.life -= d.decay * dt;
    if (d.life <= 0) {
      game.dust.splice(i, 1);
      continue;
    }
    d.vy -= 7 * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.z += d.vz * dt;
  }
}

// ---- the two verbs ----------------------------------------------------
function onMine(block) {
  if (game.phase !== 'play' || !block) return;
  if (block.type === 'keel') {
    toast('THE KEEL HOLDS THE ISLE');
    sound.tick();
    return;
  }
  if (reachFromPlayer(block.x + 0.5, block.y + 0.5 + game.lift, block.z + 0.5) > RULES.reach) {
    toast('TOO FAR TO REACH');
    return;
  }

  const def = BLOCKS[block.type];
  const weight = game.world.massOf(block.type);
  game.world.set(block.x, block.y, block.z, null);
  game.mass -= weight;
  game.lift = liftFor(game.mass);
  game.orderDirty = true;

  const p = renderer.project(block.x + 0.5, block.y + 0.5 + game.lift, block.z + 0.5);
  const gain = weight * RULES.liftPerWeight;
  fx.burst(p.x, p.y, def.top, weight >= 2 ? 22 : 14);
  fx.float(p.x, p.y - 12, '+' + gain.toFixed(1) + ' LIFT', weight >= 2 ? PALETTE.gold : PALETTE.ink);
  if (weight >= 2) fx.shake(2.4);
  spawnDust(block.x + 0.5, block.y + 0.5, block.z + 0.5, weight >= 2 ? 18 : 10);
  sound.mine(block.type);
}

function onPlace(block) {
  if (game.phase !== 'play' || !block) return;
  const cell = { x: block.x, y: block.y + 1, z: block.z };
  if (!game.world.inBounds(cell.x, cell.y, cell.z) || game.world.get(cell.x, cell.y, cell.z)) return;
  if (overlapsKeeper(cell)) {
    toast('NOT UNDER YOUR OWN FEET');
    sound.tick();
    return;
  }
  const type = CARRIED[game.carried];
  const weight = game.world.massOf(type);
  if (reachFromPlayer(cell.x + 0.5, cell.y + 0.5 + game.lift, cell.z + 0.5) > RULES.reach + 0.6) {
    toast('TOO FAR TO STACK');
    return;
  }

  game.world.set(cell.x, cell.y, cell.z, type);
  game.mass += weight;
  game.lift = liftFor(game.mass);
  game.orderDirty = true;

  const p = renderer.project(cell.x + 0.5, cell.y + 0.5 + game.lift, cell.z + 0.5);
  fx.burst(p.x, p.y, BLOCKS[type].top, 8, 80);
  fx.float(p.x, p.y - 10, '-' + (weight * RULES.liftPerWeight).toFixed(1) + ' LIFT', PALETTE.cyan);
  sound.place();
}

// ---- rounds -----------------------------------------------------------
function startRound(scenario) {
  game.world = new World(seed);
  game.baseMass = Math.max(0.001, game.world.totalMass());
  game.mass = game.baseMass;
  game.player.reset(game.world);
  game.lift = 0;
  game.tide = RULES.seaStart;
  game.tideV = RULES.seaRate;
  game.elapsed = 0;
  game.hint = 1;
  game.dust.length = 0;
  game.keel = keelOf(game.world);
  game.orderDirty = true;

  if (scenario && scenario.build) scenario.build(game);

  game.mass = game.world.totalMass();
  game.lift = liftFor(game.mass);
  game.keel = keelOf(game.world);
  game.bestAltitude = game.player.y + game.lift;
  game.orderDirty = true;

  if (scenario) {
    if (scenario.phase) game.phase = scenario.phase;
    game.hint = scenario.hint !== undefined ? scenario.hint : 1;
  } else {
    game.phase = 'play';
  }
}

function begin() {
  startRound(null);
  game.hint = 1;
}

function win() {
  game.phase = 'won';
  fx.flash(PALETTE.gold);
  fx.shake(4);
  fx.float(canvas.clientWidth * 0.5, canvas.clientHeight * 0.5, 'THE RING ANSWERS', PALETTE.gold);
  sound.win();
}

function lose() {
  game.phase = 'lost';
  fx.flash('#c9756a');
  fx.shake(9);
  fx.float(canvas.clientWidth * 0.5, canvas.clientHeight * 0.5, 'THE TIDE TAKES THE KEEL', '#ffb0a0');
  sound.lose();
}

// ---- update -----------------------------------------------------------
function update(dt) {
  game.hint = Math.max(0, game.hint - dt / 6);
  updateDust(dt);
  if (game.phase !== 'play') return;

  game.elapsed += dt;
  game.tideV += RULES.seaAccel * dt;
  game.tide += game.tideV * dt;

  game.player.step(dt, input.state, game.world);
  game.lift = liftFor(game.mass);

  const altitude = game.player.y + game.lift;
  if (altitude > game.bestAltitude) game.bestAltitude = altitude;

  const dx = game.player.x - WORLD.centerX;
  const dz = game.player.z - WORLD.centerZ;
  const heartDist = Math.sqrt(dx * dx + dz * dz);

  if (altitude >= RULES.ringAlt - 1.2 && heartDist <= RULES.winRadius) {
    win();
    return;
  }
  if (game.tide >= game.keel + game.lift) lose();
}

// ---- HUD state --------------------------------------------------------
function hudState() {
  const counts = { loam: 0, chalk: 0, pumice: 0, basalt: 0, keel: 0 };
  if (game.world) {
    for (const type of game.world.blocks.values()) {
      if (counts[type] !== undefined) counts[type] += 1;
    }
  }
  const dx = game.player.x - WORLD.centerX;
  const dz = game.player.z - WORLD.centerZ;
  return {
    phase: game.phase,
    altitude: game.player.y + game.lift,
    lift: game.lift,
    tide: game.tide,
    keel: game.keel + game.lift,
    mass: game.mass,
    baseMass: game.baseMass,
    counts,
    carried: CARRIED[game.carried],
    soundOn: game.soundOn,
    time: game.elapsed,
    hint: game.hint,
    heartDist: Math.sqrt(dx * dx + dz * dz),
  };
}

// ---- overlay text -----------------------------------------------------
function font(px, weight) {
  return (weight || 700) + ' ' + px.toFixed(1) + 'px "Helvetica Neue", Helvetica, Arial, sans-serif';
}

function spacedCenter(text, cx, y, gap) {
  ctx.textAlign = 'left';
  let total = 0;
  for (let i = 0; i < text.length; i++) total += ctx.measureText(text[i]).width + (i < text.length - 1 ? gap : 0);
  let x = cx - total * 0.5;
  for (let i = 0; i < text.length; i++) {
    ctx.fillText(text[i], x, y);
    x += ctx.measureText(text[i]).width + gap;
  }
}

function drawOverlay(time) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const k = Math.max(0.82, Math.min(1.2, h / 720));
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  if (game.phase === 'title') {
    ctx.fillStyle = 'rgba(8,5,18,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.ink;
    ctx.font = font(58 * k, 800);
    spacedCenter('LEVITY', w * 0.5, h * 0.42, 13 * k);

    ctx.fillStyle = 'rgba(255,204,102,0.9)';
    ctx.font = font(11 * k, 700);
    spacedCenter('THE ISLE GROWS LIGHTER AS YOU DIG', w * 0.5, h * 0.42 + 24 * k, 2.6 * k);

    ctx.fillStyle = 'rgba(244,232,216,0.62)';
    ctx.font = font(11 * k, 600);
    spacedCenter('DIG DENSE STONE TO LIFT THE ISLE', w * 0.5, h * 0.42 + 56 * k, 1.4 * k);
    spacedCenter('STACK BLOCKS TO WEIGH IT BACK DOWN', w * 0.5, h * 0.42 + 72 * k, 1.4 * k);
    spacedCenter('REACH THE LANTERN RING BEFORE THE CLOUD TIDE TAKES THE KEEL', w * 0.5, h * 0.42 + 88 * k, 1.4 * k);

    const pulse = 0.55 + Math.sin(time * 2.4) * 0.3;
    ctx.fillStyle = 'rgba(244,232,216,' + pulse + ')';
    ctx.font = font(10 * k, 800);
    spacedCenter('CLICK OR PRESS ANY KEY', w * 0.5, h * 0.42 + 126 * k, 2 * k);
    ctx.textAlign = 'left';
    ctx.restore();
    return;
  }

  if (game.phase === 'won' || game.phase === 'lost') {
    const won = game.phase === 'won';
    ctx.fillStyle = won ? 'rgba(14,9,26,0.62)' : 'rgba(26,10,14,0.66)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';

    ctx.fillStyle = won ? PALETTE.gold : '#ffb0a0';
    ctx.font = font(40 * k, 800);
    spacedCenter(won ? 'THE LANTERN RING ANSWERS' : 'THE TIDE TOOK THE KEEL', w * 0.5, h * 0.44, 6 * k);

    ctx.fillStyle = 'rgba(244,232,216,0.7)';
    ctx.font = font(11 * k, 600);
    const line = won
      ? 'HUNG AT ' + (game.player.y + game.lift).toFixed(1) + ' ALTITUDE IN ' + game.elapsed.toFixed(1) + 'S'
      : 'THE ISLE WENT UNDER AT ' + (game.player.y + game.lift).toFixed(1) + ' ALTITUDE AFTER ' + game.elapsed.toFixed(1) + 'S';
    spacedCenter(line, w * 0.5, h * 0.44 + 30 * k, 1.6 * k);

    ctx.fillStyle = 'rgba(244,232,216,0.55)';
    ctx.font = font(10 * k, 800);
    spacedCenter('PRESS R TO LIFT ANOTHER ISLE', w * 0.5, h * 0.44 + 62 * k, 2.2 * k);
    ctx.textAlign = 'left';
    ctx.restore();
    return;
  }

  if (game.hint > 0) {
    const a = Math.min(1, game.hint) * 0.9;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(244,232,216,' + a * 0.75 + ')';
    ctx.font = font(9.5 * k, 700);
    spacedCenter('HEAVY STONE LIFTS · ANY BLOCK YOU STACK WEIGHS YOU DOWN', w * 0.5, h - 62 * k, 1.6 * k);
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

// ---- painting ---------------------------------------------------------
function paintFrame(time) {
  const target = game.phase === 'play' ? pickTarget() : null;
  const ghost = ghostFor(target);

  renderer.draw({
    world: game.world,
    player: game.player,
    lift: game.lift,
    tide: game.tide,
    time,
    target,
    ghost,
    ghostType: CARRIED[game.carried],
    particles: game.dust,
  });

  drawHud(ctx, canvas.clientWidth, canvas.clientHeight, hudState());
  fx.draw(ctx);
  drawOverlay(time);

  const o = fx.offset();
  canvas.style.transform = o.x || o.y ? 'translate(' + o.x.toFixed(1) + 'px,' + o.y.toFixed(1) + 'px)' : '';
}

function ghostFor(target) {
  if (!target || game.phase !== 'play') return null;
  const cell = { x: target.x, y: target.y + 1, z: target.z };
  if (!game.world.inBounds(cell.x, cell.y, cell.z)) return null;
  if (game.world.get(cell.x, cell.y, cell.z)) return null;
  if (overlapsKeeper(cell)) return null;
  return cell;
}

// ---- input ------------------------------------------------------------
input.setPicker((px, py) => {
  if (!game.world) return null;
  const sc = renderer.toScene(px, py);
  return pickBlock(ZERO_CAM, orderNow(), sc.x, sc.y, game.lift);
});

input.onAction((action) => {
  if (action.type === 'select') {
    game.carried = Math.max(0, Math.min(CARRIED.length - 1, action.index));
    sound.tick();
    return;
  }
  if (action.type === 'cycle') {
    game.carried = (game.carried + (action.dir || 1) + CARRIED.length) % CARRIED.length;
    sound.tick();
    return;
  }
  if (action.type === 'mute') {
    game.soundOn = sound.toggle();
    toast(game.soundOn ? 'SOUND ON' : 'SOUND OFF');
    return;
  }
  if (action.type === 'restart') {
    begin();
    return;
  }

  if (game.phase !== 'play') {
    if (action.type === 'mine' || action.type === 'place' || action.type === 'key') begin();
    return;
  }

  if (action.type === 'mine') onMine(input.pickAt(action.px, action.py));
  else if (action.type === 'place') onPlace(input.pickAt(action.px, action.py));
});

// ---- shots ------------------------------------------------------------
function runShot(name) {
  startRound(scenarioFor(name));
  let painted = 0;
  const t0 = 2.4;
  function paint() {
    paintFrame(t0 + painted * 0.05);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  input.state.mx = canvas.clientWidth * 0.5;
  input.state.my = canvas.clientHeight * 0.5;
  requestAnimationFrame(paint);
}

// ---- boot -------------------------------------------------------------
renderer.resize();
window.addEventListener('resize', () => renderer.resize());

// start the cursor over the heart of the isle so a highlight shows at once
input.state.mx = canvas.clientWidth * 0.5;
input.state.my = canvas.clientHeight * 0.5;

if (shotName) {
  runShot(shotName);
} else {
  startRound(null);
  game.phase = 'title';
  game.hint = 0;

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    update(dt);
    fx.update(dt, canvas.clientWidth, canvas.clientHeight);
    paintFrame(now / 1000);
  }
  requestAnimationFrame(frame);
}
