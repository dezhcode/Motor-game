import { Rectangle, Texture } from 'pixi.js';
import type { GameArtwork } from './GameArtwork';

// Source pixels, excluding the transparent gutters and neighbouring rows.
// Keep the slices in the lifetime of the atlas, including across stage replays.
export const ROUTE_FRAMES = {
  garage:   ['routeLandmarks',  22,   3, 1730, 303],
  citadel:  ['routeLandmarks',  12, 313, 1750, 263],
  cistern:  ['routeLandmarks',   5, 584, 1764, 293],
  oasis:    ['routeLandscapes',  0,   0, 2172, 254],
  kaluts:   ['routeLandscapes',  0, 269, 2172, 219],
  saltLake: ['routeLandscapes',  0, 511, 2172, 213],
  mills:    ['routeWaypoints',    6,  22,  753, 303],
  orchard:  ['routeWaypoints',  774,  10,  754, 313],
  camels:   ['routeWaypoints',    2, 379,  764, 258],
  camp:     ['routeWaypoints',  773, 335,  759, 306],
  hoodoo:   ['routeWaypoints',    2, 668,  760, 327],
  observatory: ['routeWaypoints', 774, 653, 757, 345],
} as const;
export type RouteArt = keyof typeof ROUTE_FRAMES;
const frames = new WeakMap<Texture, Partial<Record<RouteArt, Texture>>>();

export function routeTexture(art: GameArtwork, name: RouteArt): Texture {
  const [key, x, y, w, h] = ROUTE_FRAMES[name];
  const atlas = art[key];
  let slices = frames.get(atlas);
  if (!slices) {
    slices = {};
    frames.set(atlas, slices);
  }
  return slices[name] ??= new Texture({ source: atlas.source, frame: new Rectangle(x, y, w, h) });
}
