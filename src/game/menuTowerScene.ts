import * as THREE from 'three';
import { buildCharacterSkinnedRig, type CharacterRigHandles } from './characterRig';
import type { MenuParallaxVec } from './menuParallax';
import { applyPs2VertexJitter, type Ps2ShaderUniforms } from './textures';

export interface MenuTowerSpec {
  readonly name: 'MENU_TOWER';
  readonly city: string;
  readonly rooftopElevationM: number;
  readonly rooftopHalfSizeM: number;
  readonly transitionDurationSec: number;
  readonly titleFovDeg: number;
  readonly menuFovDeg: number;
}

export const MENU_TOWER: MenuTowerSpec = {
  name: 'MENU_TOWER',
  city: 'San Heredio',
  rooftopElevationM: 120,
  rooftopHalfSizeM: 6.2,
  transitionDurationSec: 1.2,
  titleFovDeg: 48,
  menuFovDeg: 44,
};

export type TopLevelMenuItemId = 'campaign' | 'multiplayer' | 'settings' | 'extras';

export const MAIN_MENU_ITEMS: ReadonlyArray<{
  id: TopLevelMenuItemId;
  label: string;
}> = [
  { id: 'campaign', label: 'CAMPAIGN' },
  { id: 'multiplayer', label: 'MULTIPLAYER' },
  { id: 'settings', label: 'SETTINGS' },
  { id: 'extras', label: 'EXTRAS' },
];

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface MenuCameraPose {
  position: Vec3Like;
  target: Vec3Like;
  fov: number;
  roll: number;
}

// Elias stands right near the rooftop corner edge (+X / +Z corner of the deck)
const ELIAS_ROOF_POS = { x: 2.35, z: 2.55 };

// Title Screen view looks cleanly across Elias near the edge & crimson sunset skyline
const TITLE_CAM_OFFSET: Vec3Like = { x: 2.95, y: 2.35, z: -3.55 };
const TITLE_TARGET_OFFSET: Vec3Like = { x: -0.25, y: 1.15, z: 0.35 };

// Cinematic close-up portrait lens (~44 deg vertical FOV, ~1.82m from upper chest/head)
// Frames Elias close-up from mid-thigh/waist to above his head with the rooftop corner & city drop right behind his shoulders.
const MENU_CAM_OFFSET: Vec3Like = { x: -0.58, y: 2.02, z: -1.48 };
const MENU_TARGET_OFFSET: Vec3Like = { x: 0.04, y: 1.32, z: 0.08 };

// Subtle per-selection camera nudges (calm, never dizzy)
const SELECTION_NUDGES: ReadonlyArray<{
  dx: number;
  dy: number;
  dz: number;
  tx: number;
  ty: number;
  roll: number;
}> = [
  { dx: 0.0, dy: 0.0, dz: 0.0, tx: 0.0, ty: 0.0, roll: 0.0 },
  { dx: 0.09, dy: -0.03, dz: -0.05, tx: 0.025, ty: -0.015, roll: -0.005 },
  { dx: -0.08, dy: 0.04, dz: 0.04, tx: -0.025, ty: 0.015, roll: 0.005 },
  { dx: 0.06, dy: 0.025, dz: 0.07, tx: 0.02, ty: -0.015, roll: -0.004 },
];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function stepMenuSelectionIndex(
  currentIndex: number,
  delta: number,
  totalItems = MAIN_MENU_ITEMS.length,
): number {
  if (totalItems <= 0) return 0;
  return (((currentIndex + delta) % totalItems) + totalItems) % totalItems;
}

export function evaluateMenuCameraPose(
  transitionProgress: number,
  selectedIndex: number,
  elapsedSec: number,
  rooftopY = MENU_TOWER.rooftopElevationM,
  parallax: MenuParallaxVec = { x: 0, y: 0 },
): MenuCameraPose {
  const blend = easeInOutCubic(transitionProgress);
  const clampedIdx = Math.max(
    0,
    Math.min(SELECTION_NUDGES.length - 1, Math.round(selectedIndex)),
  );
  const nudge = SELECTION_NUDGES[clampedIdx] ?? SELECTION_NUDGES[0];

  const px = Math.max(-1, Math.min(1, parallax.x));
  const py = Math.max(-1, Math.min(1, parallax.y));

  // Slow, subtle ambient camera breathing + AR spatial parallax orbit
  const driftX = Math.sin(elapsedSec * 0.34) * 0.018;
  const driftY = Math.cos(elapsedSec * 0.25) * 0.014;
  const driftZ = Math.sin(elapsedSec * 0.21 + 1.1) * 0.016;

  const paraCamX = px * (0.24 + 0.08 * blend);
  const paraCamY = -py * (0.16 + 0.05 * blend);
  const paraCamZ = -px * 0.07;
  const paraTgtX = px * 0.055;
  const paraTgtY = py * 0.04;

  const titlePosX = ELIAS_ROOF_POS.x + TITLE_CAM_OFFSET.x + driftX * 1.2 + paraCamX;
  const titlePosY = rooftopY + TITLE_CAM_OFFSET.y + driftY + paraCamY;
  const titlePosZ = ELIAS_ROOF_POS.z + TITLE_CAM_OFFSET.z + driftZ * 1.2 + paraCamZ;

  const menuPosX = ELIAS_ROOF_POS.x + MENU_CAM_OFFSET.x + nudge.dx + driftX + paraCamX;
  const menuPosY = rooftopY + MENU_CAM_OFFSET.y + nudge.dy + driftY + paraCamY;
  const menuPosZ = ELIAS_ROOF_POS.z + MENU_CAM_OFFSET.z + nudge.dz + driftZ + paraCamZ;

  const titleTgtX = ELIAS_ROOF_POS.x + TITLE_TARGET_OFFSET.x + paraTgtX;
  const titleTgtY = rooftopY + TITLE_TARGET_OFFSET.y + paraTgtY;
  const titleTgtZ = ELIAS_ROOF_POS.z + TITLE_TARGET_OFFSET.z;

  const menuTgtX = ELIAS_ROOF_POS.x + MENU_TARGET_OFFSET.x + nudge.tx + paraTgtX;
  const menuTgtY = rooftopY + MENU_TARGET_OFFSET.y + nudge.ty + paraTgtY;
  const menuTgtZ = ELIAS_ROOF_POS.z + MENU_TARGET_OFFSET.z;

  return {
    position: {
      x: lerpNum(titlePosX, menuPosX, blend),
      y: lerpNum(titlePosY, menuPosY, blend),
      z: lerpNum(titlePosZ, menuPosZ, blend),
    },
    target: {
      x: lerpNum(titleTgtX, menuTgtX, blend),
      y: lerpNum(titleTgtY, menuTgtY, blend),
      z: lerpNum(titleTgtZ, menuTgtZ, blend),
    },
    fov: lerpNum(MENU_TOWER.titleFovDeg, MENU_TOWER.menuFovDeg, blend),
    roll:
      nudge.roll * blend +
      Math.sin(elapsedSec * 0.24) * 0.002 * blend +
      px * 0.012 * blend,
  };
}

function makeSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createPs2CanvasTex(
  size: number,
  drawFn: (ctx: CanvasRenderingContext2D, s: number, rand: () => number) => void,
  seed: number,
  repeatX: number,
  repeatY: number,
  maxAniso: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  drawFn(ctx, size, makeSeededRandom(seed));

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = Math.min(4, maxAniso);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftSmokeTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(138, 102, 114, 0.44)');
  grad.addColorStop(0.45, 'rgba(104, 76, 86, 0.20)');
  grad.addColorStop(1, 'rgba(72, 52, 62, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface MenuTowerSceneHandle {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  eliasRig: CharacterRigHandles;
  update: (
    dt: number,
    elapsed: number,
    isMenuScreen: boolean,
    selectedIndex: number,
    viewportWidth: number,
    viewportHeight: number,
    parallax?: MenuParallaxVec,
  ) => void;
  resetTransition: (startAtMenu: boolean) => void;
  dispose: () => void;
}

export function buildMenuTowerScene(
  renderer: THREE.WebGLRenderer,
  ps2Uniforms: Ps2ShaderUniforms,
  isSoftwareGl: boolean,
): MenuTowerSceneHandle {
  const roofY = MENU_TOWER.rooftopElevationM;
  const half = MENU_TOWER.rooftopHalfSizeM;
  const deckCenterX = -2.7;
  const deckCenterZ = -2.6;
  const edgeEastX = deckCenterX + half; // +3.5m (just 1.55m east of Elias!)
  const edgeNorthZ = deckCenterZ + half; // +3.6m (just 1.45m north/behind Elias!)

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const scene = new THREE.Scene();
  // Atmospheric dusk-crimson haze complementing the Crimson Pink theme while staying moody
  const fogColor = 0x4c2e38;
  scene.background = new THREE.Color(fogColor);
  scene.fog = new THREE.FogExp2(fogColor, 0.0042);

  const camera = new THREE.PerspectiveCamera(
    MENU_TOWER.titleFovDeg,
    16 / 9,
    0.10,
    560,
  );
  scene.add(camera);

  // === REALISTIC LOW SUNSET / CRIMSON-ROSE DUSK SKY & DRIFTING CLOUDS ===
  const sunDir = new THREE.Vector3(0.46, 0.125, 0.875).normalize();
  const skyUniforms = {
    uSunDir: { value: sunDir.clone() },
    uTime: { value: 0 },
  };
  const skyMat = track(
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        uniform float uTime;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm2(vec2 p) {
          float sum = 0.0;
          float amp = 0.54;
          for (int i = 0; i < 4; i++) {
            sum += amp * noise2(p);
            p = p * 2.07 + vec2(7.3, -4.1);
            amp *= 0.48;
          }
          return sum;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float elev = clamp(dir.y, -0.5, 1.0);

          vec3 zenith = vec3(0.11, 0.10, 0.19);
          vec3 midSky = vec3(0.34, 0.19, 0.28);
          vec3 horizon = vec3(0.74, 0.30, 0.36);
          vec3 abyss = vec3(0.20, 0.12, 0.16);

          vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.28, max(0.0, elev)));
          col = mix(col, zenith, smoothstep(0.18, 0.85, max(0.0, elev)));
          if (elev < 0.0) {
            col = mix(horizon * 0.62, abyss, smoothstep(0.0, -0.36, elev));
          }

          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += vec3(0.96, 0.42, 0.36) * pow(sunDot, 7.0) * 0.46;
          col += vec3(1.0, 0.68, 0.58) * pow(sunDot, 64.0) * 0.50;
          col += vec3(1.0, 0.88, 0.82) * smoothstep(0.9985, 0.9995, sunDot) * 1.05;

          float bandGlow = exp(-abs(elev + 0.03) * 10.0);
          col += vec3(0.46, 0.16, 0.22) * bandGlow * 0.38;

          if (dir.y > 0.015) {
            vec2 cloudUv = (dir.xz / (dir.y + 0.16)) * 0.82;
            vec2 wind = vec2(uTime * 0.012, uTime * 0.006);
            float nMain = fbm2(cloudUv + wind);
            float nDetail = fbm2(cloudUv * 2.2 - wind * 1.4 + vec2(3.4, 9.1));
            float density = smoothstep(0.44, 0.76, nMain * 0.76 + nDetail * 0.24);
            float horizonMask = smoothstep(0.015, 0.18, dir.y);

            vec3 cloudDark = vec3(0.19, 0.14, 0.21);
            vec3 cloudLit = mix(vec3(0.76, 0.42, 0.48), vec3(0.98, 0.56, 0.48), pow(sunDot, 2.2));
            float litFactor = clamp(0.32 + sunDot * 0.75 - nDetail * 0.25, 0.0, 1.0);
            vec3 cloudCol = mix(cloudDark, cloudLit, litFactor);

            col = mix(col, cloudCol, density * horizonMask * 0.82);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  const skyDome = new THREE.Mesh(track(new THREE.SphereGeometry(420, 24, 16)), skyMat);
  skyDome.position.set(0, roofY, 0);
  skyDome.frustumCulled = false;
  skyDome.renderOrder = -20;
  scene.add(skyDome);

  // === LIGHTING (CRIMSON DUSK RIM + CRISP CINEMA PORTRAIT KEY) ===
  const hemiLight = new THREE.HemisphereLight(0x987ea8, 0x3b212a, 1.38);
  scene.add(hemiLight);

  const sunKey = new THREE.DirectionalLight(0xff7d7a, 2.85);
  sunKey.position.set(22, roofY + 14, 30);
  sunKey.target.position.set(ELIAS_ROOF_POS.x, roofY + 1.0, ELIAS_ROOF_POS.z);
  if (!isSoftwareGl) {
    sunKey.castShadow = true;
    sunKey.shadow.mapSize.set(1024, 1024);
    sunKey.shadow.camera.near = 2;
    sunKey.shadow.camera.far = 65;
    sunKey.shadow.camera.left = -10;
    sunKey.shadow.camera.right = 10;
    sunKey.shadow.camera.top = 10;
    sunKey.shadow.camera.bottom = -10;
    sunKey.shadow.bias = -0.0008;
  }
  scene.add(sunKey);
  scene.add(sunKey.target);

  // Soft warm-rose cinema front key so Elias's face, eyes, and jacket details pop clearly in close-up
  const faceFill = new THREE.DirectionalLight(0xffe6ee, 2.15);
  faceFill.position.set(ELIAS_ROOF_POS.x - 1.9, roofY + 3.1, ELIAS_ROOF_POS.z - 2.6);
  faceFill.target.position.set(ELIAS_ROOF_POS.x, roofY + 1.38, ELIAS_ROOF_POS.z);
  scene.add(faceFill);
  scene.add(faceFill.target);

  // === PS2 MATERIALS & CRACKED LIGHT-GREY TILE TEXTURE ===
  const tileTex = track(
    createPs2CanvasTex(
      256,
      (ctx, s, rand) => {
        ctx.fillStyle = '#909399';
        ctx.fillRect(0, 0, s, s);
        const grid = 4;
        const cell = s / grid;
        for (let gy = 0; gy < grid; gy++) {
          for (let gx = 0; gx < grid; gx++) {
            const shade = Math.floor(136 + rand() * 24);
            ctx.fillStyle = `rgb(${shade}, ${shade + 1}, ${shade + 3})`;
            ctx.fillRect(gx * cell + 2, gy * cell + 2, cell - 4, cell - 4);
            if (rand() > 0.60) {
              ctx.fillStyle = `rgba(74, 72, 78, ${0.12 + rand() * 0.14})`;
              ctx.fillRect(
                gx * cell + 6 + rand() * 20,
                gy * cell + 6 + rand() * 20,
                16 + rand() * 18,
                14 + rand() * 16,
              );
            }
          }
        }
        for (let i = 0; i < 1100; i++) {
          const v = Math.floor(88 + rand() * 74);
          ctx.fillStyle = `rgba(${v},${v},${v - 1},0.22)`;
          ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 2, 2);
        }
        ctx.strokeStyle = 'rgba(26, 28, 34, 0.88)';
        ctx.lineWidth = 2.5;
        for (let i = 0; i <= grid; i++) {
          const p = i * cell;
          ctx.beginPath();
          ctx.moveTo(p, 0);
          ctx.lineTo(p, s);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, p);
          ctx.lineTo(s, p);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(30, 30, 36, 0.68)';
        ctx.lineWidth = 1.4;
        for (const [sx, sy] of [
          [24, 18],
          [148, 88],
          [72, 204],
        ]) {
          let cx = sx;
          let cy = sy;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          for (let seg = 0; seg < 6; seg++) {
            cx += (rand() - 0.35) * 16;
            cy += (rand() - 0.35) * 16;
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }
      },
      7105,
      3.8,
      3.8,
      maxAniso,
    ),
  );

  const concreteTex = track(
    createPs2CanvasTex(
      64,
      (ctx, s, rand) => {
        ctx.fillStyle = '#5c6068';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 360; i++) {
          const v = Math.floor(60 + rand() * 44);
          ctx.fillStyle = `rgba(${v},${v},${v + 2},0.48)`;
          ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 2, 2);
        }
        ctx.strokeStyle = 'rgba(25, 27, 31, 0.55)';
        ctx.strokeRect(0.5, 0.5, s - 1, s - 1);
      },
      7102,
      3,
      3,
      maxAniso,
    ),
  );

  const rustTex = track(
    createPs2CanvasTex(
      64,
      (ctx, s, rand) => {
        ctx.fillStyle = '#683f2e';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 380; i++) {
          const r = Math.floor(76 + rand() * 75);
          const g = Math.floor(40 + rand() * 35);
          const b = Math.floor(24 + rand() * 24);
          ctx.fillStyle = `rgba(${r},${g},${b},0.62)`;
          ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 3, 2);
        }
      },
      7103,
      2,
      2,
      maxAniso,
    ),
  );

  const makeMat = (opts: THREE.MeshStandardMaterialParameters) => {
    const m = track(
      new THREE.MeshStandardMaterial({
        flatShading: true,
        ...opts,
      }),
    );
    applyPs2VertexJitter(m, ps2Uniforms);
    return m;
  };

  const tileMat = makeMat({
    color: 0xffffff,
    map: tileTex,
    roughness: 0.92,
    metalness: 0.04,
  });
  const concreteMat = makeMat({
    color: 0xc8c6c0,
    map: concreteTex,
    roughness: 0.94,
    metalness: 0.03,
  });
  const rustMat = makeMat({
    color: 0xffffff,
    map: rustTex,
    roughness: 0.78,
    metalness: 0.36,
  });
  const darkIronMat = makeMat({
    color: 0x333840,
    roughness: 0.72,
    metalness: 0.48,
  });
  const helipadMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc84b6b,
      transparent: true,
      opacity: 0.42,
      roughness: 0.95,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  applyPs2VertexJitter(helipadMat, ps2Uniforms);

  // === MENU_TOWER STRUCTURE (120m HIGH-RISE IN SAN HEREDIO) ===
  const towerGroup = new THREE.Group();
  towerGroup.name = MENU_TOWER.name;
  scene.add(towerGroup);

  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    castShadow = true,
    receiveShadow = true,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = !isSoftwareGl && castShadow;
    mesh.receiveShadow = receiveShadow;
    parent.add(mesh);
    return mesh;
  };

  // Main 120m tall concrete tower shaft dropping down to city street y = 0
  const shaftMat = makeMat({
    color: 0x343841,
    map: concreteTex,
    roughness: 0.96,
    metalness: 0.04,
  });
  addBox(
    towerGroup,
    half * 1.94,
    roofY - 0.65,
    half * 1.94,
    deckCenterX,
    (roofY - 0.65) * 0.5,
    deckCenterZ,
    shaftMat,
    false,
    false,
  );

  // Structural slab underneath tiles (top at roofY - 0.08 -> zero Z-fighting)
  const deckMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(half * 2, 0.54, half * 2)),
    concreteMat,
  );
  deckMesh.position.set(deckCenterX, roofY - 0.35, deckCenterZ);
  deckMesh.receiveShadow = true;
  towerGroup.add(deckMesh);

  // Cracked light-grey tile surface flush at y = roofY
  const topTileGeo = track(new THREE.PlaneGeometry(half * 2, half * 2, 16, 16));
  topTileGeo.rotateX(-Math.PI / 2);
  const topTileMesh = new THREE.Mesh(topTileGeo, tileMat);
  topTileMesh.position.set(deckCenterX, roofY, deckCenterZ);
  topTileMesh.receiveShadow = true;
  towerGroup.add(topTileMesh);

  // Faded helipad circle + H near rooftop center
  const padGroup = new THREE.Group();
  padGroup.position.set(-0.4, roofY + 0.025, 0.3);
  towerGroup.add(padGroup);

  const ringGeo = track(new THREE.RingGeometry(2.15, 2.40, 24));
  ringGeo.rotateX(-Math.PI / 2);
  padGroup.add(new THREE.Mesh(ringGeo, helipadMat));

  const hBarGeo = track(new THREE.PlaneGeometry(0.28, 1.65));
  hBarGeo.rotateX(-Math.PI / 2);
  const hMesh1 = new THREE.Mesh(hBarGeo, helipadMat);
  hMesh1.position.set(-0.55, 0.002, 0);
  padGroup.add(hMesh1);
  const hMesh2 = new THREE.Mesh(hBarGeo, helipadMat);
  hMesh2.position.set(0.55, 0.002, 0);
  padGroup.add(hMesh2);
  const hCrossGeo = track(new THREE.PlaneGeometry(1.10, 0.28));
  hCrossGeo.rotateX(-Math.PI / 2);
  const hMeshCross = new THREE.Mesh(hCrossGeo, helipadMat);
  hMeshCross.position.set(0, 0.002, 0);
  padGroup.add(hMeshCross);

  // Low concrete curb parapet on the two visible edges (+Z and +X) so the clean rooftop corner & drop-off read behind Elias
  const parapetH = 0.20;
  const parapetT = 0.28;
  addBox(
    towerGroup,
    half * 2,
    parapetH,
    parapetT,
    deckCenterX,
    roofY + parapetH * 0.5,
    edgeNorthZ - parapetT * 0.5,
    concreteMat,
  );
  addBox(
    towerGroup,
    parapetT,
    parapetH,
    half * 2 - parapetT,
    edgeEastX - parapetT * 0.5,
    roofY + parapetH * 0.5,
    deckCenterZ - parapetT * 0.5,
    concreteMat,
  );

  // Rusted railing along the left wing of +Z parapet & aft wing of +X parapet (with capped end posts, leaving the corner near Elias cleanly open)
  const railHeightAboveParapet = 0.44;
  const postY = roofY + parapetH + railHeightAboveParapet * 0.5;
  const northRailStart = deckCenterX - half + 0.35;
  const northRailEnd = edgeEastX - 4.7;
  for (let px = northRailStart; px < northRailEnd - 0.35; px += 1.8) {
    addBox(towerGroup, 0.055, railHeightAboveParapet, 0.055, px, postY, edgeNorthZ - parapetT * 0.5, rustMat);
  }
  addBox(towerGroup, 0.055, railHeightAboveParapet, 0.055, northRailEnd, postY, edgeNorthZ - parapetT * 0.5, rustMat);
  const northRailLen = Math.max(1.5, northRailEnd - northRailStart);
  const northRailMid = (northRailStart + northRailEnd) * 0.5;
  addBox(
    towerGroup,
    northRailLen,
    0.048,
    0.048,
    northRailMid,
    roofY + parapetH + railHeightAboveParapet,
    edgeNorthZ - parapetT * 0.5,
    rustMat,
  );

  const eastRailStart = deckCenterZ - half + 0.35;
  const eastRailEnd = edgeNorthZ - 4.8;
  for (let pz = eastRailStart; pz < eastRailEnd - 0.35; pz += 1.8) {
    addBox(towerGroup, 0.055, railHeightAboveParapet, 0.055, edgeEastX - parapetT * 0.5, postY, pz, rustMat);
  }
  addBox(towerGroup, 0.055, railHeightAboveParapet, 0.055, edgeEastX - parapetT * 0.5, postY, eastRailEnd, rustMat);
  const eastRailLen = Math.max(1.5, eastRailEnd - eastRailStart);
  const eastRailMid = (eastRailStart + eastRailEnd) * 0.5;
  addBox(
    towerGroup,
    0.048,
    0.048,
    eastRailLen,
    edgeEastX - parapetT * 0.5,
    roofY + parapetH + railHeightAboveParapet,
    eastRailMid,
    rustMat,
  );

  // Stairwell hut with broken ajar door (-X / -Z back-left corner)
  const hutGroup = new THREE.Group();
  hutGroup.position.set(deckCenterX - 3.6, roofY, deckCenterZ - 1.2);
  towerGroup.add(hutGroup);
  addBox(hutGroup, 2.5, 2.25, 2.8, 0, 1.125, 0, concreteMat);
  addBox(hutGroup, 2.8, 0.2, 3.1, 0, 2.35, 0, concreteMat);
  addBox(hutGroup, 0.14, 1.9, 0.88, 1.24, 0.95, 0.2, darkIronMat);
  const doorPivot = new THREE.Group();
  doorPivot.position.set(1.26, 0.02, 0.64);
  doorPivot.rotation.y = 0.64;
  doorPivot.rotation.z = -0.04;
  hutGroup.add(doorPivot);
  addBox(doorPivot, 0.06, 1.86, 0.86, 0, 0.93, -0.43, rustMat);

  // Water tank on steel legs (left-far corner)
  const tankGroup = new THREE.Group();
  tankGroup.position.set(deckCenterX - 3.4, roofY, edgeNorthZ - 1.9);
  towerGroup.add(tankGroup);
  for (const sx of [-0.75, 0.75]) {
    for (const sz of [-0.75, 0.75]) {
      addBox(tankGroup, 0.12, 1.55, 0.12, sx, 0.775, sz, darkIronMat);
    }
  }
  addBox(tankGroup, 1.85, 0.12, 1.85, 0, 1.6, 0, rustMat);
  const tankBarrel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.86, 0.86, 1.75, 12)),
    rustMat,
  );
  tankBarrel.position.set(0, 2.52, 0);
  tankBarrel.castShadow = !isSoftwareGl;
  tankBarrel.receiveShadow = true;
  tankGroup.add(tankBarrel);

  const tankCap = new THREE.Mesh(
    track(new THREE.ConeGeometry(0.96, 0.52, 12)),
    darkIronMat,
  );
  tankCap.position.set(0, 3.65, 0);
  tankCap.castShadow = !isSoftwareGl;
  tankGroup.add(tankCap);

  // Rusted antenna mast with dead slack cables (+Z edge wing, clearly visible in Title & skyline)
  const mastX = deckCenterX - 0.5;
  const mastZ = edgeNorthZ - 0.55;
  const mastGroup = new THREE.Group();
  mastGroup.position.set(mastX, roofY, mastZ);
  towerGroup.add(mastGroup);
  addBox(mastGroup, 0.52, 0.3, 0.52, 0, 0.15, 0, concreteMat);
  const mastPole = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.05, 0.1, 5.2, 8)),
    rustMat,
  );
  mastPole.position.set(0, 2.7, 0);
  mastPole.castShadow = !isSoftwareGl;
  mastGroup.add(mastPole);
  addBox(mastGroup, 1.1, 0.06, 0.06, 0, 4.3, 0, rustMat);
  addBox(mastGroup, 0.76, 0.05, 0.05, 0, 3.2, 0, rustMat);

  // Slack dead cables from antenna mast
  const cableMat = track(new THREE.LineBasicMaterial({ color: 0x1b1e23 }));
  const addSlackCable = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      const p = new THREE.Vector3().lerpVectors(a, b, t);
      p.y -= Math.sin(t * Math.PI) * sag;
      pts.push(p);
    }
    const geo = track(new THREE.BufferGeometry().setFromPoints(pts));
    towerGroup.add(new THREE.Line(geo, cableMat));
  };
  addSlackCable(
    new THREE.Vector3(mastX, roofY + 4.3, mastZ),
    new THREE.Vector3(deckCenterX - 3.4, roofY + 3.2, edgeNorthZ - 1.9),
    1.1,
  );
  addSlackCable(
    new THREE.Vector3(mastX, roofY + 3.2, mastZ),
    new THREE.Vector3(edgeEastX - 0.25, roofY + 0.45, deckCenterZ - 3.0),
    0.85,
  );

  // Scattered concrete rubble & rooftop debris (clear of Elias's close-up stance)
  const debrisGeo = track(new THREE.DodecahedronGeometry(0.14, 0));
  const debrisMat = makeMat({
    color: 0x6f6e6a,
    map: concreteTex,
    roughness: 0.96,
    metalness: 0.02,
  });
  const debrisList: Array<{ x: number; z: number; sx: number; sy: number; sz: number; ry: number }> = [];
  const rand = makeSeededRandom(9042);
  for (let i = 0; i < 32; i++) {
    const x = deckCenterX + (rand() - 0.5) * (half * 1.82);
    const z = deckCenterZ + (rand() - 0.5) * (half * 1.82);
    if (Math.hypot(x - ELIAS_ROOF_POS.x, z - ELIAS_ROOF_POS.z) < 1.6) continue;
    debrisList.push({
      x,
      z,
      sx: 0.55 + rand() * 1.15,
      sy: 0.35 + rand() * 0.65,
      sz: 0.55 + rand() * 1.15,
      ry: rand() * Math.PI * 2,
    });
  }
  const debrisInst = new THREE.InstancedMesh(debrisGeo, debrisMat, debrisList.length);
  const dummy = new THREE.Object3D();
  debrisList.forEach((d, i) => {
    dummy.position.set(d.x, roofY + 0.07 * d.sy, d.z);
    dummy.rotation.set(rand() * 0.5, d.ry, rand() * 0.5);
    dummy.scale.set(d.sx, d.sy, d.sz);
    dummy.updateMatrix();
    debrisInst.setMatrixAt(i, dummy.matrix);
  });
  debrisInst.instanceMatrix.needsUpdate = true;
  debrisInst.receiveShadow = true;
  towerGroup.add(debrisInst);

  // === RUINED SAN HEREDIO SKYLINE 120m BELOW ===
  const cityTowerMat = makeMat({
    color: 0x453e48,
    map: concreteTex,
    roughness: 0.94,
    metalness: 0.06,
  });
  const cityCount = 190;
  const cityGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const cityInst = new THREE.InstancedMesh(cityGeo, cityTowerMat, cityCount);
  const cityCol = new THREE.Color();

  const glowInstMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xff4070,
    }),
  );
  const glowGeo = track(new THREE.BoxGeometry(1.1, 0.9, 1.1));
  const glowCoords: Array<{ x: number; y: number; z: number }> = [];

  const smokeSpots: Array<{ x: number; y: number; z: number; seed: number }> = [];

  for (let i = 0; i < cityCount; i++) {
    const angle = (i / cityCount) * Math.PI * 2 + (rand() - 0.5) * 0.16;
    const ringDist = 14 + Math.pow(rand(), 0.72) * 165;
    const bx = deckCenterX + Math.cos(angle) * ringDist;
    const bz = deckCenterZ + Math.sin(angle) * ringDist;
    const bw = 5.5 + rand() * 11;
    const bd = 5.5 + rand() * 11;
    const bh = 32 + rand() * 77;

    dummy.position.set(bx, bh * 0.5, bz);
    dummy.rotation.set((rand() - 0.5) * 0.04, (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.04);
    dummy.scale.set(bw, bh, bd);
    dummy.updateMatrix();
    cityInst.setMatrixAt(i, dummy.matrix);

    const tone = 0.56 + rand() * 0.44;
    cityCol.setRGB(tone * 0.98, tone * 0.86, tone * 0.88);
    cityInst.setColorAt(i, cityCol);

    if (glowCoords.length < 38 && rand() > 0.72) {
      glowCoords.push({
        x: bx + (rand() - 0.5) * bw * 0.55,
        y: bh * (0.55 + rand() * 0.35),
        z: bz + (rand() - 0.5) * bd * 0.55,
      });
    }

    if (smokeSpots.length < 5 && ringDist > 26 && ringDist < 120 && rand() > 0.72) {
      smokeSpots.push({ x: bx, y: bh - 3, z: bz, seed: rand() * 10 });
    }
  }
  cityInst.instanceMatrix.needsUpdate = true;
  if (cityInst.instanceColor) cityInst.instanceColor.needsUpdate = true;
  scene.add(cityInst);

  if (glowCoords.length > 0) {
    const glowInst = new THREE.InstancedMesh(glowGeo, glowInstMat, glowCoords.length);
    glowCoords.forEach((g, idx) => {
      dummy.position.set(g.x, g.y, g.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      glowInst.setMatrixAt(idx, dummy.matrix);
    });
    glowInst.instanceMatrix.needsUpdate = true;
    scene.add(glowInst);
  }

  // Hazy street floor 120m down
  const groundMat = makeMat({
    color: 0x241b20,
    roughness: 1.0,
    metalness: 0.0,
  });
  const groundPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(540, 540)), groundMat);
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.position.y = 0;
  scene.add(groundPlane);

  // === THIN SOFT WISPY SMOKE COLUMNS ===
  const smokeTex = track(createSoftSmokeTexture());
  const smokeMat = track(
    new THREE.SpriteMaterial({
      map: smokeTex,
      color: 0x6b525c,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );
  const puffsPerColumn = 10;
  const smokeSprites: Array<{
    sprite: THREE.Sprite;
    spot: { x: number; y: number; z: number; seed: number };
    k: number;
  }> = [];
  for (const spot of smokeSpots) {
    for (let k = 0; k < puffsPerColumn; k++) {
      const sprite = new THREE.Sprite(smokeMat);
      scene.add(sprite);
      smokeSprites.push({ sprite, spot, k });
    }
  }

  // === WARM DRIFTING ROOFTOP DUST MOTES ===
  const dustCount = 52;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeeds = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3 + 0] = deckCenterX + (rand() - 0.5) * 10;
    dustPos[i * 3 + 1] = roofY + 0.2 + rand() * 3.2;
    dustPos[i * 3 + 2] = deckCenterZ + (rand() - 0.5) * 10;
    dustSeeds[i] = rand() * Math.PI * 2;
  }
  const dustGeo = track(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = track(
    new THREE.PointsMaterial({
      color: 0xffb3c8,
      size: 0.04,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // === ELIAS VEGA CHARACTER STANDING NEAR THE ROOFTOP EDGE ===
  const eliasRig = buildCharacterSkinnedRig({
    variant: 'elias',
    firstPerson: false,
  });
  if (eliasRig.skinnedMesh.material instanceof THREE.MeshStandardMaterial) {
    applyPs2VertexJitter(eliasRig.skinnedMesh.material, ps2Uniforms);
  }
  track({ dispose: () => eliasRig.dispose() });
  eliasRig.root.position.set(ELIAS_ROOF_POS.x, roofY, ELIAS_ROOF_POS.z);
  // Subtle 3/4 body turn (matching sketch) while head turns & tilts up into the close-up overhead camera
  const camYaw = Math.atan2(-MENU_CAM_OFFSET.x, -MENU_CAM_OFFSET.z);
  eliasRig.root.rotation.y = camYaw - 0.34;
  eliasRig.skinnedMesh.castShadow = !isSoftwareGl;
  eliasRig.skinnedMesh.receiveShadow = true;
  scene.add(eliasRig.root);

  let transitionTimer = 0;
  let wasMenuScreen = false;
  let smoothedSelectedIdx = 0;

  const updateEliasPose = (elapsed: number) => {
    const b = eliasRig.bones;
    const breath = Math.sin(elapsed * 1.45);
    const weightShift = Math.sin(elapsed * 0.52);
    const wind = Math.sin(elapsed * 2.15) * 0.5 + Math.sin(elapsed * 3.7) * 0.5;

    // Grounded weight-shifted stance near the rooftop edge
    b.hips.position.set(
      weightShift * 0.012,
      eliasRig.restPositions.hips[1] - 0.012 - Math.abs(weightShift) * 0.004,
      eliasRig.restPositions.hips[2],
    );
    b.hips.rotation.set(0.02, 0.08 + weightShift * 0.026, weightShift * 0.022);

    // Subtle breathing & calm wind ripple in torso
    b.spine.rotation.set(0.03 + breath * 0.012, 0.07, -weightShift * 0.015);
    b.chest.rotation.set(0.05 + breath * 0.022 + wind * 0.008, 0.10, wind * 0.01);
    b.chest.scale.set(1 + breath * 0.012, 1, 1 + breath * 0.016);

    // Neck & head turn cleanly toward camera & tilt gently upward into the cinematic lens
    b.neck.rotation.set(0.18 - breath * 0.006, 0.12, -weightShift * 0.01);
    b.head.rotation.set(0.24 + breath * 0.006, 0.16, wind * 0.006);

    // Arms hanging relaxed at his sides with slight natural wind sway
    b.leftShoulder.rotation.set(0, 0, -0.04 + breath * 0.01);
    b.leftUpperArm.rotation.set(0.04 + wind * 0.014, 0.05, -0.11 - wind * 0.016);
    b.leftForearm.rotation.set(0.18, 0, 0.03);
    b.leftHand.rotation.set(0.04, 0, -0.04);

    b.rightShoulder.rotation.set(0, 0, 0.04 - breath * 0.01);
    b.rightUpperArm.rotation.set(-0.02 - wind * 0.012, -0.05, 0.11 + wind * 0.016);
    b.rightForearm.rotation.set(0.15, 0, -0.03);
    b.rightHand.rotation.set(0.04, 0, 0.04);

    // Asymmetric relaxed stance matching the sketch: left foot slightly forward, right slightly stepped back
    b.leftThigh.rotation.set(0.12, 0.06, -0.04 - weightShift * 0.01);
    b.leftShin.rotation.set(-0.14, 0, 0);
    b.leftFoot.rotation.set(0.04, 0, 0.03);

    b.rightThigh.rotation.set(-0.16, -0.10, 0.06 - weightShift * 0.01);
    b.rightShin.rotation.set(0.24, 0, 0);
    b.rightFoot.rotation.set(-0.08, 0, -0.04);

    eliasRig.root.updateMatrixWorld(true);
  };

  const resetTransition = (startAtMenu: boolean) => {
    wasMenuScreen = startAtMenu;
    transitionTimer = startAtMenu ? MENU_TOWER.transitionDurationSec : 0;
  };

  const update: MenuTowerSceneHandle['update'] = (
    dt,
    elapsed,
    isMenuScreen,
    selectedIndex,
    viewportWidth,
    viewportHeight,
    parallax = { x: 0, y: 0 },
  ) => {
    skyUniforms.uTime.value = elapsed;

    if (isMenuScreen) {
      if (!wasMenuScreen) {
        wasMenuScreen = true;
      }
      transitionTimer = Math.min(
        MENU_TOWER.transitionDurationSec,
        transitionTimer + dt,
      );
    } else {
      wasMenuScreen = false;
      transitionTimer = Math.max(0, transitionTimer - dt * 2.0);
    }

    const progress = transitionTimer / MENU_TOWER.transitionDurationSec;
    smoothedSelectedIdx = THREE.MathUtils.damp(
      smoothedSelectedIdx,
      selectedIndex,
      4.5,
      dt,
    );

    const camPose = evaluateMenuCameraPose(
      progress,
      smoothedSelectedIdx,
      elapsed,
      roofY,
      parallax,
    );

    camera.position.set(camPose.position.x, camPose.position.y, camPose.position.z);
    camera.lookAt(camPose.target.x, camPose.target.y, camPose.target.z);
    camera.rotation.z += camPose.roll;

    const safeW = Math.max(1, viewportWidth);
    const safeH = Math.max(1, viewportHeight);
    const aspect = safeW / safeH;
    camera.aspect = aspect;

    // Keep cinema close-up tight on wide screens while giving narrow portrait phones gentle shoulder headroom
    const ease = easeInOutCubic(progress);
    const portraitPad = aspect < 0.78 ? Math.min(8, (0.78 - aspect) * 24) * ease : 0;
    const ultraWideTighten = aspect > 2.1 ? -Math.min(4, (aspect - 2.1) * 4) * ease : 0;
    camera.fov = camPose.fov + portraitPad + ultraWideTighten;

    // Shift optical center so Elias + rooftop corner sit cleanly clear of the left menu on landscape & upper frame on portrait phones
    const shiftXRatio = aspect >= 1.0 ? (aspect > 2.0 ? 0.195 : 0.18) : 0.06;
    const shiftYRatio = aspect >= 1.0 ? (aspect > 2.0 ? 0.04 : 0.0) : -0.175;
    if (ease > 0.002) {
      camera.setViewOffset(
        safeW,
        safeH,
        -safeW * shiftXRatio * ease,
        -safeH * shiftYRatio * ease,
        safeW,
        safeH,
      );
    } else {
      camera.clearViewOffset();
    }
    camera.updateProjectionMatrix();

    // Update thin rising smoke columns
    for (const item of smokeSprites) {
      const cycle = ((elapsed * 0.08 + item.spot.seed + item.k / puffsPerColumn) % 1);
      const py = item.spot.y + cycle * 52;
      const drift = cycle * 15;
      const scale = 5.5 + cycle * 11;
      item.sprite.position.set(
        item.spot.x + drift * 0.65 + Math.sin(elapsed * 0.55 + item.k) * 1.1,
        py,
        item.spot.z + drift * 0.4,
      );
      item.sprite.scale.set(scale, scale * 1.35, 1);
    }

    // Drift rooftop dust motes gently
    const posAttr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < dustCount; i++) {
      const s = dustSeeds[i];
      let dx = posAttr.getX(i) + dt * 0.28;
      let dy = posAttr.getY(i) + Math.sin(elapsed * 1.1 + s) * dt * 0.07;
      let dz = posAttr.getZ(i) + dt * 0.12;
      if (dx > edgeEastX) dx = deckCenterX - half;
      if (dz > edgeNorthZ) dz = deckCenterZ - half;
      if (dy < roofY + 0.15) dy = roofY + 3.2;
      if (dy > roofY + 3.4) dy = roofY + 0.25;
      posAttr.setXYZ(i, dx, dy, dz);
    }
    posAttr.needsUpdate = true;

    updateEliasPose(elapsed);
  };

  updateEliasPose(0);

  return {
    scene,
    camera,
    eliasRig,
    update,
    resetTransition,
    dispose: () => {
      for (let i = disposables.length - 1; i >= 0; i--) {
        disposables[i].dispose();
      }
    },
  };
}
