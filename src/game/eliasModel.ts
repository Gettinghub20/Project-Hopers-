import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { StandardBoneName } from './characterClips';

/**
 * Exact 60-bone skeleton matching the external `eliasModel.ts` / `a_lowpoly` character rig
 * (1.82m athletic build, wolf-cut hair, wrist LED implant, and 30 articulated finger bones).
 *
 * When the external `eliasModel.ts` base64 GLB string or `/models/elias-ps2-rigged.glb` is
 * placed in the project, `loadEliasModel()` loads it onto this same 60-bone skeleton contract.
 */
export const ELIAS_60_BONE_NAMES = [
  // Core spine & head (11)
  'root',
  'pelvis',
  'spine_01',
  'spine_02',
  'spine_03',
  'neck',
  'head',
  'head_top',
  'jaw',
  'eye_l',
  'eye_r',
  // Left arm & wrist band + 15 fingers (20)
  'clavicle_l',
  'arm_l',
  'forearm_l',
  'hand_l',
  'wrist_led_l',
  'thumb_01_l',
  'thumb_02_l',
  'thumb_03_l',
  'index_01_l',
  'index_02_l',
  'index_03_l',
  'middle_01_l',
  'middle_02_l',
  'middle_03_l',
  'ring_01_l',
  'ring_02_l',
  'ring_03_l',
  'pinky_01_l',
  'pinky_02_l',
  'pinky_03_l',
  // Right arm + 15 fingers (19)
  'clavicle_r',
  'arm_r',
  'forearm_r',
  'hand_r',
  'thumb_01_r',
  'thumb_02_r',
  'thumb_03_r',
  'index_01_r',
  'index_02_r',
  'index_03_r',
  'middle_01_r',
  'middle_02_r',
  'middle_03_r',
  'ring_01_r',
  'ring_02_r',
  'ring_03_r',
  'pinky_01_r',
  'pinky_02_r',
  'pinky_03_r',
  // Left leg & foot (5)
  'thigh_l',
  'shin_l',
  'foot_l',
  'ball_l',
  'toe_l',
  // Right leg & foot (5)
  'thigh_r',
  'shin_r',
  'foot_r',
  'ball_r',
  'toe_r',
] as const;

export type Elias60BoneName = (typeof ELIAS_60_BONE_NAMES)[number];

/** Parent map for all 60 Elias bones (used by skeleton overlay, mirror, and hierarchy tools). */
export const ELIAS_60_BONE_PARENTS: Record<Elias60BoneName, Elias60BoneName | null> = {
  root: null,
  pelvis: 'root',
  spine_01: 'pelvis',
  spine_02: 'spine_01',
  spine_03: 'spine_02',
  neck: 'spine_03',
  head: 'neck',
  head_top: 'head',
  jaw: 'head',
  eye_l: 'head',
  eye_r: 'head',

  clavicle_l: 'spine_03',
  arm_l: 'clavicle_l',
  forearm_l: 'arm_l',
  hand_l: 'forearm_l',
  wrist_led_l: 'forearm_l',
  thumb_01_l: 'hand_l',
  thumb_02_l: 'thumb_01_l',
  thumb_03_l: 'thumb_02_l',
  index_01_l: 'hand_l',
  index_02_l: 'index_01_l',
  index_03_l: 'index_02_l',
  middle_01_l: 'hand_l',
  middle_02_l: 'middle_01_l',
  middle_03_l: 'middle_02_l',
  ring_01_l: 'hand_l',
  ring_02_l: 'ring_01_l',
  ring_03_l: 'ring_02_l',
  pinky_01_l: 'hand_l',
  pinky_02_l: 'pinky_01_l',
  pinky_03_l: 'pinky_02_l',

  clavicle_r: 'spine_03',
  arm_r: 'clavicle_r',
  forearm_r: 'arm_r',
  hand_r: 'forearm_r',
  thumb_01_r: 'hand_r',
  thumb_02_r: 'thumb_01_r',
  thumb_03_r: 'thumb_02_r',
  index_01_r: 'hand_r',
  index_02_r: 'index_01_r',
  index_03_r: 'index_02_r',
  middle_01_r: 'hand_r',
  middle_02_r: 'middle_01_r',
  middle_03_r: 'middle_02_r',
  ring_01_r: 'hand_r',
  ring_02_r: 'ring_01_r',
  ring_03_r: 'ring_02_r',
  pinky_01_r: 'hand_r',
  pinky_02_r: 'pinky_01_r',
  pinky_03_r: 'pinky_02_r',

  thigh_l: 'pelvis',
  shin_l: 'thigh_l',
  foot_l: 'shin_l',
  ball_l: 'foot_l',
  toe_l: 'ball_l',

  thigh_r: 'pelvis',
  shin_r: 'thigh_r',
  foot_r: 'shin_r',
  ball_r: 'foot_r',
  toe_r: 'ball_r',
};

/** Maps the 21 legacy/clip bone names cleanly onto the canonical 60-bone skeleton. */
export const STANDARD_TO_60_BONE: Record<StandardBoneName, Elias60BoneName> = {
  hips: 'pelvis',
  spine: 'spine_01',
  chest: 'spine_03',
  neck: 'neck',
  head: 'head',
  leftShoulder: 'clavicle_l',
  leftUpperArm: 'arm_l',
  leftForearm: 'forearm_l',
  leftHand: 'hand_l',
  rightShoulder: 'clavicle_r',
  rightUpperArm: 'arm_r',
  rightForearm: 'forearm_r',
  rightHand: 'hand_r',
  leftThigh: 'thigh_l',
  leftShin: 'shin_l',
  leftFoot: 'foot_l',
  leftToe: 'toe_l',
  rightThigh: 'thigh_r',
  rightShin: 'shin_r',
  rightFoot: 'foot_r',
  rightToe: 'toe_r',
};

export const BONE_60_TO_STANDARD: Partial<Record<Elias60BoneName, StandardBoneName>> = {
  pelvis: 'hips',
  spine_01: 'spine',
  spine_03: 'chest',
  neck: 'neck',
  head: 'head',
  clavicle_l: 'leftShoulder',
  arm_l: 'leftUpperArm',
  forearm_l: 'leftForearm',
  hand_l: 'leftHand',
  clavicle_r: 'rightShoulder',
  arm_r: 'rightUpperArm',
  forearm_r: 'rightForearm',
  hand_r: 'rightHand',
  thigh_l: 'leftThigh',
  shin_l: 'leftShin',
  foot_l: 'leftFoot',
  toe_l: 'leftToe',
  thigh_r: 'rightThigh',
  shin_r: 'rightShin',
  foot_r: 'rightFoot',
  toe_r: 'rightToe',
};

export const ELIAS_LEFT_FINGER_BONES: readonly Elias60BoneName[] = [
  'thumb_01_l',
  'thumb_02_l',
  'thumb_03_l',
  'index_01_l',
  'index_02_l',
  'index_03_l',
  'middle_01_l',
  'middle_02_l',
  'middle_03_l',
  'ring_01_l',
  'ring_02_l',
  'ring_03_l',
  'pinky_01_l',
  'pinky_02_l',
  'pinky_03_l',
];

export const ELIAS_RIGHT_FINGER_BONES: readonly Elias60BoneName[] = [
  'thumb_01_r',
  'thumb_02_r',
  'thumb_03_r',
  'index_01_r',
  'index_02_r',
  'index_03_r',
  'middle_01_r',
  'middle_02_r',
  'middle_03_r',
  'ring_01_r',
  'ring_02_r',
  'ring_03_r',
  'pinky_01_r',
  'pinky_02_r',
  'pinky_03_r',
];

/**
 * Optional drop-in base64-encoded GLB from external `eliasModel.ts` (`elias-ps2-rigged.glb`).
 * Left null until the external `eliasModel.ts` / `.glb` file is supplied; the game uses the
 * matching 60-bone PS2 Elias rig below and automatically upgrades to the GLB mesh when present.
 */
export const ELIAS_EMBEDDED_GLB_BASE64: string | null = null;
export const ELIAS_GLB_PUBLIC_URL = '/models/elias-ps2-rigged.glb';

const _worldQ = new THREE.Quaternion();
const _parentWorldQ = new THREE.Quaternion();
const _localAxis = new THREE.Vector3();
const _deltaQ = new THREE.Quaternion();

/**
 * Rotates a bone around a world-space axis using its parent's world quaternion,
 * matching the external README guideline for skeletons with rotated local bone axes
 * (safe replacement for `Object3D.rotateOnWorldAxis`).
 */
export function rotateBoneWorldAxis(
  bone: THREE.Bone,
  worldAxis: THREE.Vector3,
  angleRad: number,
): void {
  if (!bone.parent) {
    bone.quaternion.premultiply(_deltaQ.setFromAxisAngle(worldAxis, angleRad));
    return;
  }
  bone.parent.updateWorldMatrix(true, false);
  bone.parent.getWorldQuaternion(_parentWorldQ);
  _worldQ.copy(_parentWorldQ).invert();
  _localAxis.copy(worldAxis).normalize().applyQuaternion(_worldQ);
  _deltaQ.setFromAxisAngle(_localAxis, angleRad);
  bone.quaternion.premultiply(_deltaQ);
}

/**
 * Applies uniform curl (0 = relaxed open, 1 = closed fist) across all 15 finger bones on a side.
 */
export function applyFingerCurlToBones(
  bones60: Partial<Record<Elias60BoneName, THREE.Bone>>,
  side: 'l' | 'r',
  curl01: number,
  additive = false,
): void {
  const c = THREE.MathUtils.clamp(curl01, 0, 1);
  const s = side === 'l' ? 1 : -1;
  const fingerGroups: Array<[Elias60BoneName, Elias60BoneName, Elias60BoneName, boolean]> =
    side === 'l'
      ? [
          ['thumb_01_l', 'thumb_02_l', 'thumb_03_l', true],
          ['index_01_l', 'index_02_l', 'index_03_l', false],
          ['middle_01_l', 'middle_02_l', 'middle_03_l', false],
          ['ring_01_l', 'ring_02_l', 'ring_03_l', false],
          ['pinky_01_l', 'pinky_02_l', 'pinky_03_l', false],
        ]
      : [
          ['thumb_01_r', 'thumb_02_r', 'thumb_03_r', true],
          ['index_01_r', 'index_02_r', 'index_03_r', false],
          ['middle_01_r', 'middle_02_r', 'middle_03_r', false],
          ['ring_01_r', 'ring_02_r', 'ring_03_r', false],
          ['pinky_01_r', 'pinky_02_r', 'pinky_03_r', false],
        ];

  for (let fi = 0; fi < fingerGroups.length; fi++) {
    const [b1Name, b2Name, b3Name, isThumb] = fingerGroups[fi];
    const b1 = bones60[b1Name];
    const b2 = bones60[b2Name];
    const b3 = bones60[b3Name];
    const stagger = fi * 0.04;
    if (isThumb) {
      // Palm faces inward toward body (-side along X), so curling thumb inward rotates around Z (+s * angle)
      const rz = s * (0.14 + c * 0.68);
      const rx = 0.10 + c * 0.56;
      if (b1) {
        if (additive) {
          b1.rotation.z += rz;
          b1.rotation.x += rx;
        } else {
          b1.rotation.set(rx, 0, rz);
        }
      }
      if (b2) {
        const k2 = s * (0.10 + c * 0.64);
        if (additive) b2.rotation.z += k2;
        else b2.rotation.set(0.10 * c, 0, k2);
      }
      if (b3) {
        const k3 = s * (0.08 + c * 0.48);
        if (additive) b3.rotation.z += k3;
        else b3.rotation.set(0.08 * c, 0, k3);
      }
    } else {
      // Palm faces inward toward body (-side along X), so curling fingers inward rotates around Z (+s * angle)
      const flex1 = s * (0.12 + c * 1.28 + stagger * 0.6);
      const flex2 = s * (0.14 + c * 1.48 + stagger * 0.6);
      const flex3 = s * (0.10 + c * 1.18 + stagger * 0.6);
      if (b1) {
        if (additive) b1.rotation.z += flex1;
        else b1.rotation.set(0, 0, flex1);
      }
      if (b2) {
        if (additive) b2.rotation.z += flex2;
        else b2.rotation.set(0, 0, flex2);
      }
      if (b3) {
        if (additive) b3.rotation.z += flex3;
        else b3.rotation.set(0, 0, flex3);
      }
    }
  }
}

export interface Elias60SkeletonHandles {
  root: THREE.Group;
  bones60: Record<Elias60BoneName, THREE.Bone>;
  boneList60: THREE.Bone[];
  boneIndexMap60: Record<Elias60BoneName, number>;
  restPositions60: Record<Elias60BoneName, readonly [number, number, number]>;
  /** 21-bone alias view so existing clip & ragdoll systems share this single skeleton */
  bones: Record<StandardBoneName, THREE.Bone>;
  boneList: THREE.Bone[];
  boneIndexMap: Record<StandardBoneName, number>;
  restPositions: Record<StandardBoneName, readonly [number, number, number]>;
  skeleton: THREE.Skeleton;
  leftShoulderSocket: THREE.Object3D;
  rightShoulderSocket: THREE.Object3D;
  leftHandSocket: THREE.Object3D;
  rightHandSocket: THREE.Object3D;
  headSocket: THREE.Object3D;
  wristLedSocket: THREE.Object3D;
}

export interface Elias60SkeletonOptions {
  buildScaleX?: number;
  scale?: number;
}

/**
 * Builds the 1.82m canonical 60-bone skeleton with anatomical proportions matching the
 * sculpted PS2 rig (`-Z` forward, `+Y` up, `-X` left, `+X` right) so all 21-bone
 * animations, 60-bone poses, finger curls, eye look-at, and IK share one skeleton.
 */
export function createElias60Skeleton(
  options: Elias60SkeletonOptions | number = {},
): Elias60SkeletonHandles {
  const opts: Elias60SkeletonOptions =
    typeof options === 'number' ? { scale: options } : options;
  const scale = opts.scale ?? 1;
  const bx = opts.buildScaleX ?? 1.04;

  const root = new THREE.Group();
  root.name = 'ELIAS_60_ROOT';
  if (scale !== 1) root.scale.setScalar(scale);

  const restPositions60: Record<Elias60BoneName, readonly [number, number, number]> = {
    root: [0, 0, 0],
    pelvis: [0, 0.90, 0],
    spine_01: [0, 0.06, 0],
    spine_02: [0, 0.06, 0],
    spine_03: [0, 0.16, 0],
    neck: [0, 0.27, 0],
    head: [0, 0.09, -0.01],
    head_top: [0, 0.21, 0],
    jaw: [0, 0.02, -0.04],
    eye_l: [-0.032, 0.082, -0.088],
    eye_r: [0.032, 0.082, -0.088],

    clavicle_l: [-0.07 * bx, 0.21, 0],
    arm_l: [-0.13 * bx, -0.01, 0],
    forearm_l: [0, -0.25, 0],
    hand_l: [0, -0.23, 0],
    wrist_led_l: [0, -0.20, 0],
    thumb_01_l: [0.014, -0.022, -0.022],
    thumb_02_l: [0.008, -0.024, -0.016],
    thumb_03_l: [0.005, -0.020, -0.012],
    index_01_l: [-0.004, -0.082, -0.028],
    index_02_l: [0, -0.028, 0],
    index_03_l: [0, -0.020, 0],
    middle_01_l: [-0.002, -0.086, -0.010],
    middle_02_l: [0, -0.031, 0],
    middle_03_l: [0, -0.022, 0],
    ring_01_l: [0.001, -0.083, 0.010],
    ring_02_l: [0, -0.029, 0],
    ring_03_l: [0, -0.020, 0],
    pinky_01_l: [0.004, -0.077, 0.026],
    pinky_02_l: [0, -0.024, 0],
    pinky_03_l: [0, -0.018, 0],

    clavicle_r: [0.07 * bx, 0.21, 0],
    arm_r: [0.13 * bx, -0.01, 0],
    forearm_r: [0, -0.25, 0],
    hand_r: [0, -0.23, 0],
    thumb_01_r: [-0.014, -0.022, -0.022],
    thumb_02_r: [-0.008, -0.024, -0.016],
    thumb_03_r: [-0.005, -0.020, -0.012],
    index_01_r: [0.004, -0.082, -0.028],
    index_02_r: [0, -0.028, 0],
    index_03_r: [0, -0.020, 0],
    middle_01_r: [0.002, -0.086, -0.010],
    middle_02_r: [0, -0.031, 0],
    middle_03_r: [0, -0.022, 0],
    ring_01_r: [-0.001, -0.083, 0.010],
    ring_02_r: [0, -0.029, 0],
    ring_03_r: [0, -0.020, 0],
    pinky_01_r: [-0.004, -0.077, 0.026],
    pinky_02_r: [0, -0.024, 0],
    pinky_03_r: [0, -0.018, 0],

    thigh_l: [-0.10 * bx, -0.04, 0],
    shin_l: [0, -0.42, 0],
    foot_l: [0, -0.39, 0],
    ball_l: [0, -0.02, -0.05],
    toe_l: [0, -0.02, -0.05],

    thigh_r: [0.10 * bx, -0.04, 0],
    shin_r: [0, -0.42, 0],
    foot_r: [0, -0.39, 0],
    ball_r: [0, -0.02, -0.05],
    toe_r: [0, -0.02, -0.05],
  };

  const bones60 = {} as Record<Elias60BoneName, THREE.Bone>;
  const boneList60: THREE.Bone[] = [];
  const boneIndexMap60 = {} as Record<Elias60BoneName, number>;

  ELIAS_60_BONE_NAMES.forEach((name, idx) => {
    const bone = new THREE.Bone();
    bone.name = name;
    const p = restPositions60[name];
    bone.position.set(p[0], p[1], p[2]);
    bones60[name] = bone;
    boneList60.push(bone);
    boneIndexMap60[name] = idx;
  });

  for (const name of ELIAS_60_BONE_NAMES) {
    const parentName = ELIAS_60_BONE_PARENTS[name];
    if (parentName === null) {
      root.add(bones60[name]);
    } else {
      bones60[parentName].add(bones60[name]);
    }
  }

  const leftShoulderSocket = new THREE.Object3D();
  leftShoulderSocket.name = 'SOCKET_LEFT_SHOULDER';
  bones60.arm_l.add(leftShoulderSocket);

  const rightShoulderSocket = new THREE.Object3D();
  rightShoulderSocket.name = 'SOCKET_RIGHT_SHOULDER';
  bones60.arm_r.add(rightShoulderSocket);

  const leftHandSocket = new THREE.Object3D();
  leftHandSocket.name = 'SOCKET_LEFT_HAND';
  leftHandSocket.position.set(0, -0.08, -0.03);
  bones60.hand_l.add(leftHandSocket);

  const rightHandSocket = new THREE.Object3D();
  rightHandSocket.name = 'SOCKET_RIGHT_HAND';
  rightHandSocket.position.set(0, -0.08, -0.03);
  bones60.hand_r.add(rightHandSocket);

  const headSocket = new THREE.Object3D();
  headSocket.name = 'SOCKET_HEAD';
  headSocket.position.set(0, 0.1, 0);
  bones60.head.add(headSocket);

  const wristLedSocket = new THREE.Object3D();
  wristLedSocket.name = 'SOCKET_WRIST_LED_L';
  bones60.wrist_led_l.add(wristLedSocket);

  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneList60);

  // Build 21-bone alias dictionary & rest positions for existing clip/IK callers
  const bones = {} as Record<StandardBoneName, THREE.Bone>;
  const boneIndexMap = {} as Record<StandardBoneName, number>;
  const restPositions = {} as Record<StandardBoneName, readonly [number, number, number]>;
  (Object.keys(STANDARD_TO_60_BONE) as StandardBoneName[]).forEach((std) => {
    const b60 = STANDARD_TO_60_BONE[std];
    bones[std] = bones60[b60];
    boneIndexMap[std] = boneIndexMap60[b60];
    restPositions[std] = restPositions60[b60];
  });
  const boneList = (Object.keys(STANDARD_TO_60_BONE) as StandardBoneName[]).map(
    (k) => bones[k],
  );

  return {
    root,
    bones60,
    boneList60,
    boneIndexMap60,
    restPositions60,
    bones,
    boneList,
    boneIndexMap,
    restPositions,
    skeleton,
    leftShoulderSocket,
    rightShoulderSocket,
    leftHandSocket,
    rightHandSocket,
    headSocket,
    wristLedSocket,
  };
}

export interface LoadedEliasGltfResult {
  source: 'embedded-glb' | 'public-glb';
  scene: THREE.Group;
  bones60: Partial<Record<Elias60BoneName, THREE.Bone>>;
  skinnedMeshes: THREE.SkinnedMesh[];
}

/**
 * Loads the external `elias-ps2-rigged.glb` if `ELIAS_EMBEDDED_GLB_BASE64` is supplied
 * or if `/models/elias-ps2-rigged.glb` is hosted under `public/models/`.
 * Returns `null` cleanly if neither external asset has been supplied yet.
 */
export async function loadEliasModel(): Promise<LoadedEliasGltfResult | null> {
  if (typeof window === 'undefined') return null;
  const loader = new GLTFLoader();

  const collect = (
    gltfScene: THREE.Group,
    source: 'embedded-glb' | 'public-glb',
  ): LoadedEliasGltfResult => {
    const bones60: Partial<Record<Elias60BoneName, THREE.Bone>> = {};
    const skinnedMeshes: THREE.SkinnedMesh[] = [];
    const gltfAliasMap: Record<string, Elias60BoneName> = {
      calf_l: 'shin_l',
      calf_r: 'shin_r',
      fingers_01_l: 'middle_01_l',
      fingers_02_l: 'middle_02_l',
      fingers_03_l: 'middle_03_l',
      fingers_01_r: 'middle_01_r',
      fingers_02_r: 'middle_02_r',
      fingers_03_r: 'middle_03_r',
    };
    gltfScene.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        const b = obj as THREE.Bone;
        if ((ELIAS_60_BONE_NAMES as readonly string[]).includes(b.name)) {
          bones60[b.name as Elias60BoneName] = b;
        } else if (b.name in gltfAliasMap) {
          bones60[gltfAliasMap[b.name]] = b;
        }
      }
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        const sm = obj as THREE.SkinnedMesh;
        sm.frustumCulled = false;
        skinnedMeshes.push(sm);
      }
    });
    return { source, scene: gltfScene, bones60, skinnedMeshes };
  };

  if (ELIAS_EMBEDDED_GLB_BASE64) {
    try {
      const bin = atob(ELIAS_EMBEDDED_GLB_BASE64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const gltf = await loader.parseAsync(bytes.buffer, '');
      return collect(gltf.scene, 'embedded-glb');
    } catch {
      // Fallback below
    }
  }

  try {
    const res = await fetch(ELIAS_GLB_PUBLIC_URL, { method: 'GET' });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('text/html')) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 64) return null;
    const magic = new DataView(buf).getUint32(0, true);
    if (magic !== 0x46546c67) return null;
    const gltf = await loader.parseAsync(buf, '');
    return collect(gltf.scene, 'public-glb');
  } catch {
    return null;
  }
}

const EXTRA_BONE_ALIASES: Record<string, Elias60BoneName> = {
  calf_l: 'shin_l',
  calf_r: 'shin_r',
  fingers_01_l: 'middle_01_l',
  fingers_02_l: 'middle_02_l',
  fingers_03_l: 'middle_03_l',
  fingers_01_r: 'middle_01_r',
  fingers_02_r: 'middle_02_r',
  fingers_03_r: 'middle_03_r',
};

/**
 * Resolves a bone key (either 60-bone name like `arm_l` or legacy 21-bone name like `leftUpperArm`)
 * to the corresponding live `THREE.Bone` on a rig.
 */
export function resolveRigBone(
  rig: {
    bones: Partial<Record<StandardBoneName, THREE.Bone>>;
    bones60?: Partial<Record<Elias60BoneName, THREE.Bone>>;
  },
  boneKey: string,
): THREE.Bone | null {
  const canonicalKey = EXTRA_BONE_ALIASES[boneKey] ?? boneKey;
  if (rig.bones60 && canonicalKey in rig.bones60) {
    return rig.bones60[canonicalKey as Elias60BoneName] ?? null;
  }
  if (canonicalKey in rig.bones) {
    return rig.bones[canonicalKey as StandardBoneName] ?? null;
  }
  const stdAlias = BONE_60_TO_STANDARD[canonicalKey as Elias60BoneName];
  if (stdAlias && rig.bones[stdAlias]) {
    return rig.bones[stdAlias] ?? null;
  }
  const b60Alias = STANDARD_TO_60_BONE[canonicalKey as StandardBoneName];
  if (b60Alias && rig.bones60?.[b60Alias]) {
    return rig.bones60[b60Alias] ?? null;
  }
  return null;
}
