import { garageLevels, type GarageProgress } from '../storage/garageStorage';
import { isCar, VEHICLES, VEHICLE_IDS, type VehicleId } from '../vehicles/vehicleCatalog';
import { MAX_UPGRADE_LEVEL, UPGRADE_INFO, UPGRADE_PARTS, upgradePrice, type UpgradePart } from '../vehicles/vehicleUpgrades';
import { Icon, Plate, RallyButton, Round, Stamp } from './rally/Controls';
import { Plinth } from './rally/Decor';
import { menuArt, MenuCoin, menuNumber } from './MenuControls';
import { VehiclePreview } from './VehiclePreview';

interface GarageProps {
  preview: VehicleId;
  progress: GarageProgress;
  onPreview: (id: VehicleId) => void;
  onSelect: () => void;
  onPurchase: () => void;
  onUpgrade: (part: UpgradePart, level: number) => void;
  onTest: () => void;
}

export function GarageSelection({ preview, progress, onPreview, onSelect, onPurchase, onUpgrade, onTest }: GarageProps) {
  const vehicle = VEHICLES[preview];
  const owned = progress.owned.includes(preview);
  const canBuy = progress.coins >= vehicle.price;
  const levels = garageLevels(progress, preview);
  const index = VEHICLE_IDS.indexOf(preview);
  const move = (step: number) => onPreview(VEHICLE_IDS[(index + step + VEHICLE_IDS.length) % VEHICLE_IDS.length]);

  const car = isCar(preview);
  return (
    <div className="screen garage">
      <img className="bg" alt="" src={menuArt('garage/workshop')}/><div className="shade"/>
      <div className="bay">
        <div className="nameplate" aria-live="polite">
          <i className="bolt"/><span>{vehicle.name}</span><i className="bolt"/>
        </div>
        <div className="machine">
          <Plinth/>
          {car ? <VehiclePreview key={preview} id={preview} garage/> :
            <img className={preview === 'sport' ? 'bike sport' : 'bike'} alt={vehicle.name}
              src={menuArt(preview === 'sport' ? 'garage/sport-display' : 'garage/garage-motorcycle-display')}/>}
        </div>
        <Round className="prev" icon="left" aria-label="وسیله قبلی" onClick={() => move(-1)}/>
        <Round className="next" icon="right" aria-label="وسیله بعدی" onClick={() => move(1)}/>
        <div className="garActions">
          {owned ? <>
            <RallyButton tone="sunny" icon="play" w={415} h={104} onClick={onTest}>
              {car ? 'آزمایش خودرو' : 'آزمایش موتور'}
            </RallyButton>
            <RallyButton className="choose" icon="check" w={297} h={104}
              aria-pressed={progress.selected === preview} onClick={onSelect}>انتخاب</RallyButton>
          </> : <RallyButton tone="sunny" className="purchase" w={510} h={104} disabled={!canBuy} onClick={onPurchase}>
            خرید · {menuNumber.format(vehicle.price)} سکه
          </RallyButton>}
        </div>
      </div>
      <section className="rack" aria-label="ارتقای قطعات">
        <div className="rackHeader">
          <i className="bolt"/><b><Stamp name="tools"/>ارتقای قطعات</b><i className="bolt"/>
        </div>
        {owned ? UPGRADE_PARTS.map(part => {
          const info = UPGRADE_INFO[part];
          const benefit = car ? info.benefit :
            part === 'engine' ? 'توان و کنترل تک‌چرخ' :
            part === 'brakes' ? 'توقف و اصلاح زاویه' : info.benefit;
          const level = levels[part];
          const price = upgradePrice(part, level);
          const maxed = level >= MAX_UPGRADE_LEVEL;
          return <div key={part} className="part">
            <img className="piece" src={menuArt(partArtwork[part])} alt=""/>
            <div className="partData" title={benefit}>
              <div><b>{info.label}</b><small>{menuNumber.format(level)} از {menuNumber.format(MAX_UPGRADE_LEVEL)}</small></div>
              <span className="ticks" role="meter" aria-label={`سطح ${info.label}`}
                aria-valuemin={1} aria-valuemax={MAX_UPGRADE_LEVEL} aria-valuenow={level}>
                {Array.from({ length: MAX_UPGRADE_LEVEL }, (_, i) => <i key={i} className={i < level ? 'on' : ''}/>)}
              </span>
            </div>
            <button type="button" className="buy btn sunny" data-upgrade-purchase aria-label={`ارتقای ${info.label}`}
              aria-description={maxed ? 'کامل' : `${benefit}، ${menuNumber.format(price)} سکه`}
              disabled={maxed || progress.coins < price} onClick={() => onUpgrade(part, level)}>
              <Plate tone="sunny" w={164} h={82}/>
              <span className="btnIn">{maxed ? <Icon name="check"/> : <><b>{menuNumber.format(price)}</b><MenuCoin/></>}</span>
            </button>
          </div>;
        }) : <div className="purchaseHint">
          <Icon name="lock"/><p>ارتقا پس از خرید وسیله فعال می‌شود.</p>
          {!canBuy && <b>{menuNumber.format(vehicle.price - progress.coins)} سکه کم داری</b>}
        </div>}
        <div className="rackFoot"><i className="bolt"/><span/><i className="bolt"/></div>
      </section>
    </div>
  );
}

const partArtwork: Record<UpgradePart, string> = {
  engine: 'ui-bitmaps/icon-engine',
  brakes: 'ui-bitmaps/icon-brakes',
  tires: 'rider-v6/race-wheel-hd',
  suspension: 'ui-bitmaps/icon-shock',
  fuel: 'painted/fuel',
};
