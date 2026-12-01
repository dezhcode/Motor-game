import { MeshPlane, type Texture } from 'pixi.js';
import { RIDER_SPRITE } from './riderSpriteGeometry';

const COLUMNS = 13;
const LENGTH = 350;

/** The mesh's right edge stays at the knot as the loose end waves and sags. */
export class ScarfRig {
  readonly view: MeshPlane;
  private flow = 0;
  private gust = 0;
  private phase = 0;

  constructor(texture: Texture) {
    this.view = new MeshPlane({ texture, verticesX: COLUMNS, verticesY: 2 });
    this.view.label = 'raha:scarf';
    this.reset();
  }

  reset(): void {
    this.flow = this.gust = 0;
    this.phase = 0;
    this.view.position.set(686, 303);
    this.draw();
  }

  update(speed: number, dt: number, neck?: { x: number; y: number }, windX = 0, gust = 0): void {
    if (neck) {
      this.view.position.set(686 + neck.x - RIDER_SPRITE.neckPivot.x, 303 + neck.y - RIDER_SPRITE.neckPivot.y);
    }
    if (dt <= 0) return;
    const target = Math.min(1, Math.max(-1, (speed - windX) / 12));
    const smoothing = 1 - Math.exp(-7 * dt);
    this.flow += (target - this.flow) * smoothing;
    this.gust += (gust - this.gust) * smoothing;
    this.phase = (this.phase + dt * (3 + Math.abs(this.flow) * 12 + this.gust * 4)) % (2 * Math.PI);
    this.draw();
  }

  private draw(): void {
    const buffer = this.view.geometry.getAttribute('aPosition').buffer;
    const positions = buffer.data as Float32Array;
    const height = LENGTH * this.view.texture.height / this.view.texture.width;
    const lift = Math.abs(this.flow);
    for (let column = 0; column < COLUMNS; column++) {
      const t = 1 - column / (COLUMNS - 1);
      const x = -LENGTH * t * (.57 + .43 * this.flow);
      const droop = 100 * (1 - lift) * t ** 1.6;
      const flutter = t ** 1.25 * (5 + 21 * lift + 16 * this.gust) * Math.sin(this.phase - 8 * t);
      const y = droop + flutter - (lift * 24 + this.gust * 14) * t;
      const top = column * 2;
      const bottom = (column + COLUMNS) * 2;
      positions[top] = positions[bottom] = x;
      positions[top + 1] = y - height * .5;
      positions[bottom + 1] = y + height * .5;
    }
    buffer.update();
  }
}
