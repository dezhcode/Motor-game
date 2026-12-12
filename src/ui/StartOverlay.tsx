import { useEffect, useRef, useState } from 'react';
import { formatTimeEnglish, loadBestTimeMs } from '../storage/bestTimeStorage';
import { buyUpgrade, buyVehicle, selectVehicle, type GarageProgress } from '../storage/garageStorage';
import { FRIDAY_COMPLETE } from '../story/dustyFridays';
import { UPGRADE_INFO } from '../vehicles/vehicleUpgrades';
import { VEHICLES, type VehicleId } from '../vehicles/vehicleCatalog';
import { GarageSelection } from './GarageScreens';
import { HomeRiderArt } from './HomeRiderArt';
import { MenuCanvas } from './MenuCanvas';
import { Board, Cash, Crest, Stat } from './rally/Panels';
import { VehiclePreview } from './VehiclePreview';
import { menuArt, menuNumber } from './MenuControls';
import { ChapterMenu, ModeMenu, StageMenu, stages, nextStop } from './CampaignMenus';
import { Icon, Plate, RallyButton, Round, Wallet, Wing } from './rally/Controls';
import { Wind } from './rally/Decor';
import './front-menu.css';
import { FridayBoard, SkillRecord, WeeklyEntry } from './FridayBoard';

type RegularMenu = 'home' | 'modes' | 'chapters' | 'stages' | 'garage' | 'records' | 'weekly';
export type MenuScreen = RegularMenu | 'story' | 'bridge-story' | 'windcatcher-story';

interface Props {
  muted: boolean;
  onToggleMute: () => void;
  tutorialDone: boolean;
  progress: GarageProgress;
  screen: RegularMenu;
  onNavigate: (screen: MenuScreen) => void;
  onBack: () => void;
  onProgress: (progress: GarageProgress) => void;
  onUpgradeSuccess: () => void;
  onStart: () => void;
  onTimeTrial: () => void;
  onReplayStory: () => void;
  onBridgeStory: () => void;
  onWindcatcherStory: () => void;
  onTestVehicle: () => void;
  onTutorial: () => void;
  onOpenSettings: () => void;
}

const titles: Record<RegularMenu, string> = {
  home: 'کویرسوار', modes: 'انتخاب حالت', chapters: 'انتخاب فصل',
  stages: 'نقشهٔ سفر', garage: 'گاراژ', records: 'رکورد من', weekly: 'چالش‌های جمعه',
};

export function StartOverlay({ muted, onToggleMute, tutorialDone, progress, screen, onNavigate, onBack, onProgress, onUpgradeSuccess, onStart, onTimeTrial, onReplayStory, onBridgeStory, onWindcatcherStory, onTestVehicle, onTutorial, onOpenSettings }: Props) {
  const [preview, setPreview] = useState<VehicleId>(progress.selected);
  const [selectedStop, setSelectedStop] = useState(() => nextStop(progress));
  const [confirming, setConfirming] = useState(false);
  const purchaseDialog = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const dialog = purchaseDialog.current;
    if (confirming && dialog && !dialog.open) dialog.showModal();
    else if (!confirming) dialog?.close();
  }, [confirming]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    setPreview(progress.selected);
  }, [progress.selected]);
  useEffect(() => {
    setConfirming(false);
    setNotice('');
    titleRef.current?.focus({ preventScroll: true });
  }, [screen]);
  useEffect(() => {
    const back = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || purchaseDialog.current?.open) return;
      onBack();
    };
    window.addEventListener('keydown', back);
    return () => window.removeEventListener('keydown', back);
  }, [onBack]);

  const openGarage = () => onNavigate('garage');
  const openStory = () => onNavigate('story');
  const bestTimeMs = screen === 'records' ? loadBestTimeMs(progress.selected) : null;
  const trialBest = screen === 'records' ? loadBestTimeMs(progress.selected, 'time-trial') : null;
  const home = screen === 'home';
  const garage = screen === 'garage';
  const scene = progress.friday?.scene ?? 0;
  const vehicle = VEHICLES[preview];
  const journal = screen === 'weekly' || screen === 'records';
  // A placing is saved before the epilogue and its garage reward are finished.
  const resume = scene < FRIDAY_COMPLETE ? 0 : nextStop(progress);
  const continueStory = { friday: openStory, bridge: onBridgeStory, windcatcher: onWindcatcherStory }[stages[resume].id];
  const openMap = () => onNavigate('stages');
  const currentTitle = titles[screen];
  return (
    <section className={`front-menu front-screen-${screen}`} aria-label={currentTitle} dir="rtl">
      <MenuCanvas>
        {journal && <img className="journal-scene bg" src={menuArt('loading/desert-splash')} alt=""/>}
        {!home && <header className="menu-header">
          <div className="leftTools">
            <Wallet coins={progress.coins} />
            <Round icon="settings" aria-label="تنظیمات" onClick={onOpenSettings}/>
          </div>
          <div className="titleSign"><Wing/><h1 ref={titleRef} tabIndex={-1}>{currentTitle}</h1><Wing/></div>
          <RallyButton tone="ink" icon="back" className="back" w={222} h={92} onClick={onBack}>برگشت</RallyButton>
        </header>}
        {home && <div className="screen home">
          <img className="bg" src={menuArt('loading/desert-splash')} alt=""/>
          <div className="shade"/><Wind/><div className="heroGround"/>
          <HomeRiderArt className="hero"/>
          <div className="leftTools">
            <Round icon="settings" aria-label="تنظیمات" onClick={onOpenSettings}/>
            <Round icon={muted ? 'mute' : 'sound'} aria-label="صدا" aria-pressed={!muted} onClick={onToggleMute}/>
            <Wallet coins={progress.coins}/>
          </div>
          <div className="homeMain">
            <h1 className="homeTitle" ref={titleRef} tabIndex={-1}>
              <img src={menuArt('loading/kavirsavar-wordmark')} alt="کویرسوار"/>
            </h1>
            <RallyButton className="homeStart" tone="sunny" w={596} h={140} icon="play" onClick={() => onNavigate('modes')}>شروع بازی</RallyButton>
            <div className="homeDuo">
              <RallyButton icon="map" onClick={openMap}>نقشهٔ سفر</RallyButton>
              <RallyButton icon="tools" onClick={openGarage}>گاراژ</RallyButton>
            </div>
          </div>
          <div className="minors">
            <button type="button" onClick={() => onNavigate('records')}><Icon name="rank"/>رکوردها</button>
            <button type="button" aria-label={tutorialDone ? 'مرور آموزش رانندگی' : 'آموزش رانندگی'} onClick={onTutorial}>
              <Icon name="helmet"/>آموزش
            </button>
          </div>
          <button type="button" className="continue" onClick={continueStory}>
            <Plate tone="ink" w={466} h={132}/>
            <span className="pic"><img src={menuArt(`campaign-covers/${stages[resume].art}`)} alt=""/></span>
            <span className="info"><small>{scene ? 'ادامهٔ داستان' : 'شروع داستان'}</small><strong>{stages[resume].title}</strong></span>
            <Icon name="left"/>
          </button>
          <WeeklyEntry open={() => onNavigate('weekly')}/>
        </div>}
        {screen === 'modes' && <ModeMenu onGarage={openGarage} onStory={openMap} onStart={onStart} onTimeTrial={onTimeTrial} />}
        {screen === 'chapters' && <ChapterMenu progress={progress} onGarage={openGarage} onStages={openMap} />}
        {screen === 'stages' && <StageMenu progress={progress} selected={selectedStop} setSelected={setSelectedStop}
          onChapters={() => onNavigate('chapters')} onGarage={openGarage} onStory={openStory} onReplay={onReplayStory} onBridgeStory={onBridgeStory} onWindcatcherStory={onWindcatcherStory} />}
        {garage && <GarageSelection preview={preview} progress={progress} onPreview={id => { setPreview(id); setNotice(''); }}
          onSelect={() => { onProgress(selectVehicle(preview)); onBack(); }}
          onPurchase={() => setConfirming(true)}
          onUpgrade={(part, level) => {
            const result = buyUpgrade(preview, part, level);
            onProgress(result.progress);
            if (result.purchased) {
              onUpgradeSuccess();
              setNotice(`${UPGRADE_INFO[part].label} به سطح ${menuNumber.format(level + 1)} رسید`);
            } else {
              setNotice(result.reason === 'funds' ? 'سکه کافی نداری' : 'این ارتقا انجام شده است');
            }
          }}
          onTest={() => { onProgress(selectVehicle(preview)); onTestVehicle(); }} />}
        {screen === 'weekly' && <FridayBoard race={onTimeTrial} />}
        {screen === 'records' && <>
          <article className="front-records">
            <h2>بهترین زمان کویر مرکزی</h2>
            <strong dir="ltr">{bestTimeMs === null ? '--:--.--' : formatTimeEnglish(bestTimeMs)}</strong>
            {bestTimeMs === null && <p>مسیر را کامل کن و اولین رکوردت را ثبت کن.</p>}
            {trialBest !== null && <p>رکورد زمانی <bdi dir="ltr">{formatTimeEnglish(trialBest)}</bdi></p>}
            <SkillRecord />
          </article>
          <footer className="front-footer">
            <RallyButton tone="sunny" icon="play" w={370} onClick={onStart}>شروع مسابقه</RallyButton>
            <RallyButton icon="time" w={370} onClick={onTimeTrial}>مسابقهٔ زمانی</RallyButton>
          </footer>
        </>}
        {notice && <div className="front-notice" role="status">{notice}</div>}
      </MenuCanvas>
      <dialog ref={purchaseDialog} className="purchase-modal" aria-label={'خرید ' + vehicle.name}
        onCancel={event => { event.preventDefault(); setConfirming(false); }}>
        {confirming && <MenuCanvas>
          <div className="screen ks-view">
            <section className="screen purchase">
              <Board className="purchaseCard">
                <Crest title={'خرید ' + vehicle.name}/>
                <div className="showroom"><VehiclePreview id={preview} garage/></div>
                <div className="receipt">
                  <Stat icon="cup" label="موجودی"><Cash coins={progress.coins} plus={false}/></Stat>
                  <Stat icon="wheel" label="قیمت"><Cash coins={vehicle.price} plus={false}/></Stat>
                  <Stat icon="check" label="پس از خرید"><Cash coins={progress.coins - vehicle.price} plus={false}/></Stat>
                </div>
                <div className="actions">
                  <RallyButton tone="sunny" className="wide" w={412} h={108} icon="check" autoFocus
                    disabled={progress.coins < vehicle.price} onClick={() => {
                      const result = buyVehicle(preview);
                      onProgress(result.progress);
                      setConfirming(false);
                      setNotice(result.purchased ? `${vehicle.name} به گاراژ اضافه شد` : 'سکه کافی نداری');
                    }}>تأیید خرید</RallyButton>
                  <RallyButton tone="ink" onClick={() => setConfirming(false)}>انصراف</RallyButton>
                </div>
              </Board>
            </section>
          </div>
        </MenuCanvas>}
      </dialog>
    </section>
  );
}
