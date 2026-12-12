import { Assets, Texture } from 'pixi.js';
import { RACE_WHEEL, RIDER_SPRITE_FILES, type RiderSpriteKey } from '../bike/riderSpriteGeometry';
import { PAINTED_ART, type PaintedArtKey } from './paintedManifest';

// DOM controls and dials load their own images. Keep them out of the permanent
// Pixi texture cache, along with the unused prototype scenery.
const domOnly = [
  'plants', 'rock', 'speedFace', 'fuelFace', 'needle', 'plaque',
  'brake_normal', 'brake_pressed', 'gas_normal', 'gas_pressed',
  'motorcycleGauge', 'sportGauge', 'jeepGauge', 'buggyGauge', 'gaugeNeedle',
  'motoBrake', 'motoBrakePressed', 'motoThrottle', 'motoThrottlePressed',
] as const satisfies readonly PaintedArtKey[];
type WorldKey = Exclude<PaintedArtKey, typeof domOnly[number]>;
const worldKeys = (Object.keys(PAINTED_ART) as PaintedArtKey[])
  .filter((key): key is WorldKey => !(domOnly as readonly PaintedArtKey[]).includes(key));
const distantArt = new Set<WorldKey>([
  'routeLandmarks', 'routeLandscapes', 'routeWaypoints', 'windcatcherGate',
  'fridayCrowd', 'fridayFence', 'fridayRoadsideAtlas', 'villageOasis', 'villageWindcatchers',
  'villageCaravanserai', 'bridgeRailing', 'bridgePlanks', 'coin', 'fuel', 'sign',
  'layeredRock', 'leafBush', 'sageBush', 'dryGrass', 'sandstone', 'granite', 'pebbles',
]);
export type GameArtwork = Record<RiderSpriteKey | WorldKey | 'race-wheel-spin', Texture>;
let artworkPromise: Promise<GameArtwork> | undefined;
let progress = 0;
const progressListeners = new Set<(ratio: number) => void>();

/** Bundled relative URLs work in Vite and offline Capacitor. */
export function loadGameArtwork(onProgress?: (ratio: number) => void): Promise<GameArtwork> {
  if (onProgress) { progressListeners.add(onProgress); onProgress(progress); }
  if (!artworkPromise) {
    const total = Object.keys(RIDER_SPRITE_FILES).length + worldKeys.length;
    let loaded = 0;
    const report = () => {
      progress = ++loaded / total;
      progressListeners.forEach(listener => listener(progress));
    };
    const sprites = Object.entries(RIDER_SPRITE_FILES).map(async ([key, file]) => {
      const url = new URL(`./assets/art/${file}`, document.baseURI).href;
      const texture = await Assets.load<Texture>(url);
      // Character sprites are much larger than their screen footprint. Trilinear
      // minification prevents hair, wheel spokes and jacket details from shimmering.
      texture.source.autoGenerateMipmaps = true;
      texture.source.scaleMode = 'linear';
      report();
      return [key, texture] as const;
    });
    const painted = worldKeys.map(async key => {
      const file = PAINTED_ART[key];
      const url = new URL(`./assets/art/${file}`, document.baseURI).href;
      const texture = await Assets.load<Texture>(url);
      if (distantArt.has(key)) {
        texture.source.autoGenerateMipmaps = true;
        texture.source.scaleMode = 'linear';
      }
      report();
      return [key, texture] as const;
    });
    artworkPromise = Promise.all([...sprites, ...painted]).then(entries => {
      const artwork = Object.fromEntries(entries) as GameArtwork;
      artwork['race-wheel-spin'] = makeSpinningWheelTexture(artwork['race-wheel']);
      return artwork;
    });
  }
  return artworkPromise.finally(() => { if (onProgress) progressListeners.delete(onProgress); });
}


// Average angular samples so a fast wheel reads as motion instead of flickering
// between individual spokes at mobile refresh rates. Shared by both motorcycles.
function makeSpinningWheelTexture(wheel: Texture): Texture {
  const resource = wheel.source.resource as CanvasImageSource | undefined;
  if (!resource) return wheel;
  const canvas = document.createElement('canvas');
  canvas.width = wheel.width;
  canvas.height = wheel.height;
  const context = canvas.getContext('2d');
  if (!context) return wheel;
  const samples = 32;
  context.globalCompositeOperation = 'lighter';
  context.globalAlpha = 1 / samples;
  for (let i = 0; i < samples; i++) {
    const angle = 2 * Math.PI * i / samples;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    context.setTransform(cos, sin, -sin, cos, RACE_WHEEL.x, RACE_WHEEL.y);
    context.drawImage(resource, -RACE_WHEEL.x, -RACE_WHEEL.y);
  }
  const motion = Texture.from(canvas);
  motion.source.autoGenerateMipmaps = true;
  return motion;
}
