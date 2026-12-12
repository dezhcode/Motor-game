import { CanvasSource, Container, Sprite, Texture } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import type { CameraTransform } from '../camera/FollowCamera';
import type { GraphicsQuality } from '../config/renderBudget';
import type { TrackDefinition } from './desertTrackData';

const palettes = {
  dawn: {
    sky: ['#497faa', '#94c4d2', '#ffd9b0', '#ffcf89', '#efac75'], sunY: .327,
    cloud: '#fff2cf', mesa: 0xe3c8e7, village: 0xffdfc9, ground: 0xffefd8, shade: '#402945',
  },
  canyon: {
    sky: ['#235e92', '#5aa8cc', '#a9dfe1', '#ffe1a6', '#f4ad67'], sunY: .248,
    cloud: '#fffbdf', mesa: 0xeec3b0, village: 0xffe7cf, ground: 0xffefda, shade: '#492534',
  },
  sunset: {
    sky: ['#405684', '#ad7c94', '#f29475', '#ffc374', '#ffd98c'], sunY: .342,
    cloud: '#ffcb9b', mesa: 0xdabaf0, village: 0xe9afb2, ground: 0xffd0ae, shade: '#301a43',
  },
  desert: {
    sky: ['#257fba', '#48bfd5', '#a4e5dc', '#ffe5b2', '#edbe84'], sunY: .266,
    cloud: '#fff6da', mesa: 0xfff1f1, village: 0xffeacf, ground: 0xfff9e8, shade: '#422544',
  },
  trial: {
    sky: ['#385581', '#768cae', '#f7ae89', '#ffd481', '#f9b669'], sunY: .31,
    cloud: '#fff2c7', mesa: 0xe6c4d5, village: 0xf7c8bb, ground: 0xffe1be, shade: '#332440',
  },
} as const;

export type Daylight = keyof typeof palettes;
type Stops = ReadonlyArray<readonly [number, string]>;
type Brush = CanvasRenderingContext2D;

function paint(width: number, height: number, draw: (ctx: Brush) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  return new Texture({ source: new CanvasSource({ resource: canvas, transparent: true }) });
}

function fill(ctx: Brush, gradient: CanvasGradient, stops: Stops) {
  for (const [x, color] of stops) gradient.addColorStop(x, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

function strip(stops: Stops) {
  return paint(2, 256, ctx => fill(ctx, ctx.createLinearGradient(0, 0, 0, 256), stops));
}

// Build the halo once. The disk is a separate layer behind the skyline so that
// distant ridges and roofs naturally eclipse the sun as the view travels.
function solarDisk() {
  return paint(512, 512, ctx => {
    fill(ctx, ctx.createRadialGradient(256, 256, 0, 256, 256, 256), [
      [0, '#ffffda'], [.18, '#fff4acda'], [.37, '#ffe88c98'], [.69, '#ffbf684d'], [1, '#ffbd6700'],
    ]);
    ctx.beginPath();
    ctx.arc(256, 256, 42, 0, Math.PI * 2);
    ctx.fillStyle = '#fffcdf';
    ctx.fill();
    for (let i = 0; i < 3; i++) {
      const y = 258 + 9 * i;
      ctx.beginPath();
      ctx.moveTo(135, y + 1);
      ctx.lineTo(232, y - 3);
      ctx.lineTo(362, y + i);
      ctx.lineTo(283, y + 3);
      ctx.fillStyle = '#ffdb8780';
      ctx.fill();
    }
  });
}

function cirrus(color: string) {
  return paint(1536, 224, ctx => {
    for (let i = 0; i < 22; i++) {
      ctx.save();
      ctx.translate(115 + i * 461 % 1304, 16 + i * 73 % 191);
      ctx.scale(.48 + (i * 37 % 78) / 100, .62 + (i * 53 % 70) / 100);
      ctx.globalAlpha = .23 + (i * 13 % 41) / 100;
      ctx.beginPath();
      ctx.moveTo(-115, 0);
      ctx.bezierCurveTo(-31, -2, -25, -6, -10, -10);
      ctx.bezierCurveTo(14, -16, 16, -2, 46, -6);
      ctx.lineTo(118, 0);
      ctx.lineTo(49, 1);
      ctx.lineTo(64, 3);
      ctx.lineTo(-18, 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.fillStyle = '#fff6ca';
      ctx.fillRect(-82, 0, 176, 1.6);
      ctx.fillRect(-28, 6, 72, 1);
      ctx.restore();
    }
  });
}

const fit = (s: Sprite, x: number, y: number, width: number, height: number) => {
  s.position.set(x, y);
  s.width = width;
  s.height = height;
};

/** All generated gradients live for one track. No framebuffer, postprocess
 * filters, canvas painting or texture uploads are needed per animation frame. */
export class DesertLight {
  readonly sky = new Container({ label: 'sky:daylight' });
  readonly veil = new Container({ label: 'sky:atmosphere' });
  readonly grade = new Container({ label: 'road:light' });
  readonly foreground = new Container({ label: 'road:near' });
  readonly palette;
  private readonly textures: Texture[] = [];
  private readonly skyColor: Sprite;
  private readonly sun: Sprite;
  private readonly clouds: Sprite;
  private readonly mesas: Sprite;
  private readonly sandstone: Sprite;
  private readonly distantDust: Sprite;
  private readonly horizon: Sprite;
  private readonly warmLight: Sprite;
  private readonly soil: Sprite;
  private readonly cloudShade: Sprite;

  private make(texture: Texture, label: string) {
    this.textures.push(texture);
    return new Sprite({ texture, label });
  }

  constructor(private readonly track: TrackDefinition, art: GameArtwork, daylight: Daylight) {
    const p = this.palette = palettes[daylight];
    const evening = daylight === 'sunset' || daylight === 'trial';
    this.skyColor = this.make(strip([
      [0, p.sky[0]], [.14, p.sky[1]], [.27, p.sky[2]], [.397, p.sky[3]], [.54, p.sky[4]], [1, p.sky[4]],
    ]), 'sky:gradient');
    this.sun = this.make(solarDisk(), 'sky:sun');
    this.sun.anchor.set(.5);
    this.clouds = this.make(cirrus(p.cloud), 'sky:cirrus');
    this.mesas = new Sprite({ texture: art.mesas, label: 'sky:far-mesas', tint: p.mesa });
    this.mesas.alpha = evening ? .78 : .91;
    this.sandstone = new Sprite({ texture: art.windcatcherRocks, label: 'sky:sandstone',
      tint: evening ? 0xb683ad : 0xbd9394 });
    this.sandstone.anchor.set(.5, 1);
    this.sandstone.alpha = evening ? .46 : .37;
    this.distantDust = this.make(strip([
      [0, '#ffcf8600'], [.36, '#ffc87920'], [.65, evening ? '#ffce8f84' : '#ffdc9952'], [1, '#f3b589'],
    ]), 'sky:distance');
    this.sky.addChild(this.skyColor, this.sun, this.clouds, this.mesas, this.sandstone, this.distantDust);
    this.horizon = this.make(strip([
      [0, '#ffc99200'], [.5, evening ? '#ffc57e28' : '#ffe2ad1c'],
      [.74, evening ? '#ffc17f62' : '#ffdf9950'], [.90, '#ffd89f32'], [1, '#ffd89f00'],
    ]), 'sky:valley-haze');
    this.warmLight = this.make(paint(128, 128, ctx => {
      fill(ctx, ctx.createRadialGradient(64, 64, 0, 64, 64, 64),
        [[0, '#ffe28f9c'], [.36, '#ffd78954'], [1, '#ffbc6200']]);
    }), 'sky:glare');
    this.warmLight.anchor.set(.5);
    this.warmLight.alpha = evening ? .84 : .43;
    this.veil.addChild(this.horizon, this.warmLight);
    this.soil = this.make(strip([
      [0, '#66234100'], [.36, '#8a333711'], [.60, p.shade + '24'], [1, p.shade + (evening ? '99' : '74')],
    ]), 'road:cutaway-shade');
    this.grade.addChild(this.soil);
    this.cloudShade = this.make(paint(256, 64, ctx => {
      fill(ctx, ctx.createLinearGradient(0, 0, 244, 42), [
        [0, '#37284900'], [.22, '#3728490a'], [.43, '#37284930'], [.66, '#3728491a'], [.92, '#37284900'],
      ]);
      ctx.globalCompositeOperation = 'destination-in';
      fill(ctx, ctx.createLinearGradient(0, 0, 0, 64), [[0, '#0000'], [.5, '#000'], [1, '#000']]);
    }), 'road:passing-shadow');
    this.foreground.addChild(this.cloudShade);
  }

  update(cam: CameraTransform, time: number, quality: GraphicsQuality, reduced: boolean, baseline: number) {
    const { viewportWidth: w, viewportHeight: h, worldX, worldY } = cam;
    const travel = Math.max(0, Math.min(1, (worldX - this.track.startX) / (this.track.finishX - this.track.startX)));
    const altitude = Math.max(-.035, Math.min(.08, (worldY - 6) * .006));
    const sunX = w * (.755 - travel * .111);
    const sunY = h * (this.palette.sunY + altitude * .35);
    fit(this.skyColor, 0, 0, w, h);
    fit(this.sun, sunX, sunY, h * .81, h * .81);
    const drift = reduced ? 0 : .036 * Math.sin(time * .128);
    fit(this.clouds, w * (-.12 - .28 * travel + drift), h * .052, w * 1.54, h * .307);
    const range = Math.max(3.72 * h, 1.58 * w);
    fit(this.mesas, -(range - w) * travel, h * (-.015 + altitude), range, h * 1.07);
    const rockX = w * (.39 + (.5 - travel) * 3.1);
    const rockWidth = Math.max(2.84 * h, w * 1.16);
    this.sandstone.visible = quality !== 'low' && rockX + rockWidth / 2 > 0 && rockX - rockWidth / 2 < w;
    if (this.sandstone.visible) {
      fit(this.sandstone, rockX, Math.max(baseline, h * (.855 + altitude)), rockWidth, h * .47);
    }
    fit(this.distantDust, 0, h * .31, w, h * .69);
    fit(this.horizon, 0, h * .185, w, h * .61);
    fit(this.warmLight, sunX, sunY, h * .9, h * .9);
    fit(this.soil, 0, h * .36, w, h * .64);
    this.warmLight.visible = this.cloudShade.visible = quality !== 'low';
    if (this.cloudShade.visible) {
      const sweep = worldX / 57 + (reduced ? 0 : time / 38);
      fit(this.cloudShade, ((1 - (sweep - Math.floor(sweep))) * 2 - 1) * w, h * .22, w, h * .78);
    }
  }

  dispose() {
    for (const texture of this.textures) texture.destroy(true);
  }
}
