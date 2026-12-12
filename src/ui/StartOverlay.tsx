import { useEffect, useRef, useState } from 'react';
import { formatTimeEnglish, loadBestTimeMs } from '../storage/bestTimeStorage';
import { buyUpgrade, buyVehicle, selectVehicle, type GarageProgress } from '../storage/garageStorage';
import { fridayArt, FRIDAY_COMPLETE, FRIDAY_TITLE } from '../story/dustyFridays';
import { UPGRADE_INFO } from '../vehicles/vehicleUpgrades';
import { VEHICLES, type VehicleId } from '../vehicles/vehicleCatalog';
import { GarageSelection } from './GarageScreens';
import { HomeRiderArt } from './HomeRiderArt';
import { MenuCanvas } from './MenuCanvas';
import { MenuButton, MenuCoin, MenuIcon, menuArt, menuNumber } from './MenuControls';
import { ChapterMenu, ModeMenu, StageMenu } from './CampaignMenus';
import './front-menu.css';
import { FridayBoard, SkillRecord, WeeklyEntry } from './FridayBoard';

type RegularMenu = 'home' | 'modes' | 'chapters' | 'stages' | 'garage' | 'records' | 'weekly';
export type MenuScreen = RegularMenu | 'story' | 'bridge-story' | 'windcatcher-story';

interface Props {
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
  stages: 'انتخاب مرحله', garage: 'گاراژ', records: 'رکورد من', weekly: 'چالش‌های جمعه',
};

export function StartOverlay({ tutorialDone, progress, screen, onNavigate, onBack, onProgress, onUpgradeSuccess, onStart, onTimeTrial, onReplayStory, onBridgeStory, onWindcatcherStory, onTestVehicle, onTutorial, onOpenSettings }: Props) {
  const [preview, setPreview] = useState<VehicleId>(progress.selected);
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
  const background = menuArt(garage ? 'garage/workshop' : 'loading/desert-splash');
  return (
    <section className={`front-menu front-screen-${screen}${home || garage ? '' : ' front-browser'}`} aria-label={titles[screen]} dir="rtl">
      <img className="front-background" src={background} alt="" draggable={false} />
      <MenuCanvas>
        <header className="front-topbar">
          {home ? <WeeklyEntry open={() => onNavigate('weekly')} /> : <div className="front-location">
            <img src={menuArt('home/logo')} alt="کویرسوار" />
            {screen === 'stages' ? FRIDAY_TITLE : screen === 'chapters' ? 'داستان' : titles[screen]}
          </div>}
          <div className="front-status">
            <div className="front-wallet" aria-label={`موجودی ${menuNumber.format(progress.coins)} سکه`}>
              <MenuCoin /><b>{menuNumber.format(progress.coins)}</b>
            </div>
            <MenuButton className="front-settings" icon="gear" onClick={onOpenSettings} aria-label="تنظیمات" />
          </div>
        </header>
        {home ? <>
          <HomeRiderArt className="front-hero" />
          <div className="front-home-content">
            <h1 ref={titleRef} tabIndex={-1}><img src={menuArt('home/logo')} alt="کویرسوار" /></h1>
            <div className="front-home-actions">
              <MenuButton tone="amber" icon="play" onClick={() => onNavigate('modes')}>شروع بازی</MenuButton>
              <MenuButton tone="teal" icon="book" onClick={() => onNavigate('chapters')}>فصل‌ها</MenuButton>
              <MenuButton tone="teal" icon="garage" onClick={openGarage} aria-label="گاراژ و فروشگاه">گاراژ</MenuButton>
            </div>
            <button type="button" className="front-resume" onClick={openStory}>
              <img src={fridayArt('06-start-line')} alt="" />
              <div><small>{scene === FRIDAY_COMPLETE ? 'مشاهدهٔ پایان مرحله' : scene ? 'ادامهٔ داستان' : 'شروع داستان'}</small><strong>{FRIDAY_TITLE}</strong></div>
              <MenuIcon name="left" />
            </button>
            <div className="front-home-tools">
              <button type="button" onClick={onTutorial}>{tutorialDone ? 'مرور آموزش رانندگی' : 'آموزش رانندگی'}</button>
              <button type="button" onClick={() => onNavigate('records')}>رکورد من</button>
            </div>
          </div>
        </> : <h1 ref={titleRef} className="front-title" tabIndex={-1}>{titles[screen]}</h1>}

        {screen === 'modes' && <ModeMenu onBack={onBack} onGarage={openGarage} onStory={() => onNavigate('chapters')} onStart={onStart} onTimeTrial={onTimeTrial} />}
        {screen === 'chapters' && <ChapterMenu progress={progress} onBack={onBack} onGarage={openGarage} onStages={() => onNavigate('stages')} />}
        {screen === 'stages' && <StageMenu progress={progress} onBack={onBack} onGarage={openGarage} onStory={openStory} onReplay={onReplayStory} onBridgeStory={onBridgeStory} onWindcatcherStory={onWindcatcherStory} />}
        {garage && <GarageSelection preview={preview} progress={progress} onPreview={id => { setPreview(id); setNotice(''); }}
          onSelect={() => { onProgress(selectVehicle(preview)); onBack(); }}
          onBack={onBack} onPurchase={() => setConfirming(true)}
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
        {screen === 'weekly' && <FridayBoard back={onBack} race={onTimeTrial} />}
        {screen === 'records' && <>
          <article className="front-records">
            <h2>بهترین زمان کویر مرکزی</h2>
            <strong dir="ltr">{bestTimeMs === null ? '--:--.--' : formatTimeEnglish(bestTimeMs)}</strong>
            {bestTimeMs === null && <p>مسیر را کامل کن و اولین رکوردت را ثبت کن.</p>}
            {trialBest !== null && <p>رکورد زمانی <bdi dir="ltr">{formatTimeEnglish(trialBest)}</bdi></p>}
            <SkillRecord />
          </article>
          <footer className="front-footer"><div><MenuButton tone="amber" icon="play" onClick={onStart}>شروع مسابقه</MenuButton><MenuButton icon="clock" onClick={onTimeTrial}>مسابقهٔ زمانی</MenuButton><MenuButton onClick={onBack}>برگشت</MenuButton></div></footer>
        </>}
        {notice && <div className="front-notice" role="status">{notice}</div>}
      </MenuCanvas>
      <dialog ref={purchaseDialog} className="front-purchase" aria-labelledby="front-purchase-title"
        onCancel={event => { event.preventDefault(); setConfirming(false); }}>
        <h2 id="front-purchase-title">خرید {vehicle.name}</h2>
        <p>این وسیله با {menuNumber.format(vehicle.price)} سکه به گاراژت اضافه شود؟</p>
        <div>
          <MenuButton tone="amber" autoFocus onClick={() => {
            const result = buyVehicle(preview);
            onProgress(result.progress);
            setConfirming(false);
            setNotice(result.purchased ? `${vehicle.name} به گاراژ اضافه شد` : 'سکه کافی نداری');
          }}>خرید وسیله</MenuButton>
          <MenuButton onClick={() => setConfirming(false)}>انصراف</MenuButton>
        </div>
      </dialog>
    </section>
  );
}
