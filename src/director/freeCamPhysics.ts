export interface FreeCamPose {
  px: number;
  py: number;
  pz: number;
  yaw: number;
  pitch: number;
  roll: number;
  fov: number;
}

export interface FreeCamInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  boost: boolean;
  analogMoveX: number; // -1..1 (right +)
  analogMoveY: number; // -1..1 (forward +)
  analogLookX: number; // -1..1
  analogLookY: number; // -1..1
  mouseDeltaX: number;
  mouseDeltaY: number;
}

export function createEmptyFreeCamInput(): FreeCamInput {
  return {
    forward: false,
    backward: false,
    left: false,
    right: false,
    up: false,
    down: false,
    boost: false,
    analogMoveX: 0,
    analogMoveY: 0,
    analogLookX: 0,
    analogLookY: 0,
    mouseDeltaX: 0,
    mouseDeltaY: 0,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Pure Free Camera integrator supporting both desktop (WASD + Q/E + mouse drag)
 * and mobile (dual virtual touch joysticks + vertical lift).
 */
export function stepFreeCamPose(
  pose: FreeCamPose,
  input: FreeCamInput,
  dt: number,
  speedMetersPerSec = 9.5,
): FreeCamPose {
  const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
  const lookSpeed = 1.9;
  const nextYaw =
    pose.yaw - input.mouseDeltaX * 0.003 - input.analogLookX * lookSpeed * safeDt;
  const nextPitch = clamp(
    pose.pitch - input.mouseDeltaY * 0.003 + input.analogLookY * lookSpeed * safeDt,
    -1.48,
    1.48,
  );

  const rawFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0) + input.analogMoveY;
  const rawStrafe = (input.right ? 1 : 0) - (input.left ? 1 : 0) + input.analogMoveX;
  const rawVert = (input.up ? 1 : 0) - (input.down ? 1 : 0);

  const magXZ = Math.hypot(rawFwd, rawStrafe);
  const fwdNorm = magXZ > 1 ? rawFwd / magXZ : rawFwd;
  const strafeNorm = magXZ > 1 ? rawStrafe / magXZ : rawStrafe;

  const speed = speedMetersPerSec * (input.boost ? 2.4 : 1.0);
  // Camera -Z is forward when yaw === 0
  const cosYaw = Math.cos(nextYaw);
  const sinYaw = Math.sin(nextYaw);
  const forwardVecX = -sinYaw * Math.cos(nextPitch);
  const forwardVecY = Math.sin(nextPitch);
  const forwardVecZ = -cosYaw * Math.cos(nextPitch);

  const rightVecX = cosYaw;
  const rightVecZ = -sinYaw;

  const dx = (forwardVecX * fwdNorm + rightVecX * strafeNorm) * speed * safeDt;
  const dy = (forwardVecY * fwdNorm + rawVert) * speed * safeDt;
  const dz = (forwardVecZ * fwdNorm + rightVecZ * strafeNorm) * speed * safeDt;

  return {
    px: pose.px + dx,
    py: pose.py + dy,
    pz: pose.pz + dz,
    yaw: nextYaw,
    pitch: nextPitch,
    roll: pose.roll,
    fov: clamp(pose.fov, 25, 110),
  };
}
