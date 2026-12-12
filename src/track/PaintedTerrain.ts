import { paintStrata, paintSurfaceDetails } from './RoadDetails';
import { paintArcade } from './CaravanVault';
import { CanvasSource, Container, Rectangle, Sprite, Texture } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { sampleTrackHeight, type TrackDefinition } from './desertTrackData';
import { farShoulderOffset, ROAD_FAR_EDGE, ROAD_NEAR_EDGE, ROAD_TILE_WIDTH } from './roadDepth';
import { landingFlags } from '../camera/jumpView';
import { lowerBoundX, terrainProfile } from './trackProfile';

const CHUNK_WIDTH = 640;
const KEEP_MARGIN = CHUNK_WIDTH * 2;
const PREFETCH_MARGIN = 180;
const SOIL_DEPTH = 620;
const DETAIL_DEPTH = 232;
const SOIL_BASE = '#69331f';
const SURFACE_RESOLUTION = 2;
const SURFACE_HEIGHT = ROAD_FAR_EDGE + ROAD_NEAR_EDGE;
const SOIL_TOP = ROAD_NEAR_EDGE - 9;

type Point = { x: number; y: number };
type Tile = { canvas: HTMLCanvasElement; height: number; resolution: number };
type Chunk = {
  left: number;
  right: number;
  container?: Container;
  lower?: Container;
};

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function mirrorRightHalf(ctx: CanvasRenderingContext2D) {
  const { canvas } = ctx;
  const width = canvas.width / 2;
  ctx.save();
  ctx.translate(canvas.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(canvas, 0, 0, width, canvas.height, 0, 0, width, canvas.height);
  ctx.restore();
}

function mirroredStrip(texture: Texture, width: number, height: number, resolution: number): Tile {
  const canvas = makeCanvas(width * 2 * resolution, height * resolution);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(texture.source.resource as CanvasImageSource, 0, 0, canvas.width / 2, canvas.height);
  mirrorRightHalf(ctx);
  return { canvas, height, resolution };
}

function makeRoadTile(texture: Texture): Tile {
  const resolution = SURFACE_RESOLUTION;
  const width = ROAD_TILE_WIDTH * resolution;
  const height = SURFACE_HEIGHT * resolution;
  const source = makeCanvas(width, height);
  const sourceCtx = source.getContext('2d')!;
  sourceCtx.imageSmoothingQuality = 'high';
  sourceCtx.drawImage(texture.source.resource as CanvasImageSource, 0, 0, width, height);
  const canvas = makeCanvas(width * 2, height);
  const ctx = canvas.getContext('2d')!;

  const farRim = 2 * resolution;
  const laneStart = (ROAD_FAR_EDGE - 13) * resolution;
  const laneEnd = (ROAD_FAR_EDGE + 11) * resolution;
  const nearRim = (ROAD_FAR_EDGE + 18) * resolution;
  ctx.drawImage(source, 0, laneStart, width, laneEnd - laneStart, 0, laneStart, width, laneEnd - laneStart);

  // Remap only the painted shoulders. Their silhouettes vary even where the
  // physical track has a single long flat segment.
  for (let column = 0; column < width; column++) {
    const x = (column + 0.5) / resolution;
    const farTop = Math.round((ROAD_FAR_EDGE + farShoulderOffset(x)) * resolution);
    const nearLift = 19 + 2.9 * Math.sin(x / 22 + 0.7) + 1.2 * Math.sin(x / 7 + 1.3);
    const nearTop = Math.round((ROAD_FAR_EDGE + nearLift) * resolution);
    ctx.drawImage(source, column, farRim, 1, laneStart - farRim, column, farTop, 1, laneStart - farTop);
    ctx.drawImage(source, column, laneEnd, 1, nearRim - laneEnd, column, laneEnd, 1, nearTop - laneEnd);
    ctx.drawImage(source, column, nearRim, 1, height - nearRim, column, nearTop, 1, height - nearTop);
  }
  mirrorRightHalf(ctx);

  const fadeStart = height - 8 * resolution;
  const blend = ctx.createLinearGradient(0, fadeStart, 0, height);
  blend.addColorStop(0, 'transparent');
  blend.addColorStop(1, 'black');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = blend;
  ctx.fillRect(0, fadeStart, canvas.width, height - fadeStart);
  return { canvas, height: SURFACE_HEIGHT, resolution };
}

function makeCobbleLane(texture: Texture): Tile {
  const resolution = SURFACE_RESOLUTION;
  const width = ROAD_TILE_WIDTH * resolution;
  const canvas = makeCanvas(2 * width, SURFACE_HEIGHT * resolution);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(texture.source.resource as CanvasImageSource, 0, 0, width, canvas.height);
  const mask = makeCanvas(width, canvas.height);
  const maskCtx = mask.getContext('2d')!;
  for (let i = 0; i < width; i++) {
    const x = i / resolution;
    const back = (ROAD_FAR_EDGE + farShoulderOffset(x) + 3 + 1.5 * Math.sin(x / 5.9)) * resolution;
    const front = (ROAD_FAR_EDGE + 18 + 2 * Math.sin(x / 11) + 1.3 * Math.sin(x / 4.3)) * resolution;
    const fade = maskCtx.createLinearGradient(0, back, 0, front);
    fade.addColorStop(0, 'transparent');
    fade.addColorStop(.18, 'black');
    fade.addColorStop(.82, 'black');
    fade.addColorStop(1, 'transparent');
    maskCtx.fillStyle = fade;
    maskCtx.fillRect(i, back, 1, front - back);
  }
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(mask, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  mirrorRightHalf(ctx);
  return { canvas, height: SURFACE_HEIGHT, resolution };
}

function tintRoad(road: Tile, color: string, loose: boolean): Tile {
  const canvas = makeCanvas(road.canvas.width, road.canvas.height);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(road.canvas, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (loose) {
    for (let i = 0; i < 198; i++) {
      const x = (i * 137 + 43) % canvas.width;
      const y = (ROAD_FAR_EDGE - 14 + (i * 17 % 36)) * road.resolution;
      ctx.fillStyle = i % 4 ? 'rgba(255,224,155,.45)' : 'rgba(132,83,40,.25)';
      ctx.fillRect(x, y, 2 + i % 6, 1 + i % 2);
    }
  }
  return { ...road, canvas };
}

function paintBand(
  ctx: CanvasRenderingContext2D,
  path: Point[],
  tile: Tile,
  offset: number,
  start = -Infinity,
  end = Infinity,
) {
  const pattern = ctx.createPattern(tile.canvas, 'repeat-x')!;
  pattern.setTransform(new DOMMatrix([1 / tile.resolution, 0, 0, 1 / tile.resolution, 0, 0]));
  ctx.fillStyle = pattern;
  // Each segment is an affine shear sharing its boundaries with its neighbors.
  // Pattern coordinates remain in world X, so texture phase stays continuous.
  for (let index = 1; index < path.length; index++) {
    const from = path[index - 1];
    const to = path[index];
    const left = Math.max(from.x - 0.45, start);
    const right = Math.min(to.x + 0.45, end);
    if (left >= right) continue;
    const slope = (to.y - from.y) / (to.x - from.x);
    ctx.save();
    ctx.transform(1, slope, 0, 1, 0, from.y + offset - from.x * slope);
    ctx.fillRect(left, 0, right - left, tile.height);
    ctx.restore();
  }
}

function makeBandSprite(canvas: HTMLCanvasElement, left: number, top: number, resolution: number, label: string) {
  const source = new CanvasSource({ resource: canvas, resolution, transparent: true });
  // Keep one world pixel of gutter on each side for sampling chunk joins.
  const frame = new Rectangle(1, 0, source.width - 2, source.height);
  const sprite = new Sprite({ label, texture: new Texture({ source, frame }) });
  sprite.position.set(left, top);
  return sprite;
}

/** Project the light onto the same continuous path used by the tires. Paint
 * once per chunk, including the gutter, instead of stamping sprites per frame. */
function paintRoadLight(ctx: CanvasRenderingContext2D, path: Point[], left: number, right: number,
  track: TrackDefinition, heightAt: (x: number) => number) {
  const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.lineJoin = 'round';
  paintSurfaceDetails(ctx, left, right, track, heightAt);
  for (const [offset, width, color] of [
    [27.5, 3.4, '#64293672'], [25.8, 1.55, '#ffdc95cf'], [-13.3, 1.65, '#ffe3a7b5'],
  ] as const) {
    ctx.beginPath();
    for (const point of path) ctx.lineTo(point.x, point.y + offset);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  const shadow = (x: number, width: number) => {
    const post = x * ppm;
    if (post < left - 10 || post > right + 48) return;
    const start = farShoulderOffset(post) + 2;
    ctx.beginPath();
    for (let i = 0; i <= 8; i++) {
      const px = post - 4.5 * i;
      ctx.lineTo(px, heightAt(px) + start + (22 - start) * i / 8);
    }
    ctx.lineWidth = width * 1.8;
    ctx.strokeStyle = '#59314c13';
    ctx.stroke();
    ctx.lineWidth = width;
    ctx.strokeStyle = '#4f243e39';
    ctx.stroke();
  };
  for (const x of track.checkpointPoleXs ?? []) shadow(x, 6);
  if (track.bypass) shadow(track.bypass.gateX, 8);
  for (const f of track.roadFeatures ?? []) if (f.kind === 'sign') shadow(f.startX, 4);
  for (const zone of track.jumpZones ?? []) {
    const [near, far] = landingFlags(zone);
    shadow(zone.takeoffX - 1.25, 4);
    shadow(near, 4);
    shadow(far, 4);
    if (near * ppm > right + 3 || far * ppm < left - 3) continue;
    // Offset the three chevrons toward the near shoulder, below the tire line.
    for (let i = 0; i < 3; i++) {
      const x = (near + .38) * ppm + 27 * i;
      ctx.beginPath();
      for (const [dx, dy] of [[-5, -6], [3, -6], [10, 0], [3, 6], [-5, 6], [2, 0]]) {
        ctx.lineTo(x + dx, heightAt(x + dx) + 10 + dy);
      }
      ctx.closePath();
      ctx.strokeStyle = '#fff0be';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.fillStyle = '#19796b';
      ctx.fill();
    }
  }
  ctx.restore();
}

function paintFinishMark(ctx: CanvasRenderingContext2D, finishX: number, heightAt: (x: number) => number) {
  const rows = 7;
  const point = (row: number, column: number): Point => {
    const t = row / rows;
    const halfWidth = 3.4 + t * 2;
    const x = finishX + (column - 1) * halfWidth + 8 - t * 15;
    const far = farShoulderOffset(x) + 2.5;
    // Stop inside the painted shoulder, before the red soil and cutaway.
    return { x, y: heightAt(x) + far + t * (16 - far) };
  };
  ctx.save();
  // Keep the sand grain under the paint, and clip to the alpha of the baked road.
  ctx.globalCompositeOperation = 'source-atop';
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < 2; col++) {
      const corners = [point(row, col), point(row, col + 1), point(row + 1, col + 1), point(row + 1, col)];
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (const { x, y } of corners.slice(1)) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = (row + col) % 2 === 0 ? 'rgba(255,234,192,.78)' : 'rgba(62,40,27,.74)';
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Bake a curved road and its cutaway only near the camera. The shared track
 * profile runs through the middle of the road, aligned with the contacts. */
export function createPaintedTerrain(track: TrackDefinition, art: GameArtwork) {
  const root = new Container({ label: 'terrain:chunks' });
  const ppm = PHYSICS_CONFIG.world.pixelsPerMeter;
  const profile = terrainProfile(track);
  const villageRoad = Boolean(track.cobbleRanges?.length);
  const groundColor = villageRoad ? '#765039' : SOIL_BASE;
  const paintedRoad = makeRoadTile(villageRoad ? art.windcatcherDirt : art.roadDepth);
  const sand = track.softSandRanges?.length
    ? tintRoad(paintedRoad, villageRoad ? 'rgba(251,217,157,.25)' : 'rgba(255,217,142,.40)', true) : null;
  const road = sand ? tintRoad(paintedRoad, 'rgba(109,69,38,.13)', false) : paintedRoad;
  const cobble = villageRoad ? makeCobbleLane(art.windcatcherCobbles) : null;
  const deck = mirroredStrip(art.woodenDeck, 392, SURFACE_HEIGHT, SURFACE_RESOLUTION);
  const earth = mirroredStrip(villageRoad ? art.windcatcherEarth : art.earthStrata, 610, DETAIL_DEPTH, 1);
  const earthCtx = earth.canvas.getContext('2d')!;
  const shade = earthCtx.createLinearGradient(0, 0, 0, earth.height);
  shade.addColorStop(0, 'rgba(61, 21, 8, 0.30)');
  shade.addColorStop(0.15, 'rgba(61, 21, 8, 0)');
  shade.addColorStop(0.75, 'rgba(105, 51, 31, 0)');
  shade.addColorStop(1, groundColor);
  earthCtx.fillStyle = shade;
  earthCtx.fillRect(0, 0, earth.canvas.width, earth.height);

  const openSpan = track.bridgeRavine && {
    left: track.bridgeRavine.startX * ppm, right: track.bridgeRavine.endX * ppm,
  };
  const bridges = (track.roadFeatures ?? [])
    .filter(feature => feature.kind === 'bridge' && feature.startX !== track.bridgeRavine?.startX)
    .map(feature => ({ left: feature.startX * ppm, right: feature.endX * ppm }));
  const chunks: Chunk[] = [];
  const min = Math.floor(profile[0].x * ppm);
  const max = Math.ceil(profile.at(-1)!.x * ppm);

  for (let x = min; x < max; x += CHUNK_WIDTH) {
    chunks.push({ left: x, right: Math.min(x + CHUNK_WIDTH, max) });
  }

  function bake({ left, right }: Chunk, course = track): Container {
    const profile = terrainProfile(course);
    const heightAt = (x: number) => -sampleTrackHeight(course, x / ppm) * ppm;
    const lower = course !== track;
    const path = [{ x: left - 2, y: heightAt(left - 2) }];
    for (let i = lowerBoundX(profile, (left - 2) / ppm); i < profile.length; i++) {
      const x = profile[i].x * ppm;
      if (x >= right + 2) break;
      if (x > left - 2) path.push({ x, y: -profile[i].y * ppm });
    }
    path.push({ x: right + 2, y: heightAt(right + 2) });

    const minY = Math.min(...path.map(point => point.y));
    const maxY = Math.max(...path.map(point => point.y));
    const width = right - left + 2;
    const soilTop = Math.floor(minY + SOIL_TOP - 2);
    const bottom = Math.ceil(maxY + SOIL_DEPTH);
    const soilCanvas = makeCanvas(width, bottom - soilTop);
    const soilCtx = soilCanvas.getContext('2d')!;
    soilCtx.translate(1 - left, -soilTop);

    soilCtx.beginPath();
    soilCtx.moveTo(path[0].x, bottom);
    for (const point of path) soilCtx.lineTo(point.x, point.y + SOIL_TOP);
    soilCtx.lineTo(path.at(-1)!.x, bottom);
    soilCtx.closePath();
    soilCtx.fillStyle = groundColor;
    soilCtx.fill();
    soilCtx.clip();
    paintBand(soilCtx, path, earth, SOIL_TOP);
    paintStrata(soilCtx, left, right, heightAt);
    if (!lower && openSpan && openSpan.left < right + 1 && openSpan.right > left - 1) {
      soilCtx.clearRect(openSpan.left, soilTop, openSpan.right - openSpan.left, bottom - soilTop);
    }

    if (course.bypass && !openSpan && course.jumpZones?.length) {
      const lip = course.jumpZones[0].takeoffX;
      paintArcade(soilCtx, (lip + 2) * ppm, -sampleTrackHeight(course.bypass.track, lip) * ppm);
    }
    const surfaceTop = Math.floor(minY - ROAD_FAR_EDGE - 2);
    const surfaceBottom = Math.ceil(maxY + ROAD_NEAR_EDGE + 2);
    const surfaceCanvas = makeCanvas(width * SURFACE_RESOLUTION, (surfaceBottom - surfaceTop) * SURFACE_RESOLUTION);
    const surfaceCtx = surfaceCanvas.getContext('2d')!;
    surfaceCtx.scale(SURFACE_RESOLUTION, SURFACE_RESOLUTION);
    surfaceCtx.translate(1 - left, -surfaceTop);
    paintBand(surfaceCtx, path, road, -ROAD_FAR_EDGE);
    let materialLayer: HTMLCanvasElement | undefined;
    const paintMaterial = (tile: Tile, ranges: NonNullable<TrackDefinition['softSandRanges']>, fadeMeters: number) => {
      for (const [start, end] of ranges) {
        const middleStart = start * ppm, middleEnd = end * ppm;
        const fade = Math.min(fadeMeters * ppm, (middleEnd - middleStart) * .42);
        const startX = middleStart - fade / 2, endX = middleEnd + fade / 2;
        if (startX >= right + 1 || endX <= left - 1) continue;
        materialLayer ??= makeCanvas(surfaceCanvas.width, surfaceCanvas.height);
        const ctx = materialLayer.getContext('2d')!;
        ctx.resetTransform();
        ctx.clearRect(0, 0, materialLayer.width, materialLayer.height);
        ctx.setTransform(surfaceCtx.getTransform());
        paintBand(ctx, path, tile, -ROAD_FAR_EDGE, startX, endX);
        const blend = ctx.createLinearGradient(startX, 0, endX, 0);
        const drop = fade / (endX - startX);
        const entersFromOutside = start <= track.minX;
        const exitsOutside = end >= track.maxX;
        for (const [position, alpha] of [[0, 0], [.22, .12], [.5, .5], [.78, .88], [1, 1]]) {
          blend.addColorStop(position * drop, `rgba(0,0,0,${entersFromOutside ? 1 : alpha})`);
        }
        for (const [position, alpha] of [[0, 1], [.22, .88], [.5, .5], [.78, .12], [1, 0]]) {
          blend.addColorStop(1 - drop + position * drop, `rgba(0,0,0,${exitsOutside ? 1 : alpha})`);
        }
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = blend;
        ctx.fillRect(left - 1, surfaceTop, width, surfaceBottom - surfaceTop);
        ctx.globalCompositeOperation = 'source-over';
        surfaceCtx.save();
        surfaceCtx.resetTransform();
        surfaceCtx.drawImage(materialLayer, 0, 0);
        surfaceCtx.restore();
      }
    };
    if (sand) paintMaterial(sand, course.softSandRanges ?? [], villageRoad ? 6 : 5);
    if (cobble) paintMaterial(cobble, track.cobbleRanges ?? [], 8);
    paintRoadLight(surfaceCtx, path, left, right, course, heightAt);
    if (lower) {
      const fork = track.bypass!;
      const start = fork.splitX * ppm, end = fork.joinX * ppm;
      const shade = surfaceCtx.createLinearGradient(start, 0, end, 0);
      shade.addColorStop(0, '#401a2900');
      shade.addColorStop(.32, '#401a293a');
      shade.addColorStop(.55, '#46253555');
      shade.addColorStop(.73, '#50203330');
      shade.addColorStop(1, '#401a2900');
      surfaceCtx.globalCompositeOperation = 'source-atop';
      surfaceCtx.fillStyle = shade;
      surfaceCtx.fillRect(left - 1, surfaceTop, width, surfaceBottom - surfaceTop);
    }
    if (!lower && openSpan && openSpan.left < right + 1 && openSpan.right > left - 1) {
      surfaceCtx.clearRect(openSpan.left, surfaceTop, openSpan.right - openSpan.left, surfaceBottom - surfaceTop);
    }

    for (const bridge of bridges) {
      if (bridge.left < right + 1 && bridge.right > left - 1) {
        paintBand(surfaceCtx, path, deck, -ROAD_FAR_EDGE, bridge.left, bridge.right);
      }
    }
    const finishX = track.finishX * ppm;
    if (track.paintedFinish && finishX + 16 >= left && finishX - 16 <= right) {
      paintFinishMark(surfaceCtx, finishX, heightAt);
    }

    const container = new Container({ label: 'terrain:chunk' });
    container.addChild(
      makeBandSprite(soilCanvas, left, soilTop, 1, 'terrain:earth'),
      makeBandSprite(surfaceCanvas, left, surfaceTop, SURFACE_RESOLUTION, 'terrain:surface'),
    );
    return container;
  }

  function release(chunk: Chunk) {
    chunk.container?.destroy({ children: true, texture: true, textureSource: true });
    chunk.lower = undefined;
    chunk.container = undefined;
  }

  return {
    root,
    updateView(left: number, right: number, onBypass = false) {
      for (const chunk of chunks) {
        const visible = chunk.right >= left && chunk.left <= right;
        const nearby = chunk.right >= left - PREFETCH_MARGIN && chunk.left <= right + PREFETCH_MARGIN;
        const cached = chunk.right >= left - KEEP_MARGIN && chunk.left <= right + KEEP_MARGIN;
        if (nearby && !chunk.container) {
          chunk.container = bake(chunk);
          root.addChild(chunk.container);
        }
        const fork = track.bypass;
        if (nearby && fork && chunk.container && chunk.right > fork.splitX * ppm && chunk.left < fork.joinX * ppm) {
          // On the high road the bottom lane tucks under its lip. Keep the
          // wash hidden until discovered. Reuse the normal terrain cache.
          if (!chunk.lower && (!openSpan || onBypass)) {
            chunk.lower = bake({
              left: Math.max(fork.splitX * ppm, chunk.left), right: Math.min(fork.joinX * ppm, chunk.right),
            }, fork.track);
            chunk.container.addChild(chunk.lower);
          }
          if (chunk.lower) {
            chunk.lower.visible = !openSpan || onBypass;
            const layer = onBypass ? 2 : 1;
            if (chunk.container.getChildIndex(chunk.lower) !== layer) chunk.container.setChildIndex(chunk.lower, layer);
          }
        }
        if (!cached && chunk.container) release(chunk);
        if (chunk.container) chunk.container.visible = visible;
      }
    },
    dispose() {
      chunks.forEach(release);
    },
  };
}
