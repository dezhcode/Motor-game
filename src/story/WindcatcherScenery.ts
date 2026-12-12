import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import type { CameraTransform } from '../camera/FollowCamera';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { sampleTrackHeight } from '../track/desertTrackData';
import type { VillageLayout } from './FridayVillage';
import { QANAT, WINDCATCHER_TRACK } from './windcatcherTrack';

const PPM = PHYSICS_CONFIG.world.pixelsPerMeter;
const FINISH = WINDCATCHER_TRACK.finishX;
const VILLAGES = [[-18, 69], [422, 490], [831, 945]] as const;

export const WINDCATCHER_VILLAGES: VillageLayout = {
  buildings: [
    ['villageOasis', -3, 396], ['villageWindcatchers', 9, 488], ['villageCaravanserai', 22, 540],
    ['villageOasis', 36, 401], ['villageWindcatchers', 48, 383], ['villageOasis', 61, 400],
    ['villageOasis', 427, 433], ['villageCaravanserai', 439, 459], ['villageWindcatchers', 449, 273],
    ['villageWindcatchers', 477, 367], ['villageOasis', 487, 404],
    ['villageOasis', 839, 376], ['villageWindcatchers', 852, 475], ['villageCaravanserai', 866, 483],
    ['villageOasis', 880, 392], ['villageWindcatchers', 893, 455], ['villageCaravanserai', 912, 465],
  ],
  pennants: [[11, 249, 1], [25, 255, 2], [56, 205, 0], [439, 222, 2], [481, 248, 3],
    [853, 249, 1], [879, 252, 2], [898, 249, 3], [911, 220, 0]],
  roadsideProps: [
    ['kilim-rack', 2, 108], ['date-cart', 17, 110], ['water-jars', 26, 84],
    ['tea-stand', 43, 113], ['date-palms', 62, 140],
    ['water-jars', 431, 81], ['date-palms', 441, 136], ['water-jars', 486, 68],
    ['date-palms', 840, 152], ['kilim-rack', 851, 100], ['water-jars', 869, 76],
    ['tea-stand', 889, 106], ['prize-podium', 914, 113],
  ],
  crowds: [[7, 69, 2], [17, 65, 1], [25.5, 67, 3], [38, 61, 0],
    [874, 66, 1], [884, 62, 4], [893, 73, 2], [900, 70, 5]],
  nearFences: [[7, 160], [18, 146], [26, 153], [876, 151], [885, 140], [895, 159], [909, 157]],
  openRoad: [VILLAGES[0][1], VILLAGES[2][0]],
};

const middleDistance = [
  { key: 'windcatcherTown', x: 32, depth: .23, width: 1040, elevation: .84, mirror: false },
  { key: 'windcatcherRocks', x: 192, depth: .43, width: 810, elevation: .83, mirror: true },
  { key: 'windcatcherRocks', x: 262, depth: .44, width: 1140, elevation: .83, mirror: false },
  { key: 'windcatcherTown', x: 447, depth: .26, width: 1120, elevation: .86, mirror: true },
  { key: 'windcatcherRocks', x: 560, depth: .43, width: 1010, elevation: .84, mirror: true },
  { key: 'windcatcherRocks', x: 718, depth: .42, width: 940, elevation: .83, mirror: false },
  { key: 'windcatcherTown', x: 867, depth: .25, width: 1130, elevation: .83, mirror: false },
] as const;

export class WindcatcherScenery {
  readonly background = new Container({ label: 'windcatcher:middle-distance' });
  readonly foreground = new Container({ label: 'windcatcher:roadside' });
  private readonly landmarks: Array<(typeof middleDistance)[number] & { sprite: Sprite }>;
  private readonly portal: Sprite;
  private readonly finish: Container;

  constructor(art: GameArtwork) {
    this.landmarks = middleDistance.map(landmark => {
      const sprite = new Sprite({ texture: art[landmark.key], label: landmark.key });
      sprite.anchor.set(.5, 1);
      sprite.alpha = landmark.key === 'windcatcherTown' ? .87 : .97;
      this.background.addChild(sprite);
      return { ...landmark, sprite };
    });

    this.portal = this.place(art.windcatcherPortal, (QANAT.landingStartX + QANAT.landingEndX) / 2 + .8, 190, 109, 'windcatcher:qanat');
    this.portal.tint = 0xfbc7a7;
    const gate = this.place(art.windcatcherGate, FINISH, 241, 16, 'windcatcher:gate');
    const flag = new Graphics({ label: 'windcatcher:finish-flag' });
    const flagX = FINISH * PPM - 110;
    const flagY = -sampleTrackHeight(WINDCATCHER_TRACK, FINISH) * PPM;
    flag.rect(flagX - 2, flagY - 149, 4, 149).fill(0x68452b);
    for (let row = 0; row < 4; row++) {
      for (let column = 0; column < 5; column++) {
        flag.rect(flagX + column * 7, flagY - 143 + row * 7, 7, 7)
          .fill((row + column) % 2 ? 0x2a251e : 0xf8e8c0);
      }
    }
    this.finish = new Container({ label: 'windcatcher:finish' });
    this.finish.addChild(gate, flag);
    this.foreground.addChild(this.portal, this.finish);
  }

  private place(texture: Texture, x: number, width: number, relativeY: number, label: string): Sprite {
    const sprite = new Sprite({ texture, label });
    sprite.anchor.set(.5, 1);
    sprite.width = width;
    sprite.height = width * texture.height / texture.width;
    sprite.position.set(x * PPM, -sampleTrackHeight(WINDCATCHER_TRACK, x) * PPM + relativeY);
    return sprite;
  }

  windExposureAt(x: number): number {
    const distance = Math.min(...VILLAGES.map(([start, end]) => Math.max(start - x, x - end, 0)));
    const fraction = Math.min(1, distance / 28);
    return fraction * fraction * (3 - 2 * fraction);
  }

  update(cam: CameraTransform, visibleLeft: number, visibleRight: number, baseline: number): void {
    const { worldX, worldY, scale, viewportWidth, viewportHeight } = cam;
    for (const { sprite, x, depth, width, elevation, mirror } of this.landmarks) {
      const center = viewportWidth / 2 + (x - worldX) * PPM * (viewportHeight / 390) * depth;
      // Anchor the middle distance to the horizon so opening the jump view
      // does not pull the skyline in and out with the bike.
      const displayedWidth = width * (.74 * viewportHeight / 390 + .12 * scale);
      sprite.visible = center + displayedWidth / 2 >= 0 && center - displayedWidth / 2 <= viewportWidth;
      if (!sprite.visible) continue;
      const ownHeight = sampleTrackHeight(WINDCATCHER_TRACK, x);
      const y = viewportHeight * elevation + (worldY - ownHeight) * PPM * scale * depth * .35;
      sprite.width = displayedWidth;
      sprite.height = displayedWidth * sprite.texture.height / sprite.texture.width;
      sprite.scale.x = (mirror ? -1 : 1) * Math.abs(sprite.scale.x);
      sprite.position.set(center, Math.max(y, baseline));
    }
    this.portal.visible = this.portal.x + 110 >= visibleLeft && this.portal.x - 110 <= visibleRight;
    this.finish.visible = FINISH * PPM + 140 >= visibleLeft && FINISH * PPM - 140 <= visibleRight;
  }
}
