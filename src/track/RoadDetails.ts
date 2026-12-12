import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { roadSurfaceAt, type TrackDefinition } from './desertTrackData';

type Canvas = CanvasRenderingContext2D;
type Height = (x: number) => number;
const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;

// World cells make the stamps identical on both sides of a chunk join,
// including when the renderer re-bakes the same area on the way back.
function noise(i: number) {
  const n = Math.sin(i * 151.79 + 37.123) * 43758.5453;
  return n - Math.floor(n);
}

function facet(ctx: Canvas, x: number, y: number, r: number, buried: boolean) {
  ctx.fillStyle = buried ? '#46193054' : '#57242966';
  ctx.beginPath();
  ctx.ellipse(x - r * .38, y + .42 * r, r * 1.33, r * .39, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = buried ? '#c5704169' : '#b66531cf';
  ctx.beginPath();
  ctx.moveTo(x - r, y + r * .35);
  ctx.lineTo(x - r * .48, y - .38 * r);
  ctx.lineTo(x + r * .42, y - .65 * r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + r * .43, y + r * .46);
  ctx.fill();
  ctx.fillStyle = buried ? '#ffb55b55' : '#ffe3a2eb';
  ctx.beginPath();
  ctx.moveTo(x - r * .79, y);
  ctx.lineTo(x + r * .42, y - r * .65);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r * .11);
  ctx.fill();
}

export function paintSurfaceDetails(ctx: Canvas, left: number, right: number, track: TrackDefinition, height: Height) {
  ctx.save();
  ctx.lineCap = 'round';
  // Wind ripples on loose sand, chipped clay and pressed wheel ruts on dirt.
  for (let i = Math.floor(left / 54) - 1; i <= Math.ceil(right / 54); i++) {
    const x = i * 54;
    const type = roadSurfaceAt(track, (x + 25) / ppm);
    if (type !== 'dirt' && type !== 'sand') continue;
    const seed = i * 71;
    const sand = type === 'sand';
    const side = noise(seed) > .52 ? -1 : 1;
    if (sand && noise(seed + 1) < .8) {
      for (let k = 0; k < 4; k++) {
        const a = x + 7 + k * 11;
        const d = 2 + noise(seed + k + 5) * 5;
        const h = side === 1 ? 17 : 11;
        const b = a + 8 + d;
        ctx.beginPath();
        ctx.moveTo(a, height(a) + side * h);
        ctx.quadraticCurveTo(a + d, height(a + d) + side * (h - 1), b, height(b) + side * d);
        ctx.strokeStyle = '#a7512647';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // A shorter sunlit lip.
        ctx.beginPath();
        ctx.moveTo(a + 1, height(a + 1) + side * h + 1.2);
        ctx.lineTo(a + d, height(a + d) + side * (h - 1) + 1.2);
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#ffe098b0';
        ctx.stroke();
      }
    } else if (!sand && noise(seed + 4) < .34) {
      const px = x + 24 + noise(seed + 5) * 6;
      const scale = side * (.55 + .67 * noise(seed + 12));
      const crack = (u: number, v: number) => {
        const a = px + u * scale;
        ctx.lineTo(a, height(a) + v);
      };
      ctx.beginPath();
      for (const [u, v] of [[1, 21], [9, 15], [7, 12], [16, 8], [26, 8], [32, 4]]) {
        crack(u, v);
      }
      ctx.moveTo(px + 16 * scale, height(px + 16 * scale) + 8);
      crack(18, 13);
      crack(25, 15);
      ctx.lineWidth = .94;
      ctx.strokeStyle = '#73322164';
      ctx.stroke();
    }
    const gravel = sand ? 2 : 5;
    for (let k = 0; k < gravel; k++) {
      const px = x + noise(seed + k + 14) * 52;
      const py = height(px) + (k === 1 ? -9 : 11) + (noise(seed + 21 + k) - .42) * 10;
      facet(ctx, px, py, .64 + noise(seed + 32 + k) * (sand ? .84 : 1.9), false);
    }
  }

  // Follow the actual contact curve rather than rotating a flat tire decal.
  for (let i = Math.floor(left / 150) - 1; i <= Math.ceil(right / 150); i++) {
    const x = i * 150;
    const sand = roadSurfaceAt(track, (x + 75) / ppm) === 'sand';
    const start = x + noise(i) * 21;
    const n = 11 + Math.floor(noise(i - 6) * 14);
    for (const lane of [8, -5]) {
      if (lane < 0 && noise(i + 23) < .54) continue;
      ctx.beginPath();
      let active = false;
      for (let k = 0; k < n; k++) {
        const px = start + k * 5.5;
        const material = roadSurfaceAt(track, px / ppm);
        if (material === 'wood' || material === 'cobble') { active = false; continue; }
        const py = height(px) + lane + 2.2 * Math.sin(px / 52) + Math.sin(px / 31);
        if (active) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
        active = true;
      }
      ctx.lineWidth = sand ? 3.4 : 2.8;
      ctx.strokeStyle = sand ? '#a64b2423' : '#68293225';
      ctx.stroke();
      ctx.setLineDash([2.4, 4.5]);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = sand ? '#a4492439' : '#7b351d48';
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  ctx.restore();
}

/** Sediment bands buckle independently of the surface as the track climbs. */
export function paintStrata(ctx: Canvas, left: number, right: number, height: Height) {
  ctx.save();
  for (const depth of [46, 91, 158]) {
    const start = Math.floor(left / 9) * 9 - 9;
    const end = Math.ceil(right / 9) * 9 + 9;
    const layer = (x: number) => height(x) + depth + 6 * Math.sin(x / 52 + depth) +
      depth * .1 * Math.sin(x / 109) + noise(x + depth) * 2;
    ctx.beginPath();
    for (let x = start; x <= end; x += 9) ctx.lineTo(x, layer(x));
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffbe6c59';
    ctx.lineWidth = 2;
    ctx.stroke();
    for (let x = end; x >= start; x -= 9) {
      ctx.lineTo(x, layer(x) + (1 + Math.cos(x / 87 + depth)) * 5 + noise(x) * 3);
    }
    ctx.fillStyle = '#5315313d';
    ctx.fill();
  }
  for (let i = Math.floor(left / 58) - 1; i <= Math.ceil(right / 58); i++) {
    const x = i * 58 + noise(i) * 38;
    const y = 41 + noise(i * 12) * 77;
    const size = 2 + noise(i * 71) * 5;
    facet(ctx, x, height(x) + y, size, true);
    facet(ctx, x + 10, height(x + 10) + y + 3, size * .5, true);
  }
  ctx.restore();
}
