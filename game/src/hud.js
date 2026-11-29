import { RULES, PALETTE, BLOCKS } from './config.js';

// The in-canvas HUD: altitude meter on the left, cloud-tide gauge on the right,
// the Lantern Ring compass across the top, block chips and controls below.
// Thin strokes, small caps, and everything scaled so 1280x480 still reads.

const INK = PALETTE.ink;
const ORDER = ['loam', 'chalk', 'pumice', 'basalt', 'keel'];

function font(px, weight) {
  return (weight || 700) + ' ' + px.toFixed(1) + 'px "Helvetica Neue", Helvetica, Arial, sans-serif';
}

function spacedWidth(ctx, text, gap) {
  let w = 0;
  for (let i = 0; i < text.length; i++) w += ctx.measureText(text[i]).width + (i < text.length - 1 ? gap : 0);
  return w;
}

function spaced(ctx, text, x, y, gap) {
  // drawn glyph by glyph from an absolute x, so alignment must not shift it
  ctx.textAlign = 'left';
  let cx = x;
  for (let i = 0; i < text.length; i++) {
    ctx.fillText(text[i], cx, y);
    cx += ctx.measureText(text[i]).width + gap;
  }
  return cx;
}

function spacedRight(ctx, text, right, y, gap) {
  const w = spacedWidth(ctx, text, gap);
  spaced(ctx, text, right - w, y, gap);
}

function box(ctx, x, y, w, h, r) {
  const rad = Math.min(r, h * 0.5, w * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function drawHud(ctx, w, h, s) {
  const k = Math.max(0.82, Math.min(1.14, h / 720));
  const pad = Math.round(26 * k);
  const top = Math.max(Math.round(96 * k), Math.round(h * 0.19));
  const bottom = h - Math.round(88 * k);
  const altMin = -3;
  const altMax = RULES.ringAlt + 2;
  const altToY = (alt) => bottom - ((alt - altMin) / (altMax - altMin)) * (bottom - top);

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // ---- title ----------------------------------------------------------
  ctx.fillStyle = INK;
  ctx.font = font(21 * k, 800);
  spaced(ctx, 'LEVITY', pad, pad + 16 * k, 5.5 * k);
  ctx.fillStyle = 'rgba(244,232,216,0.46)';
  ctx.font = font(9 * k, 700);
  spaced(ctx, 'THE ISLE GROWS LIGHTER AS YOU DIG', pad, pad + 31 * k, 1.9 * k);

  // ---- altitude meter (left) -----------------------------------------
  const mx = pad + 5 * k;
  ctx.strokeStyle = 'rgba(244,232,216,0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(mx, top);
  ctx.lineTo(mx, bottom);
  ctx.stroke();

  ctx.font = font(8.5 * k, 700);
  for (let alt = 0; alt <= RULES.ringAlt; alt += 5) {
    const y = altToY(alt);
    ctx.strokeStyle = 'rgba(244,232,216,0.10)';
    ctx.beginPath();
    ctx.moveTo(mx - 4 * k, y);
    ctx.lineTo(mx + 4 * k, y);
    ctx.stroke();
    ctx.fillStyle = 'rgba(244,232,216,0.30)';
    ctx.fillText(String(alt), mx + 9 * k, y + 3);
  }

  // gold marker: the ring's altitude, the thing to reach
  const ringY = altToY(RULES.ringAlt);
  ctx.strokeStyle = 'rgba(255,204,102,0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(mx - 7 * k, ringY);
  ctx.lineTo(mx + 7 * k, ringY);
  ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(mx + 10 * k, ringY);
  ctx.lineTo(mx + 16 * k, ringY - 3.5 * k);
  ctx.lineTo(mx + 16 * k, ringY + 3.5 * k);
  ctx.closePath();
  ctx.fill();
  ctx.font = font(8 * k, 800);
  ctx.fillStyle = 'rgba(255,204,102,0.9)';
  spaced(ctx, 'RING', mx + 20 * k, ringY + 3, 1.4 * k);

  // keeper marker
  const altitude = s.altitude || 0;
  const py = Math.max(top, Math.min(bottom, altToY(altitude)));
  ctx.fillStyle = PALETTE.cyan;
  ctx.beginPath();
  ctx.arc(mx, py, 3.4 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(127,212,232,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(mx, py, 7 * k, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(127,212,232,0.92)';
  ctx.font = font(9 * k, 700);
  ctx.fillText(altitude.toFixed(1) + ' ALT', mx + 11 * k, py - 7 * k);

  ctx.fillStyle = 'rgba(244,232,216,0.34)';
  ctx.font = font(8 * k, 700);
  spaced(ctx, 'ALTITUDE', mx - 3 * k, top - 8 * k, 1.6 * k);

  // ---- tide gauge (right) --------------------------------------------
  const barW = 9 * k;
  const barX = w - pad - barW - 16 * k;
  const tideTop = top;
  const tideBottom = bottom;
  const tideY = Math.max(tideTop - 40, Math.min(tideBottom, altToY(s.tide)));
  const keelY = altToY(s.keel);

  ctx.fillStyle = 'rgba(244,232,216,0.06)';
  box(ctx, barX, tideTop, barW, tideBottom - tideTop, barW * 0.5);
  ctx.fill();

  // the climbing cloud sea
  const fillTop = Math.max(tideTop, tideY);
  if (fillTop < tideBottom) {
    const grad = ctx.createLinearGradient(0, tideBottom, 0, fillTop);
    grad.addColorStop(0, 'rgba(181,143,176,0.30)');
    grad.addColorStop(0.6, 'rgba(201,117,106,0.55)');
    grad.addColorStop(1, 'rgba(255,214,180,0.85)');
    ctx.fillStyle = grad;
    box(ctx, barX, fillTop, barW, tideBottom - fillTop, barW * 0.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,226,199,0.85)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(barX - 2 * k, fillTop);
    ctx.lineTo(barX + barW + 2 * k, fillTop);
    ctx.stroke();
  }

  // the keel line: cross it and the run is over
  ctx.strokeStyle = 'rgba(201,117,106,0.9)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([3 * k, 3 * k]);
  ctx.beginPath();
  ctx.moveTo(barX - 6 * k, keelY);
  ctx.lineTo(barX + barW + 6 * k, keelY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(244,232,216,0.34)';
  ctx.font = font(8 * k, 700);
  const tideLabelW = spacedWidth(ctx, 'TIDE', 1.6 * k);
  spaced(ctx, 'TIDE', barX + barW * 0.5 - tideLabelW * 0.5, top - 8 * k, 1.6 * k);
  ctx.fillStyle = 'rgba(255,226,199,0.85)';
  ctx.font = font(9 * k, 700);
  const tideText = (s.tide >= 0 ? '+' : '') + s.tide.toFixed(1);
  ctx.fillText(tideText, barX + barW * 0.5 - ctx.measureText(tideText).width * 0.5, tideY - 8 * k);

  // ---- objective compass (top centre) --------------------------------
  const cx = w * 0.5;
  const cy = pad + 20 * k;
  const rr = 15 * k;
  const above = RULES.ringAlt - altitude;
  const atHeart = (s.heartDist || 0) <= RULES.winRadius;

  ctx.strokeStyle = 'rgba(255,204,102,0.55)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rr, rr * 0.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,204,102,0.28)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, rr * 0.62, rr * 0.31, 0, 0, Math.PI * 2);
  ctx.stroke();

  const pulse = 0.55 + Math.sin((s.time || 0) * 2.2) * 0.25;
  ctx.fillStyle = 'rgba(255,204,102,' + pulse + ')';
  ctx.beginPath();
  ctx.arc(cx, cy, 2.6 * k, 0, Math.PI * 2);
  ctx.fill();

  if (above > 0) {
    ctx.strokeStyle = 'rgba(244,232,216,0.6)';
    ctx.lineWidth = 1.2;
    const ay = cy - rr - 5 * k;
    ctx.beginPath();
    ctx.moveTo(cx, ay);
    ctx.lineTo(cx, ay - 7 * k);
    ctx.moveTo(cx - 3 * k, ay - 4 * k);
    ctx.lineTo(cx, ay - 7.5 * k);
    ctx.lineTo(cx + 3 * k, ay - 4 * k);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,204,102,0.95)';
  ctx.font = font(9.5 * k, 800);
  const line1 = above > 0 ? above.toFixed(1) + ' TO THE RING' : 'THE RING IS HERE';
  spaced(ctx, line1, cx - spacedWidth(ctx, line1, 1.4 * k) * 0.5, cy + rr + 13 * k, 1.4 * k);
  ctx.font = font(8 * k, 700);
  ctx.fillStyle = atHeart ? 'rgba(127,212,232,0.95)' : 'rgba(244,232,216,0.42)';
  const line2 = atHeart ? 'OVER THE HEART' : 'DRIFT TO THE HEART';
  spaced(ctx, line2, cx - spacedWidth(ctx, line2, 1.5 * k) * 0.5, cy + rr + 24 * k, 1.5 * k);
  ctx.textAlign = 'left';

  // ---- carried block + chips (bottom) --------------------------------
  const chipY = h - Math.round(42 * k);
  const chipH = 22 * k;
  let chipX = pad;

  const carried = s.carried || 'chalk';
  const heldText = 'HELD  ' + (BLOCKS[carried] ? BLOCKS[carried].name.toUpperCase() : 'NONE');
  ctx.font = font(8.5 * k, 800);
  const heldW = spacedWidth(ctx, heldText, 1.2 * k) + 16 * k;
  ctx.fillStyle = 'rgba(255,204,102,0.12)';
  box(ctx, chipX, chipY, heldW, chipH, 4 * k);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,204,102,0.6)';
  ctx.lineWidth = 1;
  box(ctx, chipX, chipY, heldW, chipH, 4 * k);
  ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  spaced(ctx, heldText, chipX + 8 * k, chipY + chipH * 0.66, 1.2 * k);
  chipX += heldW + 8 * k;

  ctx.font = font(9 * k, 700);
  for (let i = 0; i < ORDER.length; i++) {
    const type = ORDER[i];
    const count = (s.counts && s.counts[type]) || 0;
    if (!count) continue;
    const def = BLOCKS[type];
    const label = String(count);
    const cw = 16 * k + ctx.measureText(label).width + 14 * k;
    ctx.fillStyle = 'rgba(12,9,24,0.5)';
    box(ctx, chipX, chipY, cw, chipH, 4 * k);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244,232,216,0.10)';
    ctx.lineWidth = 1;
    box(ctx, chipX, chipY, cw, chipH, 4 * k);
    ctx.stroke();
    ctx.fillStyle = def ? def.top : INK;
    ctx.fillRect(chipX + 7 * k, chipY + chipH * 0.5 - 4 * k, 8 * k, 8 * k);
    ctx.fillStyle = 'rgba(244,232,216,0.78)';
    ctx.fillText(label, chipX + 19 * k, chipY + chipH * 0.68);
    chipX += cw + 6 * k;
  }

  // ---- controls line -------------------------------------------------
  ctx.font = font(8.5 * k, 700);
  ctx.fillStyle = 'rgba(244,232,216,0.40)';
  spacedRight(
    ctx,
    'WASD MOVE   ·   LMB MINE   ·   RMB/E STACK   ·   1-5 PICK   ·   R RESTART   ·   M SOUND' + (s.soundOn ? '' : ' OFF'),
    w - pad,
    chipY + chipH * 0.66,
    1.1 * k,
  );

  ctx.restore();
}
