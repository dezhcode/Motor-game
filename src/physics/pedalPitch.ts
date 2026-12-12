/** Physical pitch assist for the two-pedal scheme. Positive torque raises the front wheel. */
export function pedalPitchTorque(throttle: boolean, brake: boolean, grounded: boolean, pitch: number, slope: number, omega: number, inertia: number, strength = 1, torqueScale = 1): number {
  const direction = brake ? -1 : throttle ? 1 : 0;
  if (!direction) return grounded ? 0 : -omega * .9 * torqueScale;
  if (!grounded) {
    const torque = (direction * 1.05 * strength - omega) * inertia * 4.8;
    return Math.max(-100 * torqueScale, Math.min(100 * torqueScale, torque));
  }
  const relativePitch = Math.atan2(Math.sin(pitch - slope), Math.cos(pitch - slope));
  const target = (brake ? -.16 : .24) * strength;
  const torque = ((target - relativePitch) * 32 - omega * 7) * inertia;
  return Math.max(-90 * torqueScale, Math.min(90 * torqueScale, torque));
}

/** Positive angular velocity raises the front. Both pedals supply torque,
 * never an angle correction. Letting go preserves the current attitude. */
export function motorcycleAirPitch(throttle: boolean, brake: boolean, omega: number,
  pressure: number, inertia: number, engineResponse: number, flightSec: number, clearance: number, control = 0): number {
  // Better hardware takes the spin out of a release or a counter-input.
  // Never apply a restoring torque towards an upright target in the air.
  if (!throttle && !brake) return -omega * inertia * (2.45 + 6.8 * control);
  const direction = brake ? -1 : 1;
  // Let the suspension unload before the full leverage of the pedals comes in.
  const t = Math.max(0, Math.min(1, (flightSec - .07) / .28));
  const space = Math.max(0, Math.min(1, (clearance - .18) / .42));
  const lift = t * t * (3 - 2 * t) * space * space * (3 - 2 * space);
  const fullRate = brake ? 4.05 : 5.25 * Math.min(1.06, Math.sqrt(engineResponse));
  const target = direction * (.92 + (fullRate - .92) * lift) * pressure;
  const reversing = direction * omega < 0;
  const response = reversing ? (14 + 8 * lift) * (1 + 1.15 * control) : 6 + 6 * lift;
  const limit = reversing ? 2450 * (1 + .82 * control) : 1760;
  return Math.max(-limit, Math.min(limit, (target - omega) * inertia * response));
}

/** Temporary drive-induced load transfer. Fade with speed and as the front rises. */
export function motorcycleLaunchLift(speed: number, pitch: number, slope: number, omega: number, power: number,
  engineResponse: number, grip: number, follow: number): number {
  const speedFade = 1 - Math.min(1, Math.abs(speed) / 6.9);
  const relativePitch = Math.atan2(Math.sin(pitch - slope), Math.cos(pitch - slope));
  if (Math.abs(relativePitch) > 1.25) return 0;
  const liftFade = 1 - Math.max(0, Math.min(1, (relativePitch - .12) / .35));
  const hillFade = 1 - .72 * Math.min(1, Math.max(0, (slope - .11) / .20));
  const lift = 735 * speedFade * liftFade * hillFade * power * Math.sqrt(engineResponse * grip);
  const settle = Math.max(0, relativePitch - .225) * 3350 +
    Math.max(0, omega - .35) * Math.max(0, Math.min(1, (relativePitch + .01) / .11)) * 850;
  return lift - settle * (1 + follow);
}
