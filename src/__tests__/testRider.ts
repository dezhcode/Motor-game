import type { ControlState } from '../input/InputManager';
import type { DriverState } from '../physics/PhysicsWorld';

// A test rider using the same two pedals available on the touch screen.
// Keep the approach inputs and release/correct only after both tires lift.
export function rideJump(s: DriverState, approach: ControlState, target = .07): ControlState {
  if (s.rearGrounded || s.frontGrounded) return approach;
  const throttle = approach.throttle && s.chassis.angle < target - .05;
  const brake = s.chassis.angle > target + .05;
  return { ...approach, throttle, brake, anyActive: throttle || brake };
}
