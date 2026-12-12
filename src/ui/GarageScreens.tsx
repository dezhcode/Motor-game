import { garageLevels, type GarageProgress } from '../storage/garageStorage';
import { isCar, VEHICLES, VEHICLE_IDS, type VehicleId } from '../vehicles/vehicleCatalog';
import { MAX_UPGRADE_LEVEL, UPGRADE_INFO, UPGRADE_PARTS, upgradePrice, type UpgradePart } from '../vehicles/vehicleUpgrades';
import { BitmapIcon, bitmapUrl } from './BitmapArtwork';
import { MenuButton, MenuCoin, MenuIcon, menuNumber } from './MenuControls';
import { VehiclePreview } from './VehiclePreview';

interface GarageProps {
  preview: VehicleId;
  progress: GarageProgress;
  onPreview: (id: VehicleId) => void;
  onSelect: () => void;
  onPurchase: () => void;
  onUpgrade: (part: UpgradePart, level: number) => void;
  onTest: () => void;
  onBack: () => void;
}

export function GarageSelection({ preview, progress, onPreview, onSelect, onPurchase, onUpgrade, onTest, onBack }: GarageProps) {
  const vehicle = VEHICLES[preview];
  const owned = progress.owned.includes(preview);
  const canBuy = progress.coins >= vehicle.price;
  const levels = garageLevels(progress, preview);
  const index = VEHICLE_IDS.indexOf(preview);
  const move = (step: number) => onPreview(VEHICLE_IDS[(index + step + VEHICLE_IDS.length) % VEHICLE_IDS.length]);

  return (
    <>
      <div className="front-garage-work">
        <section className={`front-service${owned ? '' : ' front-service-locked'}`} aria-label="ارتقای قطعات">
          {owned ? <>
            <header><h2>ارتقای قطعات</h2><MenuIcon name="wrench" /></header>
            {UPGRADE_PARTS.map(part => {
              const info = UPGRADE_INFO[part];
              const benefit = isCar(preview) ? info.benefit :
                part === 'engine' ? 'توان و کنترل تک‌چرخ' :
                part === 'brakes' ? 'توقف و اصلاح زاویه' : info.benefit;
              const level = levels[part];
              const price = upgradePrice(part, level);
              const maxed = level >= MAX_UPGRADE_LEVEL;
              return (
                <div className="front-part" key={part}>
                  {part === 'fuel' ? <img src={bitmapUrl('upgrade-tank')} alt="" /> : <BitmapIcon kind={info.icon} />}
                  <div>
                    <strong>{info.label}</strong>
                    <small className="front-part-benefit">{benefit}</small>
                    <div className="front-part-level" role="meter" aria-label={`سطح ${info.label}`}
                      aria-valuemin={1} aria-valuemax={MAX_UPGRADE_LEVEL} aria-valuenow={level}>
                      {Array.from({ length: MAX_UPGRADE_LEVEL }, (_, i) => (
                        <i key={i} className={i < level ? 'is-filled' : undefined} />
                      ))}
                      <span>{menuNumber.format(level)}/۸</span>
                    </div>
                  </div>
                  <MenuButton tone="amber" data-upgrade-purchase aria-label={`ارتقای ${info.label}`}
                    disabled={maxed || progress.coins < price} onClick={() => onUpgrade(part, level)}>
                    {maxed ? 'کامل' : <><MenuCoin />{menuNumber.format(price)}</>}
                  </MenuButton>
                </div>
              );
            })}
          </> : <><MenuIcon name="lock" /><p>ارتقا پس از خرید وسیله فعال می‌شود.</p></>}
        </section>
        <div className="front-vehicle-display">
          <MenuButton className="front-vehicle-arrow front-vehicle-prev" icon="left" aria-label="وسیله قبلی" onClick={() => move(-1)} />
          <VehiclePreview id={preview} garage />
          <h2 className="front-vehicle-name" aria-live="polite">{vehicle.name}</h2>
          <MenuButton className="front-vehicle-arrow front-vehicle-next" icon="right" aria-label="وسیله بعدی" onClick={() => move(1)} />
        </div>
      </div>
      <footer className="front-footer">
        <div>
          <MenuButton tone="amber" disabled={!owned && !canBuy} onClick={owned ? onSelect : onPurchase}>
            {owned ? (preview === progress.selected ? 'تأیید و برگشت' : 'انتخاب این وسیله') : `خرید · ${menuNumber.format(vehicle.price)} سکه`}
          </MenuButton>
          <MenuButton onClick={onBack}>برگشت</MenuButton>
        </div>
        {owned ? <MenuButton className="front-test-vehicle" onClick={onTest}>آزمایش وسیله</MenuButton>
          : !canBuy && <span className="front-footer-note">سکه کافی نیست</span>}
      </footer>
    </>
  );
}
