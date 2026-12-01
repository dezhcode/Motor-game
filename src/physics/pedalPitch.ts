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
