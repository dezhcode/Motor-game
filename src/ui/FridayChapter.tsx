import { useEffect, useRef } from 'react';
import { garageLevels, type GarageProgress } from '../storage/garageStorage';
import { MAX_UPGRADE_LEVEL, upgradePrice } from '../vehicles/vehicleUpgrades';
import {
  FRIDAY_COMPLETE, FRIDAY_GARAGE, FRIDAY_NAMES, FRIDAY_PRIZE, FRIDAY_RECAP, FRIDAY_SCENES,
  FRIDAY_START_LINE, FRIDAY_TITLE, fridayArt, fridayPrize,
} from '../story/dustyFridays';
import { MenuButton } from './MenuControls';
import { FridayVoice } from './FridayVoice';
import './friday-chapter.css';

interface Props {
  garage: GarageProgress;
  voiceEnabled: boolean;
  resultSoundPlaying?: boolean;
  onAdvance: (scene: number) => void;
  onRace: () => void;
  onReplay: () => void;
  onNextStage: () => void;
  onUpgrade: (level: number) => void;
  onExit: () => void;
}

const number = new Intl.NumberFormat('fa-IR');

export function FridayChapter({ garage, voiceEnabled, resultSoundPlaying, onAdvance, onRace, onReplay, onNextStage, onUpgrade, onExit }: Props) {
  const scene = garage.friday?.scene ?? 0;
  const complete = scene === FRIDAY_COMPLETE;
  const frame = FRIDAY_SCENES[Math.min(scene, FRIDAY_GARAGE)];
  const next = FRIDAY_SCENES[scene + 1];
  const level = garageLevels(garage, 'motorcycle').suspension;
  const price = upgradePrice('suspension', level);
  const place = garage.friday?.place;
  const speaker = frame.speaker && (frame.speaker === 'raha' ? FRIDAY_NAMES.raha : 'آرش و خاله ناهید');
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    if (next) {
      const image = new Image();
      image.src = fridayArt(next.file);
    }
  }, [scene, next]);

  const action = scene === FRIDAY_START_LINE
    ? { label: 'شروع مسابقهٔ اول', run: onRace }
    : { label: 'ادامه', run: () => onAdvance(scene) };

  return (
    <section className="friday-chapter" dir="rtl" aria-label={FRIDAY_TITLE}>
      <img className="friday-frame" src={fridayArt(frame.file)} alt="" draggable={false} />
      <header className="friday-header">
        <div className="friday-heading">
          <span>فصل اول</span><h1>{FRIDAY_TITLE}</h1>
        </div>
        <div className="friday-tools">
          {!complete && <FridayVoice scene={frame.file} enabled={voiceEnabled}
            autoplayDelay={resultSoundPlaying && scene === FRIDAY_RECAP ? 2750 : 0} />}
          <MenuButton className="friday-action" onClick={onExit}>خروج از داستان</MenuButton>
        </div>
      </header>

      <div className="friday-caption">
        {frame.speaker && (
          <div className="friday-portrait" aria-hidden="true">
            <img src={fridayArt(frame.speaker)} alt="" />
          </div>
        )}
        <div className="friday-copy">
          <div className="friday-scene-meta">
            <h2 ref={titleRef} tabIndex={-1}>{complete ? 'تا جمعهٔ بعد' : frame.title}</h2>
            <span>{complete ? 'مرحلهٔ اول کامل شد' : `قاب ${number.format(scene + 1)} از ${number.format(FRIDAY_SCENES.length)}`}</span>
            {!complete && speaker && <span>{speaker}</span>}
          </div>
          <p>{complete ? 'آرش موتور را کنار در پارک کرد. مسابقهٔ بعدی از روی پل چوبی می‌گذرد.' : frame.text}</p>
          {scene === FRIDAY_PRIZE && place && (
            <p className="friday-result">
              {place === 1 ? 'رتبهٔ اول' : 'رتبهٔ دوم'} · جایزهٔ مسابقه {number.format(fridayPrize(place))} سکه
            </p>
          )}
          {scene === FRIDAY_GARAGE && (
            <p className="friday-result">
              موجودی {number.format(garage.coins)} سکه
              {level === MAX_UPGRADE_LEVEL && ' · کمک‌فنر در بالاترین سطح است'}
            </p>
          )}
        </div>
        <div className="friday-nav">
          {scene === FRIDAY_GARAGE ? (
            <>
              <MenuButton tone="amber" className="friday-action" data-upgrade-purchase
                disabled={level >= MAX_UPGRADE_LEVEL || garage.coins < price}
                onClick={() => onUpgrade(level)}>
                ارتقای کمک · {number.format(price)} سکه
              </MenuButton>
              <MenuButton className="friday-action" onClick={() => onAdvance(scene)}>
                نگه‌داشتن سکه‌ها
              </MenuButton>
            </>
          ) : complete ? (
            <>
              <MenuButton tone="amber" className="friday-action" onClick={onNextStage}>مرحلهٔ دوم · پل چوبی</MenuButton>
              <MenuButton className="friday-action" onClick={onReplay}>تکرار مسابقه</MenuButton>
            </>
          ) : (
            <MenuButton tone="amber" className="friday-action" onClick={action.run}>
              {action.label}
            </MenuButton>
          )}
        </div>
      </div>
    </section>
  );
}
