import { MeshPlane, Texture } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import { ARASH_HEAD, RAHA_HEAD, RACE_WHEEL, RIDER_SPRITE } from '../bike/riderSpriteGeometry';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import type { PhysicsSnapshot } from '../physics/PhysicsWorld';
import { profileHeight, terrainProfile } from './trackProfile';
import type { TrackDefinition } from './desertTrackData';

type Rider = 'motorcycle' | 'sport' | 'raha';
const { rearAxle, frontAxle } = RIDER_SPRITE;
const span = frontAxle.x - rearAxle.x;
const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;

// Bake the actual rider, frame and wheels only on a vehicle change. A soft
// outline in the source texture avoids a screen-sized blur pass per frame.
function silhouette(art: GameArtwork, rider: Rider) {
  const shape = document.createElement('canvas');
  shape.width = 320;
  shape.height = 224;
  const ctx = shape.getContext('2d')!;
  const source = (key: keyof GameArtwork) => art[key].source.resource as CanvasImageSource;
  ctx.setTransform(.2, 0, 0, .2, 6.4, 3.2);
  const { radius, frontOffsetX, rearOffsetX } = PHYSICS_CONFIG.wheels;
  const k = radius * span / (frontOffsetX - rearOffsetX) / RACE_WHEEL.radius;
  const wheel = art['race-wheel'];
  for (const axle of [rearAxle, frontAxle]) {
    ctx.drawImage(source('race-wheel'), axle.x - RACE_WHEEL.x * k, axle.y - RACE_WHEEL.y * k, wheel.width * k, wheel.height * k);
  }
  ctx.drawImage(source(rider === 'raha' ? 'raha-body' : rider === 'sport' ? 'sport-body' : 'rider-body'), 0, 0);
  const head = rider === 'raha' ? RAHA_HEAD : rider === 'motorcycle' ? ARASH_HEAD :
    { offset: RIDER_SPRITE.headOffset, scale: RIDER_SPRITE.headScale };
  ctx.translate(head.offset.x, head.offset.y);
  ctx.scale(head.scale.x, head.scale.y);
  ctx.drawImage(source(rider === 'raha' ? 'raha-head' : rider === 'sport' ? 'rider-head' : 'arash-head'), 0, 0);
  const shade = document.createElement('canvas');
  shade.width = shape.width;
  shade.height = shape.height;
  const pen = shade.getContext('2d')!;
  pen.shadowColor = '#351c2a';
  pen.shadowOffsetX = 400;
  pen.shadowBlur = 6;
  pen.drawImage(shape, -400, 0);
  const texture = Texture.from(shade);
  texture.source.autoGenerateMipmaps = true;
  return texture;
}

/** Project away from the sun, towards the near shoulder. The two axles
 * carry the tilt of the rig. The mesh follows the road even on a crest. */
export class RiderShadow {
  readonly mesh: MeshPlane;
  constructor(art: GameArtwork, rider: Rider) {
    this.mesh = new MeshPlane({ texture: silhouette(art, rider), verticesX: 12, verticesY: 6 });
    this.mesh.label = 'shadow:cast';
    this.mesh.visible = false;
  }

  update(track: TrackDefinition, pose: PhysicsSnapshot, slope: number, strength: number) {
    const { mesh } = this;
    mesh.visible = strength > .02;
    if (!mesh.visible) return;
    mesh.alpha = Math.min(.38, strength * .86);
    const { rearWheel: a, frontWheel: b, chassis } = pose;
    const dx = b.x - a.x, dy = b.y - a.y;
    const profile = terrainProfile(track);
    const base = profileHeight(profile, chassis.x);
    const grade = Math.tan(slope);
    const { positions, uvs } = mesh.geometry;
    for (let i = 0; i < uvs.length; i += 2) {
      const along = (1600 * uvs[i] - 32 - rearAxle.x) / span;
      const up = (rearAxle.y + 16 - 1120 * uvs[i + 1]) / span;
      const x = a.x + dx * along - dy * up;
      const y = a.y + dy * along + dx * up;
      const height = Math.max(0, y - base - (x - chassis.x) * grade);
      const cast = x - .69 * height / (1 - .42 * grade);
      const offset = .335 * height / (1 + .26 * height);
      positions[i] = cast * ppm;
      positions[i + 1] = (offset - profileHeight(profile, cast)) * ppm;
    }
    mesh.geometry.getBuffer('aPosition').update();
  }

  destroy() {
    this.mesh.destroy({ texture: true, textureSource: true });
  }
}
