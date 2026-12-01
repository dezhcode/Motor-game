import { MeshPlane, type Texture } from 'pixi.js';
import { RIDER_SPRITE } from './riderSpriteGeometry';

const COLUMNS = 13;
const LENGTH = 350;

/** The mesh's right edge stays at the knot as the loose end waves and sags. */
export class ScarfRig {
  readonly view: MeshPlane;
  private wind = 0;
  private phase = 0;

  constructor(texture: Texture) {
    this.view = new MeshPlane({ texture, verticesX: COLUMNS, verticesY: 2 });
    this.view.label = 'raha:scarf';
    this.reset();
  }

  reset(): void {
    this.wind = 0;
    this.phase = 0;
    this.view.position.set(686, 303);
    this.draw();
  }

  update(speed: number, dt: number, neck?: { x: number; y: number }): void {
    if (neck) {
      this.view.position.set(686 + neck.x - RIDER_SPRITE.neckPivot.x, 303 + neck.y - RIDER_SPRITE.neckPivot.y);
    }
    if (dt <= 0) return;
    const target = Math.min(Math.abs(speed) / 12, 1);
    this.wind += (target - this.wind) * (1 - Math.exp(-7 * dt));
    this.phase = (this.phase + dt * (3 + this.wind * 12)) % (2 * Math.PI);
    this.draw();
  }

  private draw(): void {
    const buffer = this.view.geometry.getAttribute('aPosition').buffer;
    const positions = buffer.data as Float32Array;
    const height = LENGTH * this.view.texture.height / this.view.texture.width;
    for (let column = 0; column < COLUMNS; column++) {
      const t = 1 - column / (COLUMNS - 1);
      const x = -LENGTH * t * (.57 + .43 * this.wind);
      const droop = 100 * (1 - this.wind) * t ** 1.6;
      const flutter = t ** 1.25 * (5 + 23 * this.wind) * Math.sin(this.phase - 8 * t);
      const y = droop + flutter - this.wind * 24 * t;
      const top = column * 2;
      const bottom = (column + COLUMNS) * 2;
      positions[top] = positions[bottom] = x;
      positions[top + 1] = y - height * .5;
      positions[bottom + 1] = y + height * .5;
    }
    buffer.update();
  }
}
