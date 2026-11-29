import { VIEW } from './config.js';

// Shared isometric projection. Renderer and mouse picker both go through here so
// what the player clicks is always the block that was drawn under the cursor.

export function makeCamera(width, height) {
  return {
    cx: Math.round(width * 0.5),
    cy: Math.round(height * 0.47),
    width,
    height,
  };
}

export function screenX(cam, x, z) {
  return cam.cx + (x - z) * (VIEW.tileW * 0.5);
}

// y is an altitude in block units; y+1 is the top of a cube based at y.
export function screenY(cam, x, y, z) {
  return cam.cy + (x + z) * (VIEW.tileH * 0.5) - y * VIEW.blockH;
}

function pt(cam, x, y, z) {
  return [screenX(cam, x, z), screenY(cam, x, y, z)];
}

export function blockFaces(cam, x, y, z) {
  const top = [
    ...pt(cam, x, y + 1, z),
    ...pt(cam, x + 1, y + 1, z),
    ...pt(cam, x + 1, y + 1, z + 1),
    ...pt(cam, x, y + 1, z + 1),
  ];
  const right = [
    ...pt(cam, x + 1, y, z),
    ...pt(cam, x + 1, y + 1, z),
    ...pt(cam, x + 1, y + 1, z + 1),
    ...pt(cam, x + 1, y, z + 1),
  ];
  const left = [
    ...pt(cam, x, y, z + 1),
    ...pt(cam, x + 1, y, z + 1),
    ...pt(cam, x + 1, y + 1, z + 1),
    ...pt(cam, x, y + 1, z + 1),
  ];
  return { top, right, left };
}

// Even-odd point in polygon over a flat [x0,y0,x1,y1,...] array.
export function pointInQuad(px, py, q) {
  let inside = false;
  const n = q.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = q[i * 2];
    const yi = q[i * 2 + 1];
    const xj = q[j * 2];
    const yj = q[j * 2 + 1];
    const hit = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

// order is far-to-near, so it is walked backwards: the nearest block under the
// cursor wins. lift shifts every altitude by the same block amount the
// renderer uses for the floating isle.
export function pickBlock(cam, order, px, py, liftBlocks) {
  const reachX = VIEW.tileW;
  const reachY = VIEW.tileH + VIEW.blockH * 3;
  const lift = liftBlocks || 0;
  for (let i = order.length - 1; i >= 0; i--) {
    const b = order[i];
    const alt = b.y + lift;
    const cx = screenX(cam, b.x + 0.5, b.z + 0.5);
    const cy = screenY(cam, b.x + 0.5, alt + 0.5, b.z + 0.5);
    if (Math.abs(px - cx) > reachX || Math.abs(py - cy) > reachY) continue;
    const faces = blockFaces(cam, b.x, alt, b.z);
    if (b.top && pointInQuad(px, py, faces.top)) return b;
    if (b.px && pointInQuad(px, py, faces.right)) return b;
    if (b.pz && pointInQuad(px, py, faces.left)) return b;
  }
  return null;
}
