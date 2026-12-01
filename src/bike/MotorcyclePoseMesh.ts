import { MeshPlane, type Texture } from 'pixi.js';
import { MOTO_POINTS as M, type RigPoint } from '../physics/motorcycleGeometry';
import { RIDER_SPRITE as R } from './riderSpriteGeometry';

type MovePoint = 'hip' | 'shoulder' | 'elbow' | 'knee' | 'neck' | 'rear';
type Displacements = Record<MovePoint, RigPoint>;
const pointKeys: readonly MovePoint[] = ['hip', 'shoulder', 'elbow', 'knee', 'neck', 'rear'];

function ramp(value: number, min: number, max: number): number {
  const x = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return x * x * (3 - 2 * x);
}

function projected(point: RigPoint, a: RigPoint, b: RigPoint): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  return Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy)));
}

/** Skin the existing painted rider onto IK landmarks. At rest the pixels line up
 * with the original sprites, and the handlebar and boot anchors never move. */
export class MotorcyclePoseMesh {
  readonly view: MeshPlane;
  private readonly rest: Float32Array;
  private readonly influences: Float32Array;

  constructor(texture: Texture) {
    this.view = new MeshPlane({ texture, verticesX: 53, verticesY: 41 });
    this.view.label = 'motorcycle:articulated-bike-and-rider';
    const positions = this.view.geometry.getBuffer('aPosition').data as Float32Array;
    this.rest = new Float32Array(positions);
    this.influences = new Float32Array(positions.length * pointKeys.length / 2);
    for (let i = 0; i < positions.length; i += 2) {
      const p = { x: positions[i], y: positions[i + 1] };
      this.influences.set(this.weightsAt(p), i * pointKeys.length / 2);
    }
  }

  private weightsAt(p: RigPoint) {
    const { x, y } = p;
    const trunk = ramp(x, 405, 508) * (1 - ramp(x, 722, 825)) * (1 - ramp(y, 490, 570));
    const arm = ramp(x, 655, 791) * (1 - ramp(x, 884, M.grip.x - 12)) *
      ramp(y, 302, 345) * (1 - ramp(y, 438, 490));
    const leg = ramp(x, 500, 582) * (1 - ramp(x, 775, 838)) *
      ramp(y, 488, 543) * (1 - ramp(y, 720, M.peg.y - 14));
    const neck = ramp(x, 560, 663) * (1 - ramp(x, 735, 815)) * (1 - ramp(y, 288, 391));
    const shoulders = ramp(y, 274, 385) * (1 - ramp(y, 422, 522));
    const armFalloff = x <= M.elbow.x ? projected(p, M.shoulder, M.elbow) :
      1 - projected(p, M.elbow, M.grip) * .55;
    const knee = y < M.knee.y ? projected(p, M.hip, M.knee) : 1 - projected(p, M.knee, M.peg);
    const rear = Math.max(
      (1 - ramp(x, R.rearAxle.x + 5, 419)) * ramp(y, 777, 831),
      (1 - ramp(x, 417, 501)) * ramp(y, 724, 834) * (1 - ramp(y, 832, 851)),
    );
    return [
      trunk * (1 - shoulders) * (1 - neck) + leg * (1 - knee) * .72,
      trunk * shoulders * (1 - neck) + arm * (1 - armFalloff),
      arm * armFalloff,
      leg * knee,
      neck,
      rear,
    ];
  }

  sync(movement: Displacements): void {
    const buffer = this.view.geometry.getBuffer('aPosition');
    const points = buffer.data as Float32Array;
    for (let i = 0, index = 0; i < points.length; i += 2) {
      let x = this.rest[i], y = this.rest[i + 1];
      for (const key of pointKeys) {
        const influence = this.influences[index++];
        x += movement[key].x * influence;
        y += movement[key].y * influence;
      }
      points[i] = x;
      points[i + 1] = y;
    }
    buffer.update();
  }
}
