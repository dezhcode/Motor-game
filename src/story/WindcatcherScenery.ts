import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import type { GameArtwork } from '../artwork/GameArtwork';
import type { CameraTransform } from '../camera/FollowCamera';
import { PHYSICS_CONFIG } from '../config/physicsConfig';
import { sampleTrackHeight } from '../track/desertTrackData';
import { QANAT, WINDCATCHER_TRACK } from './windcatcherTrack';

const PPM = PHYSICS_CONFIG.world.pixelsPerMeter;
const FINISH = WINDCATCHER_TRACK.finishX;
const VILLAGES = [[-18, 69], [422, 490], [831, 945]] as const;
const CROWD = [12, 24, FINISH - 21, FINISH - 8];
const smooth = (value: number) => {
  const fraction = Math.max(0, Math.min(1, value));
  return fraction * fraction * (3 - 2 * fraction);
};

const shots = [
  { key: 'windcatcherDepart', startX: -45, endX: 134, fadeM: 42, height: .77 },
  { key: 'windcatcherClimb', startX: 119, endX: 367, fadeM: 43, height: .80 },
  { key: 'windcatcherQanat', startX: 356, endX: 566, fadeM: 49, height: .80 },
  { key: 'windcatcherArrival', startX: 772, endX: 1000, fadeM: 53, height: .80 },
] as const;

type Plate = (typeof shots)[number] & { group: Container; picture: Sprite; extension: Sprite };

export class WindcatcherScenery {
  readonly background = new Container({ label: 'windcatcher:panoramas' });
  readonly foreground = new Container({ label: 'windcatcher:roadside' });
  private readonly plates: Plate[];
  private readonly portal: Sprite;
  private readonly finish: Container;

  constructor(art: GameArtwork) {
    this.plates = shots.map(shot => {
      const texture = art[shot.key];
      const picture = new Sprite({ texture, label: shot.key });
      picture.anchor.y = 1;
      const extension = new Sprite(new Texture({
        source: texture.source,
        frame: new Rectangle(0, texture.height - 2, texture.width, 2),
      }));
      const group = new Container({ label: `windcatcher:plate-${shot.key}` });
      group.addChild(extension, picture);
      this.background.addChild(group);
      return { ...shot, picture, extension, group };
    });

    this.portal = this.place(art.windcatcherPortal, QANAT.landingEndX + .8, 190, 106, 'windcatcher:qanat');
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
    return smooth(distance / 28);
  }

  crowdIntensityAt(x: number): number {
    const distance = Math.min(...CROWD.map(position => Math.abs(x - position)));
    return smooth((13 - distance) / 10);
  }

  update(cam: CameraTransform, visibleLeft: number, visibleRight: number): void {
    const { worldX, worldY, scale, viewportWidth: width, viewportHeight: height } = cam;
    const halfViewM = width / (2 * PPM * scale);
    const groundY = Math.min(
      sampleTrackHeight(WINDCATCHER_TRACK, worldX - halfViewM),
      sampleTrackHeight(WINDCATCHER_TRACK, worldX),
      sampleTrackHeight(WINDCATCHER_TRACK, worldX + halfViewM),
    );
    const baseY = Math.max(height * .58, Math.min(height * .91, height * .5 + (worldY - groundY) * PPM * scale + 8));
    for (const plate of this.plates) {
      const { group, picture, extension, startX, endX, fadeM } = plate;
      group.alpha = smooth(Math.min(worldX - startX, endX - worldX) / fadeM);
      group.visible = group.alpha > 0;
      if (!group.visible) continue;
      const progress = (worldX - startX) / (endX - startX);
      const artWidth = Math.max(width * 1.23, height * plate.height * picture.texture.width / picture.texture.height);
      picture.height = Math.max(height * plate.height, baseY + 2);
      picture.width = artWidth;
      picture.position.set(-(artWidth - width) * progress, baseY);
      extension.position.set(picture.x, baseY - 1);
      extension.width = artWidth;
      extension.height = Math.max(2, height - baseY + 2);
    }
    this.portal.visible = this.portal.x + 110 >= visibleLeft && this.portal.x - 110 <= visibleRight;
    this.finish.visible = FINISH * PPM + 140 >= visibleLeft && FINISH * PPM - 140 <= visibleRight;
  }
}
