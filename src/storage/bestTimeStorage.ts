import type { VehicleId } from "../vehicles/vehicleCatalog";
const BEST_TIME_KEY = "kavirsavar_best_time_ms_v1";
type RecordRoute = "time-trial" | "desert" | "wooden-bridge" | "windcatcher-bend";

function bestTimeKey(vehicle: VehicleId, route: RecordRoute): string {
  if (route === "time-trial") return `${BEST_TIME_KEY}_trial_${vehicle}`;
  if (route === "wooden-bridge") return `${BEST_TIME_KEY}_bridge_long_${vehicle}`;
  if (route === "windcatcher-bend") return `${BEST_TIME_KEY}_windcatchers_${vehicle}`;
  return vehicle === "motorcycle" ? BEST_TIME_KEY : `${BEST_TIME_KEY}_${vehicle}`;
}

export function loadBestTimeMs(
  vehicle: VehicleId = "motorcycle",
  route: RecordRoute = "desert",
): number | null {
  try {
    const raw = window.localStorage.getItem(bestTimeKey(vehicle, route));
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveBestTimeIfFaster(
  timeMs: number,
  vehicle: VehicleId = "motorcycle",
  route: RecordRoute = "desert",
): {
  bestTimeMs: number;
  isNewRecord: boolean;
  previousBestTimeMs: number | null;
} {
  // Compare and store with the same precision so a replay cannot beat itself.
  timeMs = Math.round(timeMs);
  const currentBest = loadBestTimeMs(vehicle, route);
  if (currentBest === null || timeMs < currentBest) {
    try {
      window.localStorage.setItem(
        bestTimeKey(vehicle, route),
        String(timeMs),
      );
    } catch {
      // Ignore storage quota errors in restricted webviews
    }
    return { previousBestTimeMs: currentBest, bestTimeMs: timeMs, isNewRecord: true };
  }
  return { previousBestTimeMs: currentBest, bestTimeMs: currentBest, isNewRecord: false };
}

export function formatTimeEnglish(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.floor(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const hundredths = Math.floor((safeMs % 1000) / 10);
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  const hh = String(hundredths).padStart(2, "0");
  return `${mm}:${ss}.${hh}`;
}
