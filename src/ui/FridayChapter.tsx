import { useEffect } from 'react';
import { garageLevels, type GarageProgress } from '../storage/garageStorage';
import { MAX_UPGRADE_LEVEL, upgradePrice } from '../vehicles/vehicleUpgrades';
import {
  FRIDAY_COMPLETE, FRIDAY_GARAGE, FRIDAY_NAMES, FRIDAY_PRIZE, FRIDAY_RECAP, FRIDAY_SCENES,
  FRIDAY_START_LINE, FRIDAY_TITLE, fridayArt, fridayPrize,
} from '../story/dustyFridays';
import { MenuCoin, menuNumber } from './MenuControls';
import { RallyButton } from './rally/Controls';
import { FridayVoice } from './FridayVoice';
import { StoryFrame } from './StoryFrame';

interface Props {
  garage: GarageProgress;
  voiceEnabled: boolean;
  onEnableVoice?: () => void;
  resultSoundPlaying?: boolean;
  onAdvance: (scene: number) => void;
  onRace: () => void;
  onReplay: () => void;
  onNextStage: () => void;
  onUpgrade: (level: number) => void;
  onExit: () => void;
}

const fa = menuNumber.format;

export function FridayChapter({ garage, voiceEnabled, onEnableVoice, resultSoundPlaying, onAdvance, onRace, onReplay, onNextStage, onUpgrade, onExit }: Props) {
  const scene = garage.friday?.scene ?? 0;
  const complete = scene === FRIDAY_COMPLETE;
  const frame = FRIDAY_SCENES[Math.min(scene, FRIDAY_GARAGE)];
  const next = FRIDAY_SCENES[scene + 1];
  const level = garageLevels(garage, 'motorcycle').suspension;
  const price = upgradePrice('suspension', level);
  const place = garage.friday?.place;
  const speaker = frame.speaker && (frame.speaker === 'raha' ? FRIDAY_NAMES.raha : 'آرش و خاله ناهید');
  useEffect(() => {
    if (next) new Image().src = fridayArt(next.file);
  }, [next]);

  return <StoryFrame story="friday" label={FRIDAY_TITLE} chapter="فصل اول" title={FRIDAY_TITLE}
    scene={complete ? 'تا جمعهٔ بعد' : frame.title} src={fridayArt(frame.file)}
    index={scene} total={FRIDAY_SCENES.length} speaker={frame.speaker} name={speaker}
    line={complete ? 'آرش موتور را کنار در پارک کرد. مسابقهٔ بعدی از روی پل چوبی می‌گذرد.' : frame.text}
    tools={<>
      {!complete && <FridayVoice key={frame.file} scene={frame.file} enabled={voiceEnabled} onEnable={onEnableVoice}
        autoplayDelay={resultSoundPlaying && scene === FRIDAY_RECAP ? 2750 : 0} />}
      <RallyButton tone="ink" icon="back" className="story-exit" w={334} h={92} onClick={onExit}>خروج از داستان</RallyButton>
    </>}
    details={<>
      {scene === FRIDAY_PRIZE && place && <p className="friday-result">
        <MenuCoin/>{place === 1 ? 'رتبهٔ اول' : 'رتبهٔ دوم'} · جایزهٔ مسابقه {fa(fridayPrize(place))} سکه
      </p>}
      {scene === FRIDAY_GARAGE && <p className="friday-result">
        <MenuCoin/>موجودی {fa(garage.coins)} سکه
        {level === MAX_UPGRADE_LEVEL && ' · کمک‌فنر در بالاترین سطح است'}
      </p>}
    </>}>
    {scene === FRIDAY_GARAGE ? <>
      <RallyButton tone="sunny" w={438} h={92} data-upgrade-purchase
        disabled={level >= MAX_UPGRADE_LEVEL || garage.coins < price} onClick={() => onUpgrade(level)}>
        ارتقای کمک‌فنر · {fa(price)} سکه
      </RallyButton>
      <RallyButton w={438} h={92} onClick={() => onAdvance(scene)}>نگه‌داشتن سکه‌ها</RallyButton>
    </> : complete ? <>
      <RallyButton tone="sunny" icon="left" w={438} h={92} onClick={onNextStage}>مرحلهٔ دوم · پل چوبی</RallyButton>
      <RallyButton icon="retry" w={438} h={92} onClick={onReplay}>تکرار مسابقه</RallyButton>
    </> : scene === FRIDAY_START_LINE ?
      <RallyButton tone="sunny" className="story-start" icon="play" w={390} h={110} onClick={onRace}>شروع مسابقهٔ اول</RallyButton> :
      <RallyButton tone="sunny" icon="left" w={242} h={110} onClick={() => onAdvance(scene)}>ادامه</RallyButton>}
  </StoryFrame>;
}
