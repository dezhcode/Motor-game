export const BRIDGE_TIME_TARGET_MS = 73_000;

export const BRIDGE_GOALS = [
  { id: 'win', label: 'جلوتر از رها', coins: 35 },
  { id: 'landing', label: 'فرود تمیز بعد از پرش کوه', coins: 25 },
  { id: 'time', label: 'زمان ۱:۱۳ یا بهتر', coins: 30 },
] as const;

export type BridgeGoalId = typeof BRIDGE_GOALS[number]['id'];
export interface BridgeGoalResult {
  id: BridgeGoalId;
  achieved: boolean;
  earned: number;
  previouslyClaimed: boolean;
}
