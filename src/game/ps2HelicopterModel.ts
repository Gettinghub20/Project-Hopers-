import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const PS2_HELICOPTER_MODEL_URL = './models/ps2-helicopter.glb';

export interface HeliPoint3 {
  x: number;
  y: number;
  z: number;
}

export interface HeliBoxBounds {
  min: [number, number, number];
  max: [number, number, number];
}

export interface HeliDoorOpeningAnchor extends HeliPoint3 {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  width: number;
  height: number;
}

export interface HeliAnchors {
  hullBox: HeliBoxBounds;
  nose: HeliPoint3;
  chin: HeliPoint3;
  doorOpening: HeliDoorOpeningAnchor;
  bellyFill: HeliPoint3;
  tail: HeliPoint3;
  navPort: HeliPoint3;
  navStarboard: HeliPoint3;
  tailStrobe: HeliPoint3;
  rotorHub: HeliPoint3;
  cabinFloorY: number;
  aftBench: HeliPoint3;
  cockpit: HeliPoint3;
}

export const DEFAULT_HELI_ANCHORS: HeliAnchors = {
  hullBox: {
    min: [-1.13, -1.24, -5.323],
    max: [1.138, 1.047, 7.716],
  },
  nose: { x: 0, y: -0.1, z: -5.323 },
  chin: { x: 0, y: -1.238, z: -4.34 },
  doorOpening: {
    x: 1.138,
    y: 0.069,
    z: -1.01,
    minX: 0.822,
    maxX: 1.138,
    minY: -0.809,
    maxY: 0.947,
    minZ: -1.647,
    maxZ: -0.373,
    width: 1.274,
    height: 1.756,
  },
  bellyFill: { x: 1.95, y: -2.25, z: -1.01 },
  tail: { x: 0, y: 0.1, z: 7.716 },
  navPort: { x: -2.74, y: 0.68, z: 7.73 },
  navStarboard: { x: 2.75, y: 0.68, z: 7.73 },
  tailStrobe: { x: 0, y: 1.44, z: 7.42 },
  rotorHub: { x: 0, y: 1.5, z: 0.82 },
  cabinFloorY: -0.95,
  aftBench: { x: 0, y: -0.95, z: -0.26 },
  cockpit: { x: -0.34, y: -0.9, z: -3.05 },
};

export const HELI_ANCHORS = DEFAULT_HELI_ANCHORS;

export interface Ps2HelicopterInstance {
  group: THREE.Group;
  model: THREE.Object3D;
  topRotor: THREE.Object3D | null;
  bottomRotor: THREE.Object3D | null;
  tailRotor: THREE.Object3D | null;
  rightDoor: THREE.Object3D | null;
  leftDoor: THREE.Object3D | null;
  rightDoorClosedPos: { x: number; y: number; z: number };
  anchors: HeliAnchors;
  disposables: { dispose: () => void }[];
}

const _boxTmp = new THREE.Box3();
const _hullBoxTmp = new THREE.Box3();
const _partBoxTmp = new THREE.Box3();

function measureNamedObjects(
  root: THREE.Object3D,
  nameMatcher: (name: string) => boolean,
  target: THREE.Box3,
): boolean {
  target.makeEmpty();
  root.traverse((obj) => {
    if (!obj.name || !nameMatcher(obj.name)) return;
    _partBoxTmp.setFromObject(obj);
    if (!_partBoxTmp.isEmpty()) {
      target.union(_partBoxTmp);
    }
  });
  return !target.isEmpty();
}

export function computeHeliAnchorsFromModel(
  root: THREE.Object3D,
  noseDirection: '-Z' | '+Z' = '-Z',
): HeliAnchors {
  root.updateMatrixWorld(true);
  const forwardSign = noseDirection === '+Z' ? 1 : -1;

  // Main fuselage bounds (Cube / hull body excluding wide rotor disks)
  const hasNamedHull = measureNamedObjects(
    root,
    (n) =>
      n === 'Cube' ||
      n.startsWith('Cube_e') ||
      n.startsWith('Cube_295') ||
      n.startsWith('Cube_3a8') ||
      n === 'hull',
    _hullBoxTmp,
  );
  if (!hasNamedHull) {
    _hullBoxTmp.makeEmpty();
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (/rotor/i.test(obj.name)) return;
      _partBoxTmp.setFromObject(obj);
      if (!_partBoxTmp.isEmpty()) _hullBoxTmp.union(_partBoxTmp);
    });
  }
  if (_hullBoxTmp.isEmpty()) {
    return {
      ...DEFAULT_HELI_ANCHORS,
      hullBox: {
        min: [...DEFAULT_HELI_ANCHORS.hullBox.min],
        max: [...DEFAULT_HELI_ANCHORS.hullBox.max],
      },
    };
  }

  const hullMin = _hullBoxTmp.min;
  const hullMax = _hullBoxTmp.max;
  const hullCenterX = (hullMin.x + hullMax.x) * 0.5;
  const hullCenterY = (hullMin.y + hullMax.y) * 0.5;

  const noseZ = forwardSign < 0 ? hullMin.z : hullMax.z;
  const tailZ = forwardSign < 0 ? hullMax.z : hullMin.z;

  // Chin searchlight under cockpit (Cylinder001 turret or forward canopy underside)
  let chin: HeliPoint3;
  if (
    measureNamedObjects(
      root,
      (n) => n === 'Cylinder001' || n === 'Cylinder.001' || /chin/i.test(n),
      _boxTmp,
    )
  ) {
    chin = {
      x: (_boxTmp.min.x + _boxTmp.max.x) * 0.5,
      y: _boxTmp.min.y,
      z: (_boxTmp.min.z + _boxTmp.max.z) * 0.5,
    };
  } else {
    chin = {
      x: hullCenterX,
      y: hullMin.y,
      z: noseZ - forwardSign * 0.98,
    };
  }

  // Starboard doorway from rightDoor mesh Box3
  let doorOpening: HeliDoorOpeningAnchor;
  if (
    measureNamedObjects(
      root,
      (n) => n === 'rightDoor' || n.startsWith('rightDoor_'),
      _boxTmp,
    )
  ) {
    const width = Math.max(0.6, _boxTmp.max.z - _boxTmp.min.z);
    const height = Math.max(0.8, _boxTmp.max.y - _boxTmp.min.y);
    doorOpening = {
      x: forwardSign < 0 ? _boxTmp.max.x : _boxTmp.min.x,
      y: (_boxTmp.min.y + _boxTmp.max.y) * 0.5,
      z: (_boxTmp.min.z + _boxTmp.max.z) * 0.5,
      minX: _boxTmp.min.x,
      maxX: _boxTmp.max.x,
      minY: _boxTmp.min.y,
      maxY: _boxTmp.max.y,
      minZ: _boxTmp.min.z,
      maxZ: _boxTmp.max.z,
      width,
      height,
    };
  } else {
    doorOpening = {
      ...DEFAULT_HELI_ANCHORS.doorOpening,
      x: forwardSign < 0 ? hullMax.x : hullMin.x,
      minX: hullMax.x - 0.3,
      maxX: hullMax.x,
    };
  }

  // Tail navigation lights & dorsal tail-fin strobe
  let navPort: HeliPoint3;
  if (measureNamedObjects(root, (n) => n === 'leftRudder' || n.startsWith('leftRudder_'), _boxTmp)) {
    navPort = {
      x: forwardSign < 0 ? _boxTmp.min.x - 0.03 : _boxTmp.max.x + 0.03,
      y: _boxTmp.max.y - 0.07,
      z: (_boxTmp.min.z + _boxTmp.max.z) * 0.5,
    };
  } else {
    navPort = {
      x: forwardSign < 0 ? hullMin.x - 0.15 : hullMax.x + 0.15,
      y: hullCenterY + 0.45,
      z: tailZ - forwardSign * 0.3,
    };
  }

  let navStarboard: HeliPoint3;
  if (measureNamedObjects(root, (n) => n === 'rightRudder' || n.startsWith('rightRudder_'), _boxTmp)) {
    navStarboard = {
      x: forwardSign < 0 ? _boxTmp.max.x + 0.03 : _boxTmp.min.x - 0.03,
      y: _boxTmp.max.y - 0.07,
      z: (_boxTmp.min.z + _boxTmp.max.z) * 0.5,
    };
  } else {
    navStarboard = {
      x: forwardSign < 0 ? hullMax.x + 0.15 : hullMin.x - 0.15,
      y: hullCenterY + 0.45,
      z: tailZ - forwardSign * 0.3,
    };
  }

  let tailStrobe: HeliPoint3;
  if (
    measureNamedObjects(
      root,
      (n) => n === 'Cube004' || n.startsWith('Cube004_') || n === 'tailFin',
      _boxTmp,
    )
  ) {
    tailStrobe = {
      x: (_boxTmp.min.x + _boxTmp.max.x) * 0.5,
      y: _boxTmp.max.y + 0.05,
      z: (_boxTmp.min.z + _boxTmp.max.z) * 0.5,
    };
  } else {
    tailStrobe = {
      x: hullCenterX,
      y: hullMax.y + 0.35,
      z: tailZ - forwardSign * 0.3,
    };
  }

  let rotorHub: HeliPoint3;
  if (
    measureNamedObjects(
      root,
      (n) => n === 'bottomRotor' || n.startsWith('bottomRotor_') || n === 'topRotor',
      _boxTmp,
    )
  ) {
    rotorHub = {
      x: (_boxTmp.min.x + _boxTmp.max.x) * 0.5,
      y: _boxTmp.min.y + 0.06,
      z: (_boxTmp.min.z + _boxTmp.max.z) * 0.5,
    };
  } else {
    rotorHub = {
      x: hullCenterX,
      y: hullMax.y + 0.45,
      z: 0,
    };
  }

  // Cabin floor & aft bench & cockpit from interior meshes when present
  const cabinFloorY = doorOpening.minY - 0.14;
  let aftBench: HeliPoint3;
  if (measureNamedObjects(root, (n) => n === 'Cube005', _boxTmp)) {
    aftBench = {
      x: hullCenterX,
      y: cabinFloorY,
      z: (_boxTmp.min.z + _boxTmp.max.z) * 0.5,
    };
  } else {
    aftBench = {
      x: hullCenterX,
      y: cabinFloorY,
      z: doorOpening.maxZ + 0.12,
    };
  }

  let cockpit: HeliPoint3;
  if (measureNamedObjects(root, (n) => n.startsWith('Cube_3a8'), _boxTmp)) {
    cockpit = {
      x: -0.34,
      y: cabinFloorY + 0.05,
      z: (_boxTmp.min.z + _boxTmp.max.z) * 0.5 + 0.55 * -forwardSign,
    };
  } else {
    cockpit = { ...DEFAULT_HELI_ANCHORS.cockpit };
  }

  const starboardSign = forwardSign < 0 ? 1 : -1;
  const bellyFill: HeliPoint3 = {
    x: doorOpening.x + starboardSign * 0.85,
    y: hullMin.y - 1.02,
    z: doorOpening.z,
  };

  return {
    hullBox: {
      min: [hullMin.x, hullMin.y, hullMin.z],
      max: [hullMax.x, hullMax.y, hullMax.z],
    },
    nose: { x: hullCenterX, y: hullCenterY, z: noseZ },
    chin,
    doorOpening,
    bellyFill,
    tail: { x: hullCenterX, y: hullCenterY + 0.2, z: tailZ },
    navPort,
    navStarboard,
    tailStrobe,
    rotorHub,
    cabinFloorY,
    aftBench,
    cockpit,
  };
}

let cachedAssetPromise: Promise<THREE.Group> | null = null;

function loadBinaryBuffer(url: string): Promise<ArrayBuffer> {
  if (typeof fetch === 'function') {
    return fetch(url)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to fetch ${url}: ${res.status}`);
        }
        return res.arrayBuffer();
      })
      .catch(() => loadBinaryBufferViaXhr(url));
  }
  return loadBinaryBufferViaXhr(url);
}

function loadBinaryBufferViaXhr(url: string): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    if (typeof XMLHttpRequest === 'undefined') {
      reject(new Error(`No binary loader available for ${url}`));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.responseType = 'arraybuffer';
    xhr.onload = () => {
      if ((xhr.status >= 200 && xhr.status < 300) || (xhr.status === 0 && xhr.response)) {
        resolve(xhr.response as ArrayBuffer);
      } else {
        reject(new Error(`XHR failed for ${url}: ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error(`XHR network error for ${url}`));
    xhr.send();
  });
}

function applyPs2LookToTexture(tex: THREE.Texture | null | undefined): void {
  if (!tex) return;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
}

function prepareTemplateMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = false;
    obj.receiveShadow = false;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat instanceof THREE.MeshStandardMaterial) {
        mat.flatShading = true;
        mat.roughness = Math.max(0.55, mat.roughness);
        applyPs2LookToTexture(mat.map);
        applyPs2LookToTexture(mat.emissiveMap);
        mat.needsUpdate = true;
      }
    }
  });
}

export function loadPs2HelicopterAsset(): Promise<THREE.Group> {
  if (cachedAssetPromise) {
    return cachedAssetPromise;
  }
  cachedAssetPromise = (async () => {
    const buffer = await loadBinaryBuffer(PS2_HELICOPTER_MODEL_URL);
    const loader = new GLTFLoader();
    const gltf = await loader.parseAsync(buffer, './models/');
    prepareTemplateMaterials(gltf.scene);
    return gltf.scene;
  })();
  return cachedAssetPromise;
}

export function createPs2HelicopterInstance(
  template: THREE.Group,
  options?: {
    noseDirection?: '-Z' | '+Z';
    scale?: number;
    offset?: { x: number; y: number; z: number };
  },
): Ps2HelicopterInstance {
  const noseDirection = options?.noseDirection ?? '-Z';
  const group = new THREE.Group();
  const model = template.clone(true);
  const disposables: { dispose: () => void }[] = [];

  model.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (Array.isArray(obj.material)) {
      obj.material = obj.material.map((m) => {
        const cloned = m.clone();
        disposables.push(cloned);
        return cloned;
      });
    } else if (obj.material) {
      const cloned = obj.material.clone();
      obj.material = cloned;
      disposables.push(cloned);
    }
  });

  // Source GLB nose points +X, tail points -X, starboard side door sits at +Z.
  model.rotation.y = noseDirection === '+Z' ? -Math.PI / 2 : Math.PI / 2;
  const off = options?.offset ?? { x: 0, y: 0, z: 0 };
  model.position.set(off.x, off.y, off.z);
  group.scale.setScalar(options?.scale ?? 1.0);
  group.add(model);

  const topRotor = model.getObjectByName('topRotor') ?? null;
  const bottomRotor = model.getObjectByName('bottomRotor') ?? null;
  const tailRotor = model.getObjectByName('tailRotor') ?? null;
  const rightDoor = model.getObjectByName('rightDoor') ?? null;
  const leftDoor = model.getObjectByName('leftDoor') ?? null;
  const rightDoorClosedPos = rightDoor
    ? { x: rightDoor.position.x, y: rightDoor.position.y, z: rightDoor.position.z }
    : { x: 0, y: 0, z: 0 };

  const anchors = computeHeliAnchorsFromModel(model, noseDirection);

  return {
    group,
    model,
    topRotor,
    bottomRotor,
    tailRotor,
    rightDoor,
    leftDoor,
    rightDoorClosedPos,
    anchors,
    disposables,
  };
}

export function stepPs2HelicopterRotors(
  instance: Pick<Ps2HelicopterInstance, 'topRotor' | 'bottomRotor' | 'tailRotor'>,
  dt: number,
  mainSpeed = 36,
  tailSpeed = 54,
): void {
  if (instance.topRotor) {
    instance.topRotor.rotation.y += dt * mainSpeed;
  }
  if (instance.bottomRotor) {
    instance.bottomRotor.rotation.y -= dt * mainSpeed * 1.05;
  }
  if (instance.tailRotor) {
    instance.tailRotor.rotation.z += dt * tailSpeed;
  }
}

export function applyPs2HelicopterDoorOpen(
  instance: Pick<Ps2HelicopterInstance, 'rightDoor' | 'rightDoorClosedPos'> & {
    anchors?: Pick<HeliAnchors, 'doorOpening'>;
  },
  doorOpen: number,
): void {
  if (!instance.rightDoor) return;
  const k = Math.max(0, Math.min(1, doorOpen));
  const slideDist = Math.max(1.12, (instance.anchors?.doorOpening.width ?? 1.274) * 0.92);
  // In source GLB local space (-Z nose rotation places local -X toward world +Z aft, local +Z toward world +X outward).
  instance.rightDoor.position.set(
    instance.rightDoorClosedPos.x - slideDist * k,
    instance.rightDoorClosedPos.y,
    instance.rightDoorClosedPos.z + 0.085 * k,
  );
}
