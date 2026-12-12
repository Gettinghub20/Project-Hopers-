import * as THREE from 'three';
import type { StandardBoneName } from './characterClips';

export interface EliasStruggleOptions {
  isAct1?: boolean;
  hitRifleT?: number;
  hitShoveT?: number;
  doorwayHaulStartT?: number;
}

export interface EliasStruggleState {
  intensity: number;
  burstPhase: number;
  exhaustion: number;
  shoulderTwistY: number;
  torsoBuckX: number;
  torsoRollZ: number;
  breathHeave: number;
  legKickL: number;
  legKickR: number;
  headWhipX: number;
  headWhipY: number;
  headWhipZ: number;
  wristPullStrain: number;
  muffledShoutEnv: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep01 = (t: number) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};

/**
 * Computes time- and intensity-curved procedural struggle motion for bound/sacked Elias:
 * effort spikes every 2-3s (2.45s cycle) followed by brief exhausted collapse, stunned dips
 * immediately following guard hits (18.2s & 22.1s), and maximum frantic panic at the doorway haul.
 */
export function evaluateEliasStruggle(
  t: number,
  options: EliasStruggleOptions = {},
): EliasStruggleState {
  const isAct1 = options.isAct1 ?? true;
  if (!isAct1 || t < 0 || t >= 39.48) {
    return {
      intensity: 0,
      burstPhase: 0,
      exhaustion: 0,
      shoulderTwistY: 0,
      torsoBuckX: 0,
      torsoRollZ: 0,
      breathHeave: 0,
      legKickL: 0,
      legKickR: 0,
      headWhipX: 0,
      headWhipY: 0,
      headWhipZ: 0,
      wristPullStrain: 0,
      muffledShoutEnv: 0,
    };
  }

  const hitRifleT = options.hitRifleT ?? 18.2;
  const hitShoveT = options.hitShoveT ?? 22.1;
  const haulT = options.doorwayHaulStartT ?? 38.6;

  // Periodic 2.45s panic effort burst followed by a ~0.75s exhaustion collapse
  const period = 2.45;
  const cyc = ((t % period) + period) % period / period; // 0..1
  let burstPhase = 0;
  let exhaustion = 0;
  if (cyc < 0.68) {
    // Effort ramp up -> thrash plateau -> rapid drop
    const u = cyc / 0.68;
    burstPhase = smoothstep01(u / 0.22) * (1 - smoothstep01((u - 0.72) / 0.28));
  } else {
    // Exhausted slump & panting recovery
    const u = (cyc - 0.68) / 0.32;
    exhaustion = Math.sin(u * Math.PI);
  }

  // Narrative arc curve over flight
  let baseLevel = 0.35;
  if (t < 4.4) baseLevel = 0.28;
  else if (t < 9.3) baseLevel = 0.38 + 0.22 * smoothstep01((t - 4.4) / 4.9);
  else if (t < hitRifleT) baseLevel = 0.76;
  else if (t < hitRifleT + 1.35) baseLevel = 0.24; // stunned slump after rifle-butt ribs strike
  else if (t < hitShoveT) baseLevel = 0.82;
  else if (t < hitShoveT + 1.55) baseLevel = 0.22; // dazed after head shove
  else if (t < 36.8) baseLevel = 0.62;
  else if (t < haulT) baseLevel = 0.68 + 0.24 * smoothstep01((t - 36.8) / (haulT - 36.8));
  else baseLevel = 1.0; // full panic thrashing at open doorway

  const haulBoost = t >= haulT ? 1.0 : 0.0;
  const intensity = clamp01(
    baseLevel * (0.35 + 0.65 * Math.max(burstPhase, haulBoost)),
  );

  // Muffled shout windows through cloth sack during Elias dialogue lines
  const inWindow = (s: number, e: number) =>
    t >= s && t <= e
      ? smoothstep01((t - s) / 0.14) * (1 - smoothstep01((t - (e - 0.18)) / 0.18))
      : 0;
  const muffledShoutEnv = clamp01(
    Math.max(
      inWindow(9.3, 11.9),
      inWindow(15.5, 17.9),
      inWindow(20.2, 21.8),
      inWindow(38.7, 39.45),
    ),
  );

  // Heavy hyperventilating chest rise/fall (strictly rotational)
  const breathRate = 3.6 + baseLevel * 2.8 + exhaustion * 2.1;
  const breathHeave =
    Math.sin(t * breathRate) * (0.025 + baseLevel * 0.035 + exhaustion * 0.04);

  // Twisting shoulders & bucking torso against bench + wrist restraints
  const thrashRate = 10.5 + intensity * 5.0;
  const shoulderTwistY =
    intensity *
    (Math.sin(t * thrashRate) * 0.21 + Math.sin(t * 4.3) * 0.08);
  const torsoBuckX =
    -exhaustion * 0.18 +
    intensity * (Math.sin(t * 7.8 + 0.4) * 0.16 - 0.08) +
    muffledShoutEnv * Math.sin(t * 14.0) * 0.04;
  const torsoRollZ =
    intensity * (Math.sin(t * 9.1 + 1.1) * 0.14 + Math.cos(t * 5.2) * 0.05);

  // Feet / knees kicking and drumming against cabin deck & bench
  const legKickL =
    intensity *
    (Math.sin(t * 12.6) * 0.24 + Math.max(0, Math.sin(t * 5.4)) * 0.16);
  const legKickR =
    intensity *
    (Math.sin(t * 12.6 + 2.2) * 0.24 + Math.max(0, Math.cos(t * 5.4)) * 0.16);

  // Head whipping inside sack + muffled shout shakes
  const headWhipX =
    exhaustion * 0.22 +
    intensity * Math.sin(t * 11.4 + 0.7) * 0.24 -
    muffledShoutEnv * (0.14 + Math.abs(Math.sin(t * 12.0)) * 0.1);
  const headWhipY =
    intensity * Math.sin(t * 13.8) * 0.34 +
    muffledShoutEnv * Math.sin(t * 9.5) * 0.16;
  const headWhipZ = intensity * Math.cos(t * 10.2) * 0.2;

  // High-frequency tugging against behind-back zip tie
  const wristPullStrain = clamp01(
    intensity * (0.55 + 0.45 * Math.abs(Math.sin(t * 14.2))),
  );

  return {
    intensity,
    burstPhase,
    exhaustion,
    shoulderTwistY,
    torsoBuckX,
    torsoRollZ,
    breathHeave,
    legKickL,
    legKickR,
    headWhipX,
    headWhipY,
    headWhipZ,
    wristPullStrain,
    muffledShoutEnv,
  };
}

/**
 * Forces arms & wrists tightly behind Elias's lower spine (pelvis/spine_01),
 * or blends into the violent wrist-snap recoil when `handsFreeFrac` goes 0 -> 1.
 */
export function applyTiedHandsPose(
  bones: Partial<Record<StandardBoneName, THREE.Bone>>,
  handsFreeFrac = 0,
  wristPullStrain = 0,
  t = 0,
): void {
  const free = clamp01(handsFreeFrac);
  const pull = clamp01(wristPullStrain);
  const tug = Math.sin(t * 19.5) * 0.05 * pull;

  // Tied-behind-back coordinates verified against Elias 60-bone + 21-bone rigs
  const tiedLSh = [-0.14, -0.14, 0.0];
  const tiedRSh = [-0.14, 0.14, 0.0];
  const tiedLArm = [
    -0.66 - pull * 0.08 + tug,
    -0.96 + pull * 0.12,
    0.14 - pull * 0.04,
  ];
  const tiedLFore = [0.90 + pull * 0.12, 0.0, 0.0];
  const tiedLHand = [0.12, -0.25, 0.18 + pull * 0.1];

  const tiedRArm = [
    -0.66 - pull * 0.08 - tug,
    0.96 - pull * 0.12,
    -0.14 + pull * 0.04,
  ];
  const tiedRFore = [0.90 + pull * 0.12, 0.0, 0.0];
  const tiedRHand = [0.12, 0.25, -0.18 - pull * 0.1];

  // Snap-apart recoil target once zip tie snaps
  const freeLSh = [0.06, -0.02, 0.12];
  const freeRSh = [0.06, 0.02, -0.12];
  const freeLArm = [0.22, -0.18, -0.52];
  const freeLFore = [1.05, 0.0, 0.0];
  const freeLHand = [-0.1, 0.0, 0.1];

  const freeRArm = [0.22, 0.18, 0.52];
  const freeRFore = [1.05, 0.0, 0.0];
  const freeRHand = [-0.1, 0.0, -0.1];

  const lerp3 = (a: number[], b: number[], u: number): [number, number, number] => [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u,
  ];

  const lSh = lerp3(tiedLSh, freeLSh, free);
  const rSh = lerp3(tiedRSh, freeRSh, free);
  const lArm = lerp3(tiedLArm, freeLArm, free);
  const lFore = lerp3(tiedLFore, freeLFore, free);
  const lHand = lerp3(tiedLHand, freeLHand, free);
  const rArm = lerp3(tiedRArm, freeRArm, free);
  const rFore = lerp3(tiedRFore, freeRFore, free);
  const rHand = lerp3(tiedRHand, freeRHand, free);

  bones.leftShoulder?.rotation.set(lSh[0], lSh[1], lSh[2]);
  bones.rightShoulder?.rotation.set(rSh[0], rSh[1], rSh[2]);
  bones.leftUpperArm?.rotation.set(lArm[0], lArm[1], lArm[2]);
  bones.leftForearm?.rotation.set(lFore[0], lFore[1], lFore[2]);
  bones.leftHand?.rotation.set(lHand[0], lHand[1], lHand[2]);
  bones.rightUpperArm?.rotation.set(rArm[0], rArm[1], rArm[2]);
  bones.rightForearm?.rotation.set(rFore[0], rFore[1], rFore[2]);
  bones.rightHand?.rotation.set(rHand[0], rHand[1], rHand[2]);
}

export interface WristZipTieRig {
  group: THREE.Group;
  cuffL: THREE.Mesh;
  cuffR: THREE.Mesh;
  bridge: THREE.Mesh;
  ratchet: THREE.Mesh;
  disposables: { dispose: () => void }[];
}

export function buildWristZipTieProp(): WristZipTieRig {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x16191d,
    roughness: 0.42,
    metalness: 0.18,
    flatShading: true,
  });
  const ratchetMat = new THREE.MeshStandardMaterial({
    color: 0x262b32,
    roughness: 0.35,
    metalness: 0.28,
    flatShading: true,
  });

  const cuffGeo = new THREE.TorusGeometry(0.036, 0.008, 5, 10);
  const bridgeGeo = new THREE.BoxGeometry(1, 0.014, 0.012);
  const ratchetGeo = new THREE.BoxGeometry(0.022, 0.022, 0.024);

  const cuffL = new THREE.Mesh(cuffGeo, mat);
  const cuffR = new THREE.Mesh(cuffGeo, mat);
  const bridge = new THREE.Mesh(bridgeGeo, mat);
  const ratchet = new THREE.Mesh(ratchetGeo, ratchetMat);

  group.add(cuffL, cuffR, bridge, ratchet);
  return {
    group,
    cuffL,
    cuffR,
    bridge,
    ratchet,
    disposables: [mat, ratchetMat, cuffGeo, bridgeGeo, ratchetGeo],
  };
}

const _wPosL = new THREE.Vector3();
const _wPosR = new THREE.Vector3();
const _wMid = new THREE.Vector3();
const _wDir = new THREE.Vector3();
const _upTmp = new THREE.Vector3(1, 0, 0);

/**
 * Updates the zip-tie cuff loops & center ratchet strap dynamically between live L/R wrist bones
 * in parent space (root of Elias or world), visibly stretching and snapping when broken.
 */
export function updateWristZipTieProp(
  zipRig: WristZipTieRig,
  leftHand: THREE.Object3D,
  rightHand: THREE.Object3D,
  snapped: boolean,
): void {
  const parent = zipRig.group.parent;
  if (!parent) return;
  parent.updateMatrixWorld(true);
  leftHand.getWorldPosition(_wPosL);
  rightHand.getWorldPosition(_wPosR);
  parent.worldToLocal(_wPosL);
  parent.worldToLocal(_wPosR);

  // Offset slightly from hand bone base (which is at wrist) along cuff orientation
  _wMid.addVectors(_wPosL, _wPosR).multiplyScalar(0.5);
  _wDir.subVectors(_wPosR, _wPosL);
  const span = _wDir.length();

  zipRig.cuffL.position.copy(_wPosL);
  zipRig.cuffR.position.copy(_wPosR);
  zipRig.cuffL.rotation.set(Math.PI / 2, 0.35, 0);
  zipRig.cuffR.rotation.set(Math.PI / 2, -0.35, 0);

  if (snapped || span < 0.005) {
    zipRig.bridge.visible = false;
    zipRig.ratchet.position.copy(_wPosR);
    return;
  }

  zipRig.bridge.visible = true;
  zipRig.bridge.position.copy(_wMid);
  zipRig.bridge.scale.set(Math.max(0.03, span), 1, 1);
  if (span > 0.001) {
    _wDir.divideScalar(span);
    zipRig.bridge.quaternion.setFromUnitVectors(_upTmp, _wDir);
  }
  zipRig.ratchet.position.copy(_wMid);
  zipRig.ratchet.quaternion.copy(zipRig.bridge.quaternion);
}
