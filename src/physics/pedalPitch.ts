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

/** Rate control throughout the jump, even after the rear wheel reaches its RPM limit. */
export function motorcycleAirPitch(throttle: boolean, brake: boolean, omega: number, pressure: number, inertia: number, engineResponse: number): number {
  // A released pedal lets the rider arrest a correction without auto-leveling.
  if (!throttle && !brake) return -Math.max(-120, Math.min(120, omega * inertia * 1.65));
  const direction = brake ? -1 : 1;
  const desired = direction * (brake ? 1.05 : 1.06 * Math.sqrt(engineResponse)) * pressure;
  const leverage = omega * direction < 0 ? 9.5 : 3.9;
  const torque = (desired - omega) * inertia * leverage;
  return Math.max(-570, Math.min(570, torque));
}

/** Temporary drive-induced load transfer. Fade with speed and as the front rises. */
export function motorcycleLaunchLift(speed: number, pitch: number, slope: number, omega: number, power: number,
  engineResponse: number, grip: number, follow: number): number {
  const speedFade = 1 - Math.min(1, Math.abs(speed) / 6.2);
  const relativePitch = Math.atan2(Math.sin(pitch - slope), Math.cos(pitch - slope));
  if (Math.abs(relativePitch) > 1.25) return 0;
  const liftFade = 1 - Math.max(0, Math.min(1, (relativePitch - .04) / .23));
  const hillFade = 1 - .72 * Math.min(1, Math.max(0, (slope - .11) / .20));
  const lift = 585 * speedFade * liftFade * hillFade * power * Math.sqrt(engineResponse * grip);
  const settle = Math.max(0, relativePitch - .13) * 3100 +
    Math.max(0, omega - .35) * Math.max(0, Math.min(1, (relativePitch + .01) / .11)) * 850;
  return lift - settle * (1 + follow);
}
