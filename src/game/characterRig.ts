import * as THREE from 'three';
import {
  STANDARD_BONE_NAMES,
  type StandardBoneName,
} from './characterClips';
import {
  createElias60Skeleton,
  type Elias60BoneName,
} from './eliasModel';

export const BASE_HUMANOID_BONES = STANDARD_BONE_NAMES;

export type CharacterVariant = 'elias' | 'escort' | 'pilot' | 'runner';

export interface CharacterSkeletonOptions {
  buildScaleX?: number;
  buildScaleZ?: number;
  scale?: number;
}

export interface CharacterSkeletonHandles {
  root: THREE.Group;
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
  bones60?: Record<Elias60BoneName, THREE.Bone>;
  restPositions60?: Record<Elias60BoneName, readonly [number, number, number]>;
  boneIndexMap60?: Record<Elias60BoneName, number>;
  wristLedSocket?: THREE.Object3D;
}

export interface CharacterRigBuildOptions {
  variant?: CharacterVariant;
  firstPerson?: boolean;
  scale?: number;
}

export interface CharacterRigHandles {
  root: THREE.Group;
  skinnedMesh: THREE.SkinnedMesh;
  skeleton: THREE.Skeleton;
  bones: Record<StandardBoneName, THREE.Bone>;
  restPositions: Record<StandardBoneName, readonly [number, number, number]>;
  bones60?: Record<Elias60BoneName, THREE.Bone>;
  restPositions60?: Record<Elias60BoneName, readonly [number, number, number]>;
  isElias60?: boolean;
  wristLedSocket?: THREE.Object3D;
  leftShoulderSocket: THREE.Object3D;
  rightShoulderSocket: THREE.Object3D;
  leftHandSocket: THREE.Object3D;
  rightHandSocket: THREE.Object3D;
  headSocket: THREE.Object3D;
  triangleCount: number;
  setFirstPerson: (fp: boolean) => void;
  setArmsHidden: (hidden: boolean) => void;
  dispose: () => void;
}

interface UvBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const ATLAS_SIZE = 512;

export const UV_ATLAS = {
  torsoFront: { x: 0, y: 0, w: 192, h: 224 },
  torsoBack: { x: 192, y: 0, w: 192, h: 224 },
  sleeve: { x: 384, y: 0, w: 128, h: 112 },
  skin: { x: 384, y: 112, w: 128, h: 112 },
  face: { x: 0, y: 224, w: 192, h: 192 },
  hair: { x: 192, y: 224, w: 128, h: 128 },
  denim: { x: 320, y: 224, w: 128, h: 192 },
  boot: { x: 448, y: 224, w: 64, h: 192 },
  hand: { x: 0, y: 416, w: 128, h: 96 },
} as const satisfies Record<string, UvBox>;

export interface CharacterPalette {
  jacket: number;
  jacketTrim: number;
  harness: number;
  trousers: number;
  pad: number;
  boot: number;
  sole: number;
  glove: number;
  skin: number;
  hair: number;
  buildScaleX: number;
  buildScaleZ: number;
}

export const CHARACTER_PALETTES: Record<CharacterVariant, CharacterPalette> = {
  elias: {
    jacket: 0x911d22,
    jacketTrim: 0x671014,
    harness: 0xe6ded2,
    trousers: 0x202736,
    pad: 0x15171d,
    boot: 0x16171c,
    sole: 0x24262c,
    glove: 0xbe8f75,
    skin: 0xc29379,
    hair: 0x291c15,
    buildScaleX: 1.04,
    buildScaleZ: 1.02,
  },
  escort: {
    jacket: 0x1d2329,
    jacketTrim: 0x2c343c,
    harness: 0x454e56,
    trousers: 0x1a1f24,
    pad: 0x101316,
    boot: 0x121518,
    sole: 0x2a2f36,
    glove: 0x14171c,
    skin: 0xa67c66,
    hair: 0x17181a,
    buildScaleX: 1.0,
    buildScaleZ: 1.0,
  },
  pilot: {
    jacket: 0x242e2a,
    jacketTrim: 0x32403a,
    harness: 0x5d6448,
    trousers: 0x202724,
    pad: 0x141818,
    boot: 0x141619,
    sole: 0x25282c,
    glove: 0x191d20,
    skin: 0xa9826c,
    hair: 0x221f1c,
    buildScaleX: 0.94,
    buildScaleZ: 0.94,
  },
  runner: {
    jacket: 0x363d46,
    jacketTrim: 0x4d5661,
    harness: 0xd9873c,
    trousers: 0x272d35,
    pad: 0x181b20,
    boot: 0x17191d,
    sole: 0xb06324,
    glove: 0x191c22,
    skin: 0xb0866e,
    hair: 0x1f1c1a,
    buildScaleX: 1.0,
    buildScaleZ: 1.0,
  },
};

function hexToRgbCss(hex: number, mult = 1): string {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 255) * mult)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 255) * mult)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 255) * mult)));
  return `rgb(${r},${g},${b})`;
}

function pxToUv(uNorm: number, vNormFromBottom: number, box: UvBox): [number, number] {
  const px = box.x + Math.max(0.012, Math.min(0.988, uNorm)) * box.w;
  const py = box.y + (1 - Math.max(0.012, Math.min(0.988, vNormFromBottom))) * box.h;
  return [px / ATLAS_SIZE, 1 - py / ATLAS_SIZE];
}

function drawSoftGrain(
  ctx: CanvasRenderingContext2D,
  box: UvBox,
  step: number,
  seedOffset: number,
  alpha = 0.025,
): void {
  for (let y = 0; y < box.h; y += step) {
    for (let x = 0; x < box.w; x += step) {
      const h = Math.sin((x + seedOffset) * 12.9898 + (y + seedOffset) * 78.233) * 43758.5453;
      const frac = h - Math.floor(h);
      ctx.fillStyle = frac > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 1.3})`;
      ctx.fillRect(box.x + x, box.y + y, step, step);
    }
  }
}

function drawSkullShirtGraphic(
  ctx: CanvasRenderingContext2D,
  box: UvBox,
  shirtHex: number,
): void {
  const cx = box.x + box.w * 0.5;
  const cy = box.y + box.h * 0.42;

  ctx.save();
  // Cranium dome
  ctx.fillStyle = '#ebe3d5';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 16, 33, 29, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sculpted cheekbones & brow taper
  ctx.beginPath();
  ctx.moveTo(cx - 28, cy - 10);
  ctx.lineTo(cx + 28, cy - 10);
  ctx.lineTo(cx + 24, cy + 12);
  ctx.lineTo(cx + 16, cy + 18);
  ctx.lineTo(cx + 15, cy + 36);
  ctx.lineTo(cx - 15, cy + 36);
  ctx.lineTo(cx - 16, cy + 18);
  ctx.lineTo(cx - 24, cy + 12);
  ctx.closePath();
  ctx.fill();

  // Soft painterly skull temple & cheekbone shading
  ctx.fillStyle = '#c4b9a8';
  ctx.beginPath();
  ctx.ellipse(cx - 23, cy - 10, 6, 12, 0.2, 0, Math.PI * 2);
  ctx.ellipse(cx + 23, cy - 10, 6, 12, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - 20, cy + 6, 8, 8);
  ctx.fillRect(cx + 12, cy + 6, 8, 8);

  // Dark crimson eye sockets
  ctx.fillStyle = hexToRgbCss(shirtHex, 0.30);
  ctx.beginPath();
  ctx.ellipse(cx - 13, cy - 6, 9.8, 8.2, -0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx + 13, cy - 6, 9.8, 8.2, 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Brow cleft shadow
  ctx.fillStyle = hexToRgbCss(shirtHex, 0.42);
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - 12);
  ctx.lineTo(cx + 6, cy - 12);
  ctx.lineTo(cx, cy - 5);
  ctx.closePath();
  ctx.fill();

  // Nasal cavity
  ctx.fillStyle = hexToRgbCss(shirtHex, 0.28);
  ctx.beginPath();
  ctx.moveTo(cx, cy + 1);
  ctx.lineTo(cx - 6.5, cy + 15);
  ctx.lineTo(cx - 1.5, cy + 16);
  ctx.lineTo(cx, cy + 12);
  ctx.lineTo(cx + 1.5, cy + 16);
  ctx.lineTo(cx + 6.5, cy + 15);
  ctx.closePath();
  ctx.fill();

  // Teeth grid & gum line
  ctx.fillRect(cx - 14, cy + 22, 28, 3);
  for (let tx = -12; tx <= 12; tx += 5.8) {
    ctx.fillRect(cx + tx - 1.2, cy + 20, 2.4, 15);
  }

  // Subtle vintage screen-print distress cracks
  ctx.strokeStyle = hexToRgbCss(shirtHex, 0.85);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy - 30);
  ctx.lineTo(cx - 14, cy - 22);
  ctx.lineTo(cx - 18, cy - 16);
  ctx.moveTo(cx + 16, cy - 35);
  ctx.lineTo(cx + 11, cy - 23);
  ctx.moveTo(cx + 22, cy + 4);
  ctx.lineTo(cx + 14, cy + 9);
  ctx.moveTo(cx - 8, cy + 31);
  ctx.lineTo(cx - 4, cy + 24);
  ctx.stroke();
  ctx.restore();
}

function createCharacterTextureAtlas(variant: CharacterVariant): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const pal = CHARACTER_PALETTES[variant];

  ctx.fillStyle = hexToRgbCss(pal.jacket);
  ctx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  // 1. Torso front (soft PS2 cloth folds & painted AO)
  const tf = UV_ATLAS.torsoFront;
  const gradFront = ctx.createLinearGradient(tf.x, tf.y, tf.x, tf.y + tf.h);
  gradFront.addColorStop(0, hexToRgbCss(pal.jacket, 1.06));
  gradFront.addColorStop(0.55, hexToRgbCss(pal.jacket, 0.94));
  gradFront.addColorStop(1, hexToRgbCss(pal.jacket, 0.72));
  ctx.fillStyle = gradFront;
  ctx.fillRect(tf.x, tf.y, tf.w, tf.h);

  // Collar trim & collarbone AO
  ctx.fillStyle = hexToRgbCss(pal.jacketTrim, 0.82);
  ctx.fillRect(tf.x, tf.y, tf.w, 16);
  const pecShade = ctx.createRadialGradient(
    tf.x + tf.w * 0.5,
    tf.y + 84,
    18,
    tf.x + tf.w * 0.5,
    tf.y + 84,
    88,
  );
  pecShade.addColorStop(0, 'rgba(255,220,210,0.06)');
  pecShade.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = pecShade;
  ctx.fillRect(tf.x, tf.y + 16, tf.w, tf.h - 16);

  // Diagonal cloth tension folds near lower ribs/hem
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(tf.x + 28, tf.y + 164);
  ctx.quadraticCurveTo(tf.x + 96, tf.y + 174, tf.x + 164, tf.y + 162);
  ctx.moveTo(tf.x + 42, tf.y + 194);
  ctx.quadraticCurveTo(tf.x + 96, tf.y + 202, tf.x + 150, tf.y + 192);
  ctx.stroke();
  drawSoftGrain(ctx, tf, 3, 11, 0.02);

  if (variant === 'elias') {
    drawSkullShirtGraphic(ctx, tf, pal.jacket);
  } else {
    ctx.fillStyle = hexToRgbCss(pal.pad);
    ctx.fillRect(tf.x + tf.w * 0.5 - 5, tf.y + 16, 10, tf.h - 16);
    ctx.fillStyle = hexToRgbCss(pal.harness);
    ctx.fillRect(tf.x + 40, tf.y + 12, 20, tf.h - 24);
    ctx.fillRect(tf.x + 132, tf.y + 12, 20, tf.h - 24);
    ctx.fillRect(tf.x + 36, tf.y + 116, 120, 24);
  }

  // 2. Torso back
  const tb = UV_ATLAS.torsoBack;
  const gradBack = ctx.createLinearGradient(tb.x, tb.y, tb.x, tb.y + tb.h);
  gradBack.addColorStop(0, hexToRgbCss(pal.jacket, 1.0));
  gradBack.addColorStop(1, hexToRgbCss(pal.jacket, 0.70));
  ctx.fillStyle = gradBack;
  ctx.fillRect(tb.x, tb.y, tb.w, tb.h);
  ctx.fillStyle = hexToRgbCss(pal.jacketTrim, 0.8);
  ctx.fillRect(tb.x, tb.y, tb.w, 16);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(tb.x + tb.w * 0.5 - 4, tb.y + 34, 8, 152);
  drawSoftGrain(ctx, tb, 3, 29, 0.02);

  // 3. Sleeves
  const sl = UV_ATLAS.sleeve;
  const slGrad = ctx.createLinearGradient(sl.x, sl.y, sl.x, sl.y + sl.h);
  slGrad.addColorStop(0, hexToRgbCss(pal.jacket, 1.02));
  slGrad.addColorStop(0.8, hexToRgbCss(pal.jacket, 0.88));
  slGrad.addColorStop(1, hexToRgbCss(pal.jacketTrim, 0.82));
  ctx.fillStyle = slGrad;
  ctx.fillRect(sl.x, sl.y, sl.w, sl.h);
  drawSoftGrain(ctx, sl, 3, 41, 0.018);

  // 4. Muscular arm / neck skin (soft painterly warmth + muscle contour)
  const sk = UV_ATLAS.skin;
  const skGrad = ctx.createLinearGradient(sk.x, sk.y, sk.x + sk.w, sk.y + sk.h);
  skGrad.addColorStop(0, hexToRgbCss(pal.skin, 1.04));
  skGrad.addColorStop(0.55, hexToRgbCss(pal.skin, 0.96));
  skGrad.addColorStop(1, hexToRgbCss(pal.skin, 0.86));
  ctx.fillStyle = skGrad;
  ctx.fillRect(sk.x, sk.y, sk.w, sk.h);
  const armTone = ctx.createRadialGradient(
    sk.x + sk.w * 0.45,
    sk.y + sk.h * 0.42,
    8,
    sk.x + sk.w * 0.5,
    sk.y + sk.h * 0.5,
    58,
  );
  armTone.addColorStop(0, 'rgba(255,220,196,0.08)');
  armTone.addColorStop(1, 'rgba(85,42,32,0.14)');
  ctx.fillStyle = armTone;
  ctx.fillRect(sk.x, sk.y, sk.w, sk.h);

  // 5. Expressive Painted PS2 Face
  const fc = UV_ATLAS.face;
  const fcGrad = ctx.createLinearGradient(fc.x, fc.y, fc.x, fc.y + fc.h);
  fcGrad.addColorStop(0, hexToRgbCss(pal.skin, 1.0));
  fcGrad.addColorStop(0.65, hexToRgbCss(pal.skin, 0.96));
  fcGrad.addColorStop(1, hexToRgbCss(pal.skin, 0.86));
  ctx.fillStyle = fcGrad;
  ctx.fillRect(fc.x, fc.y, fc.w, fc.h);

  // Soft cheek & temple shading
  ctx.fillStyle = 'rgba(70,38,28,0.15)';
  ctx.fillRect(fc.x, fc.y, 20, fc.h);
  ctx.fillRect(fc.x + fc.w - 20, fc.y, 20, fc.h);

  if (variant === 'escort') {
    ctx.fillStyle = '#182128';
    ctx.fillRect(fc.x, fc.y + 36, fc.w, 52);
    ctx.fillStyle = '#2f4b5a';
    ctx.fillRect(fc.x + 28, fc.y + 44, fc.w - 56, 32);
    ctx.fillStyle = '#121519';
    ctx.fillRect(fc.x, fc.y + 92, fc.w, fc.h - 92);
  } else {
    const fcx = fc.x + fc.w * 0.5;
    // Soft tired under-eye hollows (matching Elias arrest art)
    for (const ex of [-28, 28]) {
      const eyeHollow = ctx.createRadialGradient(
        fcx + ex,
        fc.y + 82,
        4,
        fcx + ex,
        fc.y + 82,
        24,
      );
      eyeHollow.addColorStop(0, 'rgba(68,36,32,0.36)');
      eyeHollow.addColorStop(1, 'rgba(68,36,32,0)');
      ctx.fillStyle = eyeHollow;
      ctx.fillRect(fcx + ex - 24, fc.y + 60, 48, 40);
    }

    // Painterly eyebrows (slightly furrowed)
    ctx.strokeStyle = hexToRgbCss(pal.hair, 0.92);
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(fcx - 42, fc.y + 62);
    ctx.lineTo(fcx - 14, fc.y + 67);
    ctx.moveTo(fcx + 42, fc.y + 62);
    ctx.lineTo(fcx + 14, fc.y + 67);
    ctx.stroke();

    // Detailed sclera, iris, pupil & upper eyelid shadow
    for (const ex of [-28, 28]) {
      ctx.fillStyle = '#ece6e0';
      ctx.beginPath();
      ctx.ellipse(fcx + ex, fc.y + 78, 12, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#31424c';
      ctx.beginPath();
      ctx.arc(fcx + ex, fc.y + 78, 5.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#111417';
      ctx.beginPath();
      ctx.arc(fcx + ex, fc.y + 78, 2.7, 0, Math.PI * 2);
      ctx.fill();

      // Subtle catchlight dot
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(fcx + ex - 2, fc.y + 75.5, 2, 2);

      // Upper lash/lid shadow
      ctx.strokeStyle = '#251712';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(fcx + ex - 13, fc.y + 76);
      ctx.quadraticCurveTo(fcx + ex, fc.y + 71, fcx + ex + 13, fc.y + 76);
      ctx.stroke();
    }

    // Sculpted nose bridge highlight + nostril shading
    ctx.fillStyle = 'rgba(255,232,216,0.22)';
    ctx.fillRect(fcx - 4, fc.y + 76, 8, 34);
    ctx.fillStyle = 'rgba(56,26,20,0.34)';
    ctx.beginPath();
    ctx.ellipse(fcx - 7, fc.y + 111, 5, 3, 0, 0, Math.PI * 2);
    ctx.ellipse(fcx + 7, fc.y + 111, 5, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sculpted weary mouth & philtrum shadow
    ctx.fillStyle = '#7b4940';
    ctx.beginPath();
    ctx.ellipse(fcx, fc.y + 133, 17, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(42,18,14,0.52)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(fcx - 19, fc.y + 133);
    ctx.lineTo(fcx + 19, fc.y + 133);
    ctx.stroke();

    // Smooth 5 o'clock stubble wash along lower jaw & upper lip
    const jawShade = ctx.createLinearGradient(fc.x, fc.y + 108, fc.x, fc.y + fc.h);
    jawShade.addColorStop(0, 'rgba(32,24,20,0)');
    jawShade.addColorStop(0.35, 'rgba(32,24,20,0.16)');
    jawShade.addColorStop(1, 'rgba(26,20,18,0.28)');
    ctx.fillStyle = jawShade;
    ctx.fillRect(fc.x + 18, fc.y + 110, fc.w - 36, fc.h - 114);
    for (let sy = 114; sy < fc.h - 6; sy += 4) {
      for (let sx = 20; sx < fc.w - 20; sx += 4) {
        if (sy < 136 && Math.abs(sx - fc.w * 0.5) < 22) continue;
        const n = Math.sin(sx * 19.3 + sy * 43.1) * 9182.3;
        if (n - Math.floor(n) > 0.54) {
          ctx.fillStyle = 'rgba(28,20,17,0.20)';
          ctx.fillRect(fc.x + sx, fc.y + sy, 2, 2);
        }
      }
    }
  }

  // 6. Messy brown hair strands (painterly streaks)
  const hr = UV_ATLAS.hair;
  ctx.fillStyle = hexToRgbCss(pal.hair);
  ctx.fillRect(hr.x, hr.y, hr.w, hr.h);
  for (let x = 0; x < hr.w; x += 4) {
    const shade = x % 12 === 0 ? 1.32 : x % 8 === 0 ? 0.78 : 1.02;
    ctx.fillStyle = hexToRgbCss(pal.hair, shade);
    ctx.fillRect(hr.x + x, hr.y, 3, hr.h);
  }
  const hairSheen = ctx.createLinearGradient(hr.x, hr.y, hr.x, hr.y + hr.h);
  hairSheen.addColorStop(0, 'rgba(255,230,205,0.12)');
  hairSheen.addColorStop(0.6, 'rgba(0,0,0,0)');
  hairSheen.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = hairSheen;
  ctx.fillRect(hr.x, hr.y, hr.w, hr.h);

  // 7. Dark denim jeans + belt + seam wash
  const dn = UV_ATLAS.denim;
  const dnGrad = ctx.createLinearGradient(dn.x, dn.y, dn.x, dn.y + dn.h);
  dnGrad.addColorStop(0, hexToRgbCss(pal.trousers, 1.04));
  dnGrad.addColorStop(0.55, hexToRgbCss(pal.trousers, 0.96));
  dnGrad.addColorStop(1, hexToRgbCss(pal.trousers, 0.78));
  ctx.fillStyle = dnGrad;
  ctx.fillRect(dn.x, dn.y, dn.w, dn.h);
  ctx.fillStyle = hexToRgbCss(pal.pad, 0.92);
  ctx.fillRect(dn.x, dn.y, dn.w, 22);
  ctx.fillStyle = '#7e838c';
  ctx.fillRect(dn.x + dn.w * 0.5 - 10, dn.y + 4, 20, 14);
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 2;
  ctx.strokeRect(dn.x + 14, dn.y + 34, 34, 24);
  ctx.strokeRect(dn.x + 80, dn.y + 34, 34, 24);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(dn.x + 32, dn.y + 94, 64, 28);
  drawSoftGrain(ctx, dn, 3, 83, 0.02);

  // 8. Sculpted leather boots & sole
  const bt = UV_ATLAS.boot;
  ctx.fillStyle = hexToRgbCss(pal.boot);
  ctx.fillRect(bt.x, bt.y, bt.w, bt.h);
  ctx.fillStyle = hexToRgbCss(pal.sole);
  ctx.fillRect(bt.x, bt.y + bt.h - 32, bt.w, 32);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  for (let ly = 24; ly < 104; ly += 14) {
    ctx.fillRect(bt.x + 18, bt.y + ly, bt.w - 36, 4);
  }

  // 9. Hands
  const hd = UV_ATLAS.hand;
  ctx.fillStyle = hexToRgbCss(pal.glove);
  ctx.fillRect(hd.x, hd.y, hd.w, hd.h);
  ctx.fillStyle = 'rgba(46,24,18,0.16)';
  ctx.fillRect(hd.x + 12, hd.y + 34, hd.w - 24, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Constructs the canonical 21-bone humanoid skeleton hierarchy and attachment sockets:
 * hips -> spine -> chest -> neck -> head
 * chest -> left/rightShoulder -> UpperArm -> Forearm -> Hand
 * hips -> left/rightThigh -> Shin -> Foot -> Toe
 */
export function createHumanoidSkeleton(
  options: CharacterSkeletonOptions = {},
): CharacterSkeletonHandles {
  const bx = options.buildScaleX ?? 1.0;

  const bones = {} as Record<StandardBoneName, THREE.Bone>;
  for (const name of STANDARD_BONE_NAMES) {
    const b = new THREE.Bone();
    b.name = name;
    bones[name] = b;
  }

  const restPositions: Record<StandardBoneName, readonly [number, number, number]> = {
    hips: [0, 0.90, 0],
    spine: [0, 0.12, 0],
    chest: [0, 0.16, 0],
    neck: [0, 0.27, 0],
    head: [0, 0.09, -0.01],

    leftShoulder: [-0.07 * bx, 0.21, 0],
    leftUpperArm: [-0.13 * bx, -0.01, 0],
    leftForearm: [0, -0.25, 0],
    leftHand: [0, -0.23, 0],

    rightShoulder: [0.07 * bx, 0.21, 0],
    rightUpperArm: [0.13 * bx, -0.01, 0],
    rightForearm: [0, -0.25, 0],
    rightHand: [0, -0.23, 0],

    leftThigh: [-0.10 * bx, -0.04, 0],
    leftShin: [0, -0.42, 0],
    leftFoot: [0, -0.39, 0],
    leftToe: [0, -0.04, -0.10],

    rightThigh: [0.10 * bx, -0.04, 0],
    rightShin: [0, -0.42, 0],
    rightFoot: [0, -0.39, 0],
    rightToe: [0, -0.04, -0.10],
  };

  for (const name of STANDARD_BONE_NAMES) {
    const [rx, ry, rz] = restPositions[name];
    bones[name].position.set(rx, ry, rz);
  }

  bones.hips.add(bones.spine);
  bones.spine.add(bones.chest);
  bones.chest.add(bones.neck);
  bones.neck.add(bones.head);

  bones.chest.add(bones.leftShoulder);
  bones.leftShoulder.add(bones.leftUpperArm);
  bones.leftUpperArm.add(bones.leftForearm);
  bones.leftForearm.add(bones.leftHand);

  bones.chest.add(bones.rightShoulder);
  bones.rightShoulder.add(bones.rightUpperArm);
  bones.rightUpperArm.add(bones.rightForearm);
  bones.rightForearm.add(bones.rightHand);

  bones.hips.add(bones.leftThigh);
  bones.leftThigh.add(bones.leftShin);
  bones.leftShin.add(bones.leftFoot);
  bones.leftFoot.add(bones.leftToe);

  bones.hips.add(bones.rightThigh);
  bones.rightThigh.add(bones.rightShin);
  bones.rightShin.add(bones.rightFoot);
  bones.rightFoot.add(bones.rightToe);

  const root = new THREE.Group();
  root.add(bones.hips);
  if (options.scale && options.scale !== 1) {
    root.scale.setScalar(options.scale);
  }
  root.updateMatrixWorld(true);

  const boneList = STANDARD_BONE_NAMES.map((n) => bones[n]);
  const boneIndexMap = {} as Record<StandardBoneName, number>;
  STANDARD_BONE_NAMES.forEach((n, idx) => {
    boneIndexMap[n] = idx;
  });

  const skeleton = new THREE.Skeleton(boneList);

  const leftShoulderSocket = new THREE.Object3D();
  leftShoulderSocket.name = 'leftShoulderSocket';
  leftShoulderSocket.position.set(-0.13 * bx, 0, -0.015);
  bones.leftShoulder.add(leftShoulderSocket);

  const rightShoulderSocket = new THREE.Object3D();
  rightShoulderSocket.name = 'rightShoulderSocket';
  rightShoulderSocket.position.set(0.13 * bx, 0, -0.015);
  bones.rightShoulder.add(rightShoulderSocket);

  const leftHandSocket = new THREE.Object3D();
  leftHandSocket.name = 'leftHandSocket';
  leftHandSocket.position.set(0, -0.075, -0.012);
  bones.leftHand.add(leftHandSocket);

  const rightHandSocket = new THREE.Object3D();
  rightHandSocket.name = 'rightHandSocket';
  rightHandSocket.position.set(0, -0.075, -0.012);
  bones.rightHand.add(rightHandSocket);

  const headSocket = new THREE.Object3D();
  headSocket.name = 'headSocket';
  headSocket.position.set(0, 0.07, 0);
  bones.head.add(headSocket);

  return {
    root,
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
  };
}

interface LoftRing {
  y: number;
  rx: number;
  rz: number;
  cx?: number;
  cz?: number;
  v?: number;
  /** Optional front chest/brow/cheekbone/toe sculpting weights per ring */
  pecWeight?: number;
  abFlat?: number;
  spineGroove?: number;
  shoulderSquare?: number;
  jawPinch?: number;
  chinPoint?: number;
  cheekHollow?: number;
  cheekBone?: number;
  eyeRecess?: number;
  noseOut?: number;
  browOut?: number;
  lipOut?: number;
  bootToeTaper?: number;
  /** Override UV mapping for this ring's interval */
  frontBox?: UvBox;
  backBox?: UvBox;
}

function sculptRingPoint(
  ring: LoftRing,
  theta: number,
  sculptMode: 'default' | 'torso' | 'head' | 'boot',
): [number, number, number] {
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta); // +1 = front (-Z), -1 = back (+Z)
  let x = sinT * ring.rx;
  let z = -cosT * ring.rz;

  if (sculptMode === 'torso') {
    // Flatten front abs & pectoral plates so chest isn't a round barrel
    if (ring.abFlat && cosT > 0) {
      z *= 1 - ring.abFlat * Math.pow(cosT, 3);
    }
    if (ring.pecWeight && cosT > 0.15) {
      const pec = Math.exp(-Math.pow((Math.abs(sinT) - 0.52) / 0.34, 2));
      const sternumDip = Math.exp(-Math.pow(sinT / 0.18, 2));
      z -= ring.pecWeight * (0.012 * pec - 0.005 * sternumDip) * cosT;
    }
    if (ring.shoulderSquare) {
      // Push lateral shoulder corners subtly outward/flatter rather than ovoid
      const lat = Math.pow(Math.abs(sinT), 2);
      x *= 1 + ring.shoulderSquare * 0.06 * lat;
      z *= 1 - ring.shoulderSquare * 0.14 * lat;
    }
    if (ring.spineGroove && cosT < -0.25) {
      const midBack = Math.exp(-Math.pow(sinT / 0.25, 2));
      const scapulae = Math.exp(-Math.pow((Math.abs(sinT) - 0.56) / 0.3, 2));
      z -= ring.spineGroove * (0.009 * midBack - 0.005 * scapulae) * (-cosT);
    }
  } else if (sculptMode === 'head') {
    // Sculpted chiseled jaw, cheek hollows, cheekbones, eye sockets & nose bridge
    if (ring.jawPinch && cosT > -0.2) {
      const sideJaw = Math.exp(-Math.pow((Math.abs(sinT) - 0.55) / 0.28, 2));
      x *= 1 - ring.jawPinch * 0.16 * sideJaw;
    }
    if (ring.chinPoint && cosT > 0.4) {
      const center = Math.exp(-Math.pow(sinT / 0.26, 2));
      z -= ring.chinPoint * 0.018 * center;
    }
    if (ring.cheekHollow && cosT > 0.1) {
      const hollow = Math.exp(-Math.pow((Math.abs(sinT) - 0.62) / 0.24, 2));
      x *= 1 - ring.cheekHollow * 0.08 * hollow;
      z += ring.cheekHollow * 0.007 * hollow;
    }
    if (ring.cheekBone && cosT > 0.15) {
      const zyg = Math.exp(-Math.pow((Math.abs(sinT) - 0.68) / 0.24, 2));
      x *= 1 + ring.cheekBone * 0.06 * zyg;
      z -= ring.cheekBone * 0.008 * zyg;
    }
    if (ring.lipOut && cosT > 0.55) {
      const mouth = Math.exp(-Math.pow(sinT / 0.32, 2));
      z -= ring.lipOut * 0.009 * mouth;
    }
    if (ring.eyeRecess && cosT > 0.45) {
      const socket = Math.exp(-Math.pow((Math.abs(sinT) - 0.40) / 0.16, 2));
      z += ring.eyeRecess * 0.011 * socket;
    }
    if (ring.noseOut && cosT > 0.72) {
      const nose = Math.exp(-Math.pow(sinT / 0.14, 2));
      z -= ring.noseOut * 0.022 * nose;
    }
    if (ring.browOut && cosT > 0.45) {
      const brow = Math.exp(-Math.pow(sinT / 0.62, 2));
      z -= ring.browOut * 0.010 * brow;
    }
  } else if (sculptMode === 'boot') {
    if (ring.bootToeTaper && cosT > 0.25) {
      x *= 1 - ring.bootToeTaper * 0.24 * Math.pow(cosT, 2);
      z -= ring.bootToeTaper * 0.014 * Math.pow(cosT, 2);
    }
  }

  return [(ring.cx ?? 0) + x, ring.y, (ring.cz ?? 0) + z];
}

function buildSculptedPart(
  rings: LoftRing[],
  radialSegs: number,
  frontBox: UvBox,
  backBox: UvBox = frontBox,
  options?: {
    capBottom?: boolean;
    capTop?: boolean;
    sculptMode?: 'default' | 'torso' | 'head' | 'boot';
  },
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uvs: number[] = [];
  const capBottom = options?.capBottom ?? false;
  const capTop = options?.capTop ?? false;
  const sculptMode = options?.sculptMode ?? 'default';

  const pushTri = (
    p0: [number, number, number],
    uv0: [number, number],
    p1: [number, number, number],
    uv1: [number, number],
    p2: [number, number, number],
    uv2: [number, number],
  ) => {
    pos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    uvs.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
  };

  const quadFrontU = (theta: number): number => 0.5 - theta / Math.PI;
  const quadBackU = (theta: number): number => {
    if (theta < -Math.PI / 2) {
      return 0.5 + (theta + Math.PI) / Math.PI;
    }
    return (theta - Math.PI / 2) / Math.PI;
  };

  for (let r = 0; r < rings.length - 1; r++) {
    const r0 = rings[r];
    const r1 = rings[r + 1];
    const v0 = r0.v ?? r / Math.max(1, rings.length - 1);
    const v1 = r1.v ?? (r + 1) / Math.max(1, rings.length - 1);
    // Skip zero-height UV-seam transition bands cleanly
    if (Math.abs(r1.y - r0.y) < 1e-4 && r1.frontBox && r0.frontBox && r1.frontBox !== r0.frontBox) {
      continue;
    }
    const segFront = r0.frontBox ?? frontBox;
    const segBack = r0.backBox ?? backBox;

    for (let s = 0; s < radialSegs; s++) {
      const th0 = -Math.PI + (s / radialSegs) * Math.PI * 2;
      const th1 = -Math.PI + ((s + 1) / radialSegs) * Math.PI * 2;
      const thMid = (th0 + th1) * 0.5;
      const isFront = Math.abs(thMid) <= Math.PI * 0.5;
      const box = isFront ? segFront : segBack;
      const u0 = isFront ? quadFrontU(th0) : quadBackU(th0);
      const u1 = isFront ? quadFrontU(th1) : quadBackU(th1);

      const a = sculptRingPoint(r0, th0, sculptMode);
      const b = sculptRingPoint(r0, th1, sculptMode);
      const c = sculptRingPoint(r1, th0, sculptMode);
      const d = sculptRingPoint(r1, th1, sculptMode);

      const uva = pxToUv(u0, v0, box);
      const uvb = pxToUv(u1, v0, box);
      const uvc = pxToUv(u0, v1, box);
      const uvd = pxToUv(u1, v1, box);

      pushTri(a, uva, c, uvc, b, uvb);
      pushTri(b, uvb, c, uvc, d, uvd);
    }
  }

  if (capBottom && rings.length > 0) {
    const rb = rings[0];
    const box = rb.backBox ?? backBox;
    const center: [number, number, number] = [rb.cx ?? 0, rb.y, rb.cz ?? 0];
    const uvC = pxToUv(0.5, rb.v ?? 0.1, box);
    for (let s = 0; s < radialSegs; s++) {
      const th0 = -Math.PI + (s / radialSegs) * Math.PI * 2;
      const th1 = -Math.PI + ((s + 1) / radialSegs) * Math.PI * 2;
      pushTri(
        center,
        uvC,
        sculptRingPoint(rb, th0, sculptMode),
        uvC,
        sculptRingPoint(rb, th1, sculptMode),
        uvC,
      );
    }
  }

  if (capTop && rings.length > 0) {
    const rt = rings[rings.length - 1];
    const box = rt.backBox ?? backBox;
    const center: [number, number, number] = [rt.cx ?? 0, rt.y, rt.cz ?? 0];
    const uvC = pxToUv(0.5, rt.v ?? 0.9, box);
    for (let s = 0; s < radialSegs; s++) {
      const th0 = -Math.PI + (s / radialSegs) * Math.PI * 2;
      const th1 = -Math.PI + ((s + 1) / radialSegs) * Math.PI * 2;
      pushTri(
        center,
        uvC,
        sculptRingPoint(rt, th1, sculptMode),
        uvC,
        sculptRingPoint(rt, th0, sculptMode),
        uvC,
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a single crisp tapered hair strand blade (6-sided tapering lock, zero boxes).
 */
function buildHairLockBlade(
  baseX: number,
  baseY: number,
  baseZ: number,
  tipX: number,
  tipY: number,
  tipZ: number,
  halfW: number,
  halfDepth: number,
  box: UvBox,
): THREE.BufferGeometry {
  const dx = tipX - baseX;
  const dy = tipY - baseY;
  const dz = tipZ - baseZ;
  const midX = baseX + dx * 0.55;
  const midY = baseY + dy * 0.55;
  const midZ = baseZ + dz * 0.55;

  const rings: LoftRing[] = [
    { y: tipY, rx: halfW * 0.14, rz: halfDepth * 0.18, cx: tipX, cz: tipZ, v: 0.08 },
    { y: midY, rx: halfW * 0.86, rz: halfDepth * 0.85, cx: midX, cz: midZ, v: 0.52 },
    { y: baseY, rx: halfW, rz: halfDepth, cx: baseX, cz: baseZ, v: 0.92 },
  ];
  return buildSculptedPart(rings, 5, box, box, { capBottom: true, capTop: false });
}

interface PartSpec {
  geo: THREE.BufferGeometry;
  color: number;
  smoothGroup: number;
  boneA: string;
  boneB?: string;
  boneC?: string;
  splitAxis?: 'x' | 'y' | 'z';
  splitStops?: ReadonlyArray<{ pos: number; bone: string }>;
  splitMin?: number;
  splitMax?: number;
}

function mergeSkinnedParts(
  parts: PartSpec[],
  boneIndexMap: Record<string, number>,
  useTexturedShading: boolean,
): { geometry: THREE.BufferGeometry; triangleCount: number } {
  const nonIndexedParts = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    return { ...p, geo: g };
  });

  let totalVerts = 0;
  for (const p of nonIndexedParts) {
    totalVerts += p.geo.getAttribute('position').count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = new Float32Array(totalVerts * 3);
  const skinIndices = new Uint16Array(totalVerts * 4);
  const skinWeights = new Float32Array(totalVerts * 4);
  const vertSmoothGroup = new Int32Array(totalVerts);
  const vertBaseColor = new Float32Array(totalVerts * 3);

  const c = new THREE.Color();
  let offset = 0;

  for (const part of nonIndexedParts) {
    const posAttr = part.geo.getAttribute('position');
    const uvAttr = part.geo.getAttribute('uv');
    c.setHex(part.color);

    const idxA = boneIndexMap[part.boneA];
    const idxB = part.boneB !== undefined ? boneIndexMap[part.boneB] : idxA;
    const hasStops = part.splitAxis !== undefined && part.splitStops && part.splitStops.length >= 2;
    const hasSplit =
      !hasStops &&
      part.boneB !== undefined &&
      part.splitAxis !== undefined &&
      part.splitMin !== undefined &&
      part.splitMax !== undefined;

    for (let i = 0; i < posAttr.count; i++) {
      const vIdx = offset + i;
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      const pz = posAttr.getZ(i);

      positions[vIdx * 3] = px;
      positions[vIdx * 3 + 1] = py;
      positions[vIdx * 3 + 2] = pz;

      if (uvAttr) {
        uvs[vIdx * 2] = uvAttr.getX(i);
        uvs[vIdx * 2 + 1] = uvAttr.getY(i);
      } else {
        uvs[vIdx * 2] = 0.5;
        uvs[vIdx * 2 + 1] = 0.5;
      }

      vertSmoothGroup[vIdx] = part.smoothGroup;
      vertBaseColor[vIdx * 3] = c.r;
      vertBaseColor[vIdx * 3 + 1] = c.g;
      vertBaseColor[vIdx * 3 + 2] = c.b;

      let b0 = idxA;
      let b1 = idxB;
      let w0 = 1.0;
      let w1 = 0.0;

      if (hasStops && part.splitStops) {
        const axisVal = part.splitAxis === 'x' ? px : part.splitAxis === 'y' ? py : pz;
        const stops = part.splitStops;
        if (axisVal <= stops[0].pos) {
          b0 = boneIndexMap[stops[0].bone];
          b1 = b0;
          w0 = 1.0;
          w1 = 0.0;
        } else if (axisVal >= stops[stops.length - 1].pos) {
          b0 = boneIndexMap[stops[stops.length - 1].bone];
          b1 = b0;
          w0 = 1.0;
          w1 = 0.0;
        } else {
          for (let k = 0; k < stops.length - 1; k++) {
            const s0 = stops[k];
            const s1 = stops[k + 1];
            if (axisVal >= s0.pos && axisVal <= s1.pos) {
              const span = s1.pos - s0.pos;
              const t = Math.abs(span) < 1e-4 ? 0 : (axisVal - s0.pos) / span;
              b0 = boneIndexMap[s0.bone];
              b1 = boneIndexMap[s1.bone];
              w0 = 1 - t;
              w1 = t;
              break;
            }
          }
        }
      } else if (hasSplit) {
        const axisVal = part.splitAxis === 'x' ? px : part.splitAxis === 'y' ? py : pz;
        const rawSpan = (part.splitMax as number) - (part.splitMin as number);
        const t =
          Math.abs(rawSpan) < 0.001
            ? 0
            : Math.max(0, Math.min(1, (axisVal - (part.splitMin as number)) / rawSpan));
        w1 = t;
        w0 = 1 - t;
      }

      skinIndices[vIdx * 4] = b0;
      skinIndices[vIdx * 4 + 1] = b1;
      skinIndices[vIdx * 4 + 2] = 0;
      skinIndices[vIdx * 4 + 3] = 0;

      skinWeights[vIdx * 4] = w0;
      skinWeights[vIdx * 4 + 1] = w1;
      skinWeights[vIdx * 4 + 2] = 0;
      skinWeights[vIdx * 4 + 3] = 0;
    }

    offset += posAttr.count;
    part.geo.dispose();
  }

  // Compute authentic PS2 smooth Gouraud vertex normals welded across shared positions per smoothGroup
  const accumNormals = new Map<string, [number, number, number]>();
  const keys = new Array<string>(totalVerts);
  for (let i = 0; i < totalVerts; i++) {
    const qx = Math.round(positions[i * 3] * 4000);
    const qy = Math.round(positions[i * 3 + 1] * 4000);
    const qz = Math.round(positions[i * 3 + 2] * 4000);
    keys[i] = `${vertSmoothGroup[i]}:${qx},${qy},${qz}`;
  }

  for (let t = 0; t + 2 < totalVerts; t += 3) {
    const i0 = t;
    const i1 = t + 1;
    const i2 = t + 2;
    const ax = positions[i1 * 3] - positions[i0 * 3];
    const ay = positions[i1 * 3 + 1] - positions[i0 * 3 + 1];
    const az = positions[i1 * 3 + 2] - positions[i0 * 3 + 2];
    const bx = positions[i2 * 3] - positions[i0 * 3];
    const by = positions[i2 * 3 + 1] - positions[i0 * 3 + 1];
    const bz = positions[i2 * 3 + 2] - positions[i0 * 3 + 2];
    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;

    for (const idx of [i0, i1, i2]) {
      const key = keys[idx];
      const existing = accumNormals.get(key);
      if (existing) {
        existing[0] += nx;
        existing[1] += ny;
        existing[2] += nz;
      } else {
        accumNormals.set(key, [nx, ny, nz]);
      }
    }
  }

  for (const [, v] of accumNormals) {
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    v[0] /= len;
    v[1] /= len;
    v[2] /= len;
  }

  for (let i = 0; i < totalVerts; i++) {
    const n = accumNormals.get(keys[i]) ?? [0, 1, 0];
    normals[i * 3] = n[0];
    normals[i * 3 + 1] = n[1];
    normals[i * 3 + 2] = n[2];

    const shade = 0.94 + Math.max(-0.08, Math.min(0.08, n[1] * 0.08));
    if (useTexturedShading) {
      colors[i * 3] = shade;
      colors[i * 3 + 1] = shade;
      colors[i * 3 + 2] = shade;
    } else {
      colors[i * 3] = Math.min(1, vertBaseColor[i * 3] * shade);
      colors[i * 3 + 1] = Math.min(1, vertBaseColor[i * 3 + 1] * shade);
      colors[i * 3 + 2] = Math.min(1, vertBaseColor[i * 3 + 2] * shade);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();

  return { geometry, triangleCount: Math.floor(totalVerts / 3) };
}

/**
 * Builds and binds an authentic smooth-shaded PS2-era player / character SkinnedMesh onto the 21-bone Skeleton.
 * Continuous sculpted anatomical cross-sections (jaw, cheekbones, eye sockets, V-taper torso, sloped shoulders,
 * muscular forearms, tapered hands, lace-up boots) with welded Gouraud normals and 512x512 painterly atlas.
 * Bind pose faces -Z, stands upright along +Y with soles resting at y = 0.
 */
export function buildCharacterSkinnedRig(
  options: CharacterRigBuildOptions = {},
): CharacterRigHandles {
  const variant = options.variant ?? 'elias';
  const pal = CHARACTER_PALETTES[variant];
  const bx = pal.buildScaleX;
  const bz = pal.buildScaleZ;

  const isElias60 = variant === 'elias';
  const skel: CharacterSkeletonHandles = isElias60
    ? createElias60Skeleton({
        buildScaleX: bx,
        scale: options.scale,
      })
    : createHumanoidSkeleton({
        buildScaleX: bx,
        buildScaleZ: bz,
        scale: options.scale,
      });

  const parts: PartSpec[] = [];

  // 1. Continuous Sculpted Pelvis -> Waist -> Pecs -> Collar -> Cervical Neck (single continuous mesh, smoothGroup = 1)
  parts.push({
    geo: buildSculptedPart(
      [
        // Pelvis/Crotch taper in denim jeans (fuller hip wrap so bent thighs never reveal a gap)
        { y: 0.815, rx: 0.146 * bx, rz: 0.100 * bz, v: 0.40, frontBox: UV_ATLAS.denim, backBox: UV_ATLAS.denim },
        { y: 0.905, rx: 0.162 * bx, rz: 0.108 * bz, abFlat: 0.25, v: 0.72, frontBox: UV_ATLAS.denim, backBox: UV_ATLAS.denim },
        { y: 0.985, rx: 0.153 * bx, rz: 0.102 * bz, abFlat: 0.35, v: 0.95, frontBox: UV_ATLAS.denim, backBox: UV_ATLAS.denim },
        // Waistline / shirt tuck transition
        { y: 0.985, rx: 0.154 * bx, rz: 0.102 * bz, abFlat: 0.35, v: 0.02, frontBox: UV_ATLAS.torsoFront, backBox: UV_ATLAS.torsoBack },
        { y: 1.075, rx: 0.146 * bx, rz: 0.097 * bz, abFlat: 0.45, spineGroove: 0.75, v: 0.24, frontBox: UV_ATLAS.torsoFront, backBox: UV_ATLAS.torsoBack },
        { y: 1.175, rx: 0.165 * bx, rz: 0.105 * bz, abFlat: 0.35, pecWeight: 0.4, spineGroove: 0.9, v: 0.46, frontBox: UV_ATLAS.torsoFront, backBox: UV_ATLAS.torsoBack },
        { y: 1.285, rx: 0.190 * bx, rz: 0.116 * bz, cz: -0.006, pecWeight: 1.0, shoulderSquare: 0.55, spineGroove: 1.0, v: 0.70, frontBox: UV_ATLAS.torsoFront, backBox: UV_ATLAS.torsoBack },
        { y: 1.380, rx: 0.188 * bx, rz: 0.104 * bz, cz: -0.002, pecWeight: 0.7, shoulderSquare: 1.0, spineGroove: 0.65, v: 0.89, frontBox: UV_ATLAS.torsoFront, backBox: UV_ATLAS.torsoBack },
        { y: 1.452, rx: 0.074 * bx, rz: 0.070 * bz, cz: 0.002, v: 0.98, frontBox: UV_ATLAS.torsoFront, backBox: UV_ATLAS.torsoBack },
        // Collar -> Muscular Neck transition (compact athletic length into jaw)
        { y: 1.452, rx: 0.068, rz: 0.066, cz: 0.002, v: 0.18, frontBox: UV_ATLAS.skin, backBox: UV_ATLAS.skin },
        { y: 1.495, rx: 0.058, rz: 0.058, cz: -0.002, v: 0.58, frontBox: UV_ATLAS.skin, backBox: UV_ATLAS.skin },
        { y: 1.540, rx: 0.056, rz: 0.060, cz: -0.008, v: 0.94, frontBox: UV_ATLAS.skin, backBox: UV_ATLAS.skin },
      ],
      14,
      UV_ATLAS.torsoFront,
      UV_ATLAS.torsoBack,
      { capBottom: true, capTop: false, sculptMode: 'torso' },
    ),
    color: pal.jacket,
    smoothGroup: 1,
    boneA: 'hips',
    splitAxis: 'y',
    splitStops: [
      { pos: 0.90, bone: 'hips' },
      { pos: 1.04, bone: 'spine' },
      { pos: 1.24, bone: 'chest' },
      { pos: 1.45, bone: 'neck' },
      { pos: 1.53, bone: 'head' },
    ],
  });

  // 2. Sculpted Anatomical PS2 Head (Chin -> Jaw -> Mouth/Cheek -> Nose/Eyes -> Brow -> Cranium)
  parts.push({
    geo: buildSculptedPart(
      [
        { y: 1.515, rx: 0.046, rz: 0.072, cz: -0.022, jawPinch: 0.9, chinPoint: 0.95, v: 0.06 },
        { y: 1.545, rx: 0.070, rz: 0.088, cz: -0.020, jawPinch: 0.72, chinPoint: 0.65, lipOut: 0.4, v: 0.22 },
        { y: 1.573, rx: 0.084, rz: 0.095, cz: -0.017, cheekHollow: 0.9, lipOut: 1.0, noseOut: 0.3, v: 0.36 },
        { y: 1.600, rx: 0.090, rz: 0.098, cz: -0.014, cheekBone: 0.85, noseOut: 1.0, v: 0.49 },
        { y: 1.623, rx: 0.092, rz: 0.099, cz: -0.013, eyeRecess: 1.0, cheekBone: 0.4, noseOut: 0.85, v: 0.61 },
        { y: 1.647, rx: 0.092, rz: 0.100, cz: -0.010, browOut: 1.0, noseOut: 0.3, v: 0.73 },
        { y: 1.687, rx: 0.086, rz: 0.098, cz: -0.002, v: 0.86 },
        { y: 1.723, rx: 0.064, rz: 0.080, cz: 0.004, v: 0.96 },
        { y: 1.743, rx: 0.024, rz: 0.032, cz: 0.006, v: 1.0 },
      ],
      16,
      UV_ATLAS.face,
      UV_ATLAS.hair,
      { capBottom: true, capTop: true, sculptMode: 'head' },
    ),
    color: pal.skin,
    smoothGroup: 1,
    boneA: 'head',
  });

  if (variant !== 'escort') {
    // Sleek angled low-poly ear shells (swept backward, not square boxes)
    for (const side of [-1, 1]) {
      parts.push({
        geo: buildSculptedPart(
          [
            { y: 1.577, rx: 0.007, rz: 0.011, cx: side * 0.088, cz: -0.004, v: 0.2 },
            { y: 1.601, rx: 0.011, rz: 0.016, cx: side * 0.093, cz: 0.002, v: 0.55 },
            { y: 1.623, rx: 0.008, rz: 0.013, cx: side * 0.090, cz: 0.006, v: 0.88 },
          ],
          6,
          UV_ATLAS.skin,
          UV_ATLAS.skin,
          { capBottom: true, capTop: true },
        ),
        color: pal.skin,
        smoothGroup: 1,
        boneA: 'head',
      });
    }
  }

  // 3. Fitted Layered PS2 Hair Crown & Sculpted Strands (smoothGroup = 2)
  parts.push({
    geo: buildSculptedPart(
      [
        { y: 1.553, rx: 0.088, rz: 0.088, cz: 0.022, v: 0.12 },
        { y: 1.620, rx: 0.095, rz: 0.098, cz: 0.012, v: 0.42 },
        { y: 1.677, rx: 0.098, rz: 0.104, cz: 0.002, v: 0.70 },
        { y: 1.723, rx: 0.078, rz: 0.090, cz: 0.004, v: 0.90 },
        { y: 1.747, rx: 0.036, rz: 0.044, cz: 0.006, v: 1.0 },
      ],
      14,
      UV_ATLAS.hair,
      UV_ATLAS.hair,
      { capBottom: false, capTop: true },
    ),
    color: variant === 'escort' ? pal.pad : pal.hair,
    smoothGroup: 2,
    boneA: 'head',
  });

  if (variant === 'escort') {
    // Sleek tapered ballistic visor band
    parts.push({
      geo: buildSculptedPart(
        [
          { y: 1.607, rx: 0.076, rz: 0.036, cz: -0.092, v: 0.2 },
          { y: 1.637, rx: 0.078, rz: 0.038, cz: -0.094, v: 0.8 },
        ],
        8,
        UV_ATLAS.boot,
        UV_ATLAS.boot,
        { capBottom: true, capTop: true },
      ),
      color: 0x1e2b33,
      smoothGroup: 3,
      boneA: 'head',
    });
  } else {
    // Sculpted layered messy hair locks sweeping brow, cheekbones & crown (zero boxes)
    const hairLocks: ReadonlyArray<[number, number, number, number, number, number, number, number]> = [
      // Forehead messy curtain bangs parted near center
      [-0.048, 1.705, -0.068, -0.064, 1.647, -0.105, 0.022, 0.010],
      [-0.014, 1.713, -0.078, -0.022, 1.639, -0.113, 0.025, 0.011],
      [0.024, 1.713, -0.076, 0.018, 1.643, -0.112, 0.024, 0.011],
      [0.056, 1.701, -0.062, 0.068, 1.649, -0.097, 0.020, 0.010],
      // Left & right temple/sideburn strands framing jawline
      [-0.082, 1.667, -0.028, -0.088, 1.579, -0.052, 0.016, 0.018],
      [0.082, 1.667, -0.028, 0.088, 1.579, -0.052, 0.016, 0.018],
      // Tousled crown lock peak
      [0.008, 1.727, 0.014, -0.018, 1.771, -0.026, 0.028, 0.016],
      // Wolf-cut nape & collar back layers (extra silhouette on Elias)
      ...(isElias60
        ? ([
            [-0.058, 1.635, 0.062, -0.070, 1.495, 0.078, 0.024, 0.014],
            [0.0, 1.640, 0.075, 0.004, 1.482, 0.090, 0.028, 0.015],
            [0.058, 1.635, 0.062, 0.070, 1.495, 0.078, 0.024, 0.014],
          ] as ReadonlyArray<[number, number, number, number, number, number, number, number]>)
        : []),
    ];
    for (const [bx0, by0, bz0, tx0, ty0, tz0, hw, hd] of hairLocks) {
      parts.push({
        geo: buildHairLockBlade(bx0, by0, bz0, tx0, ty0, tz0, hw, hd, UV_ATLAS.hair),
        color: pal.hair,
        smoothGroup: 2,
        boneA: 'head',
      });
    }
  }

  // 4. Continuous Sloped PS2 Arms & Sculpted Tapered Hands (zero shoulder balls, zero box hands)
  const isShortSleeve = variant === 'elias';
  for (const side of [-1, 1] as const) {
    const shBone: StandardBoneName = side === -1 ? 'leftShoulder' : 'rightShoulder';
    const upBone: StandardBoneName = side === -1 ? 'leftUpperArm' : 'rightUpperArm';
    const foBone: StandardBoneName = side === -1 ? 'leftForearm' : 'rightForearm';
    const haBone: StandardBoneName = side === -1 ? 'leftHand' : 'rightHand';

    const shY = 1.385;
    const armSkinCol = isShortSleeve ? pal.skin : pal.jacket;
    const armSkinBox = isShortSleeve ? UV_ATLAS.skin : UV_ATLAS.sleeve;

    // Fitted Short Sleeve sloping naturally down from collarbone-deltoid seam to mid-bicep cuff
    parts.push({
      geo: buildSculptedPart(
        [
          { y: shY - 0.130, rx: 0.050, rz: 0.049, cx: side * 0.214 * bx, v: 0.06 },
          { y: shY - 0.070, rx: 0.051, rz: 0.050, cx: side * 0.202 * bx, v: 0.45 },
          { y: shY - 0.020, rx: 0.048, rz: 0.048, cx: side * 0.180 * bx, v: 0.80 },
          { y: shY + 0.002, rx: 0.036, rz: 0.038, cx: side * 0.136 * bx, v: 0.98 },
        ],
        12,
        UV_ATLAS.sleeve,
        UV_ATLAS.sleeve,
        { capBottom: true, capTop: true },
      ),
      color: pal.jacket,
      smoothGroup: 1,
      boneA: upBone,
      boneB: shBone,
      splitAxis: 'y',
      splitMin: shY - 0.04,
      splitMax: shY + 0.005,
    });

    // Continuous Bare Muscular Bicep -> Elbow -> Brachioradialis Forearm -> Flat-Oval Wrist
    parts.push({
      geo: buildSculptedPart(
        [
          { y: shY - 0.478, rx: 0.022, rz: 0.030, cx: side * 0.222 * bx, v: 0.08 },
          { y: shY - 0.395, rx: 0.034, rz: 0.036, cx: side * 0.220 * bx, v: 0.32 },
          { y: shY - 0.315, rx: 0.043, rz: 0.044, cx: side * 0.219 * bx, v: 0.52 },
          { y: shY - 0.252, rx: 0.039, rz: 0.040, cx: side * 0.217 * bx, v: 0.68 },
          { y: shY - 0.188, rx: 0.046, rz: 0.047, cx: side * 0.216 * bx, v: 0.84 },
          { y: shY - 0.122, rx: 0.045, rz: 0.046, cx: side * 0.214 * bx, v: 0.96 },
        ],
        12,
        armSkinBox,
        armSkinBox,
        { capBottom: false, capTop: false },
      ),
      color: armSkinCol,
      smoothGroup: 1,
      boneA: upBone,
      splitAxis: 'y',
      splitStops: [
        { pos: shY - 0.475, bone: haBone },
        { pos: shY - 0.425, bone: foBone },
        { pos: shY - 0.260, bone: foBone },
        { pos: shY - 0.185, bone: upBone },
      ],
    });

    if (!isShortSleeve) {
      parts.push({
        geo: buildSculptedPart(
          [
            { y: shY - 0.478, rx: 0.026, rz: 0.034, cx: side * 0.222 * bx, v: 0.15 },
            { y: shY - 0.425, rx: 0.032, rz: 0.036, cx: side * 0.221 * bx, v: 0.85 },
          ],
          10,
          UV_ATLAS.boot,
          UV_ATLAS.boot,
        ),
        color: pal.harness,
        smoothGroup: 3,
        boneA: foBone,
      });
    }

    // Sculpted Low-Poly Anatomical Hand (Flat wrist -> Palm metacarpal wedge -> Articulated/Tapered fingers)
    const wristX = side * 0.222 * bx;
    const palmBottomY = isElias60 ? shY - 0.568 : shY - 0.638;
    parts.push({
      geo: buildSculptedPart(
        [
          { y: palmBottomY, rx: isElias60 ? 0.012 : 0.008, rz: isElias60 ? 0.033 : 0.022, cx: wristX - side * 0.012, cz: -0.006, v: 0.08 },
          { y: shY - 0.542, rx: 0.017, rz: 0.039, cx: wristX - side * 0.004, cz: -0.004, v: 0.54 },
          { y: shY - 0.502, rx: 0.019, rz: 0.036, cx: wristX, cz: -0.002, v: 0.82 },
          { y: shY - 0.476, rx: 0.021, rz: 0.029, cx: wristX, cz: 0, v: 0.98 },
        ],
        10,
        UV_ATLAS.hand,
        UV_ATLAS.hand,
        { capBottom: true, capTop: false },
      ),
      color: pal.glove,
      smoothGroup: 1,
      boneA: haBone,
    });

    // Sculpted tapering thumb anchored inside palm side (weighted across thumb_01 -> thumb_02 -> thumb_03 on 60-bone Elias)
    const sideCode = side === -1 ? 'l' : 'r';
    const thumbAnchorX = isElias60 ? wristX - side * 0.008 : wristX - side * 0.004;
    parts.push({
      geo: buildSculptedPart(
        [
          { y: shY - 0.556, rx: 0.0065, rz: 0.008, cx: thumbAnchorX - side * 0.002, cz: -0.040, v: 0.1 },
          { y: shY - 0.526, rx: 0.010, rz: 0.012, cx: thumbAnchorX, cz: -0.032, v: 0.5 },
          { y: shY - 0.492, rx: 0.012, rz: 0.014, cx: wristX, cz: -0.018, v: 0.9 },
        ],
        6,
        UV_ATLAS.skin,
        UV_ATLAS.skin,
        { capBottom: true, capTop: true },
      ),
      color: pal.skin,
      smoothGroup: 1,
      boneA: isElias60 ? `thumb_01_${sideCode}` : haBone,
      splitAxis: isElias60 ? 'y' : undefined,
      splitStops: isElias60
        ? [
            { pos: shY - 0.546, bone: `thumb_03_${sideCode}` },
            { pos: shY - 0.526, bone: `thumb_02_${sideCode}` },
            { pos: shY - 0.504, bone: `thumb_01_${sideCode}` },
          ]
        : undefined,
    });

    // Elias 60-bone articulated fingers (weighted across *_01 -> *_02 -> *_03 for crisp closed fists) & wrist LED
    if (isElias60) {
      const knuckleY = shY - 0.556;
      const fingerSpecs: Array<[string, string, string, number, number]> = [
        [`index_01_${sideCode}`, `index_02_${sideCode}`, `index_03_${sideCode}`, -0.025, 0.064],
        [`middle_01_${sideCode}`, `middle_02_${sideCode}`, `middle_03_${sideCode}`, -0.008, 0.070],
        [`ring_01_${sideCode}`, `ring_02_${sideCode}`, `ring_03_${sideCode}`, 0.010, 0.064],
        [`pinky_01_${sideCode}`, `pinky_02_${sideCode}`, `pinky_03_${sideCode}`, 0.025, 0.052],
      ];
      for (const [fBone1, fBone2, fBone3, zOff, len] of fingerSpecs) {
        parts.push({
          geo: buildSculptedPart(
            [
              { y: knuckleY - len, rx: 0.0055, rz: 0.006, cx: wristX - side * 0.014, cz: zOff - 0.004, v: 0.1 },
              { y: knuckleY - len * 0.5, rx: 0.007, rz: 0.007, cx: wristX - side * 0.013, cz: zOff - 0.002, v: 0.5 },
              { y: knuckleY + 0.014, rx: 0.008, rz: 0.008, cx: wristX - side * 0.011, cz: zOff, v: 0.92 },
            ],
            5,
            UV_ATLAS.skin,
            UV_ATLAS.skin,
            { capBottom: true, capTop: true },
          ),
          color: pal.skin,
          smoothGroup: 1,
          boneA: fBone1,
          splitAxis: 'y',
          splitStops: [
            { pos: knuckleY - len * 0.72, bone: fBone3 },
            { pos: knuckleY - len * 0.40, bone: fBone2 },
            { pos: knuckleY - len * 0.10, bone: fBone1 },
          ],
        });
      }
      if (side === -1) {
        parts.push({
          geo: buildSculptedPart(
            [
              { y: shY - 0.472, rx: 0.022, rz: 0.030, cx: wristX, v: 0.15 },
              { y: shY - 0.440, rx: 0.025, rz: 0.033, cx: wristX, v: 0.85 },
            ],
            10,
            UV_ATLAS.boot,
            UV_ATLAS.boot,
            { capBottom: true, capTop: true },
          ),
          color: 0x12151a,
          smoothGroup: 3,
          boneA: 'wrist_led_l',
        });
      }
    }
  }

  // 5. Continuous Sculpted Jeans Legs & Tapered Lace-Up PS2 Boots (zero boxy shoes)
  for (const side of [-1, 1] as const) {
    const thBone: StandardBoneName = side === -1 ? 'leftThigh' : 'rightThigh';
    const shBone: StandardBoneName = side === -1 ? 'leftShin' : 'rightShin';
    const ftBone: StandardBoneName = side === -1 ? 'leftFoot' : 'rightFoot';
    const toBone: StandardBoneName = side === -1 ? 'leftToe' : 'rightToe';

    const lx = side * 0.102 * bx;

    // Single continuous welded jeans leg: Upper thigh -> Knee patella -> Calf bulge -> Jeans cuff
    parts.push({
      geo: buildSculptedPart(
        [
          { y: 0.095, rx: 0.050, rz: 0.054, cx: lx, cz: -0.002, v: 0.06 },
          { y: 0.195, rx: 0.052, rz: 0.056, cx: lx, cz: 0.004, v: 0.19 },
          { y: 0.305, rx: 0.058, rz: 0.064, cx: lx, cz: 0.008, v: 0.34 },
          { y: 0.445, rx: 0.056, rz: 0.059, cx: lx, cz: -0.004, v: 0.50 },
          { y: 0.595, rx: 0.068, rz: 0.071, cx: lx, cz: -0.005, v: 0.66 },
          { y: 0.745, rx: 0.075, rz: 0.078, cx: lx, cz: -0.002, v: 0.80 },
          { y: 0.885, rx: 0.064, rz: 0.068, cx: lx * 0.86, cz: 0, v: 0.90 },
        ],
        12,
        UV_ATLAS.denim,
        UV_ATLAS.denim,
        { capBottom: true, capTop: true },
      ),
      color: pal.trousers,
      smoothGroup: 1,
      boneA: thBone,
      splitAxis: 'y',
      splitStops: [
        { pos: 0.10, bone: ftBone },
        { pos: 0.18, bone: shBone },
        { pos: 0.42, bone: shBone },
        { pos: 0.51, bone: thBone },
      ],
    });

    // Sculpted Tapered PS2 Lace-Up Boot (resting cleanly at y = 0, angled vamp -> chisel toe)
    parts.push({
      geo: buildSculptedPart(
        [
          { y: 0.000, rx: 0.048, rz: 0.122, cx: lx, cz: -0.068, bootToeTaper: 0.75, v: 0.05 },
          { y: 0.018, rx: 0.049, rz: 0.123, cx: lx, cz: -0.068, bootToeTaper: 0.75, v: 0.18 },
          { y: 0.045, rx: 0.047, rz: 0.114, cx: lx, cz: -0.060, bootToeTaper: 1.0, v: 0.42 },
          { y: 0.072, rx: 0.046, rz: 0.076, cx: lx, cz: -0.028, bootToeTaper: 0.5, v: 0.66 },
          { y: 0.102, rx: 0.047, rz: 0.056, cx: lx, cz: -0.006, v: 0.86 },
          { y: 0.128, rx: 0.046, rz: 0.052, cx: lx, cz: -0.002, v: 0.98 },
        ],
        10,
        UV_ATLAS.boot,
        UV_ATLAS.boot,
        { capBottom: true, capTop: false, sculptMode: 'boot' },
      ),
      color: pal.boot,
      smoothGroup: 3,
      boneA: ftBone,
      boneB: toBone,
      splitAxis: 'z',
      splitMin: -0.07,
      splitMax: -0.13,
    });
  }

  const atlasTexture = createCharacterTextureAtlas(variant);
  const combinedBoneIndexMap: Record<string, number> = {
    ...skel.boneIndexMap,
    ...(skel.boneIndexMap60 ?? {}),
  };
  const { geometry, triangleCount } = mergeSkinnedParts(
    parts,
    combinedBoneIndexMap,
    atlasTexture !== null,
  );

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: atlasTexture,
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.08,
    flatShading: false,
  });

  const skinnedMesh = new THREE.SkinnedMesh(geometry, material);
  skinnedMesh.castShadow = true;
  skinnedMesh.receiveShadow = true;
  skinnedMesh.frustumCulled = false;
  skinnedMesh.bind(skel.skeleton);
  skel.root.add(skinnedMesh);

  let wristLedGeo: THREE.BufferGeometry | null = null;
  let wristLedMat: THREE.MeshStandardMaterial | null = null;
  if (isElias60 && skel.wristLedSocket) {
    wristLedGeo = new THREE.BoxGeometry(0.012, 0.014, 0.008);
    wristLedMat = new THREE.MeshStandardMaterial({
      color: 0x3df0ff,
      emissive: 0x26d8ff,
      emissiveIntensity: 1.85,
      roughness: 0.25,
    });
    const ledMesh = new THREE.Mesh(wristLedGeo, wristLedMat);
    ledMesh.position.set(0, 0, -0.036);
    skel.wristLedSocket.add(ledMesh);
  }

  const setFirstPerson = (fp: boolean) => {
    const s = fp ? 0.0001 : 1;
    skel.bones.neck.scale.setScalar(s);
    skel.bones.head.scale.setScalar(s);
  };
  const setArmsHidden = (hidden: boolean) => {
    const s = hidden ? 0.0001 : 1;
    skel.bones.leftUpperArm.scale.setScalar(s);
    skel.bones.rightUpperArm.scale.setScalar(s);
  };
  if (options.firstPerson) {
    setFirstPerson(true);
  }

  return {
    root: skel.root,
    skinnedMesh,
    skeleton: skel.skeleton,
    bones: skel.bones,
    restPositions: skel.restPositions,
    bones60: skel.bones60,
    restPositions60: skel.restPositions60,
    isElias60,
    wristLedSocket: skel.wristLedSocket,
    leftShoulderSocket: skel.leftShoulderSocket,
    rightShoulderSocket: skel.rightShoulderSocket,
    leftHandSocket: skel.leftHandSocket,
    rightHandSocket: skel.rightHandSocket,
    headSocket: skel.headSocket,
    triangleCount,
    setFirstPerson,
    setArmsHidden,
    dispose: () => {
      geometry.dispose();
      atlasTexture?.dispose();
      material.dispose();
      wristLedGeo?.dispose();
      wristLedMat?.dispose();
      skel.skeleton.dispose();
    },
  };
}

// =============================================================================
// ARTICULATED HUMANOID RAGDOLL SOLVER (DROP FREEFALL, IMPACT, SLIDE, RECOVERY)
// =============================================================================

export interface BoneEulerPose {
  x: number;
  y: number;
  z: number;
}

export interface RagdollDropConfig {
  startPos: { x: number; y: number; z: number };
  startVel: { x: number; y: number; z: number };
  targetLandPos: { x: number; y: number; z: number };
  groundY: number;
  duration: number;
  impactWindowStart?: number;
  /** Time after touchdown when ragdoll stiffness transitions into braced recovery */
  recoveryStartLocal?: number;
  /** Facing yaw once settled on the ground */
  finalYaw?: number;
  seed?: number;
  /** When true (Act 1), arms stay pinned behind back, zero breakfall, shoulder/face deck impact & stunned lie */
  handsTied?: boolean;
}

export interface RagdollSample {
  time: number;
  grounded: boolean;
  justImpacted: boolean;
  impactTime: number;
  impactSpeed: number;
  pos: { x: number; y: number; z: number };
  vel: { x: number; y: number; z: number };
  rootRot: BoneEulerPose;
  hipsOffsetY: number;
  /** 1.0 = pure ragdoll simulation, 0.0 = handed back to keyframed/procedural pose */
  ragdollWeight: number;
  handsTied: boolean;
  boneRotations: Partial<Record<StandardBoneName, BoneEulerPose>>;
}

interface JointSpringState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

interface JointLimits {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  stiffness: number;
  damping: number;
}

const RAGDOLL_JOINTS: ReadonlyArray<StandardBoneName> = [
  'spine',
  'chest',
  'neck',
  'head',
  'leftShoulder',
  'leftUpperArm',
  'leftForearm',
  'leftHand',
  'rightShoulder',
  'rightUpperArm',
  'rightForearm',
  'rightHand',
  'leftThigh',
  'leftShin',
  'leftFoot',
  'rightThigh',
  'rightShin',
  'rightFoot',
];

const JOINT_LIMITS: Record<string, JointLimits> = {
  spine: { minX: -0.82, maxX: 0.45, minY: -0.45, maxY: 0.45, minZ: -0.42, maxZ: 0.42, stiffness: 36, damping: 8.5 },
  chest: { minX: -0.75, maxX: 0.42, minY: -0.5, maxY: 0.5, minZ: -0.4, maxZ: 0.4, stiffness: 38, damping: 8.8 },
  neck: { minX: -0.6, maxX: 0.55, minY: -0.65, maxY: 0.65, minZ: -0.42, maxZ: 0.42, stiffness: 34, damping: 7.5 },
  head: { minX: -0.65, maxX: 0.6, minY: -0.85, maxY: 0.85, minZ: -0.45, maxZ: 0.45, stiffness: 32, damping: 7.2 },

  leftShoulder: { minX: -0.35, maxX: 0.35, minY: -0.3, maxY: 0.3, minZ: -0.25, maxZ: 0.45, stiffness: 40, damping: 8.5 },
  leftUpperArm: { minX: -1.35, maxX: 2.35, minY: -0.95, maxY: 1.05, minZ: -1.65, maxZ: 0.45, stiffness: 26, damping: 6.2 },
  leftForearm: { minX: 0.06, maxX: 2.05, minY: -0.45, maxY: 0.45, minZ: -0.35, maxZ: 0.35, stiffness: 30, damping: 7.0 },
  leftHand: { minX: -0.65, maxX: 0.65, minY: -0.35, maxY: 0.35, minZ: -0.45, maxZ: 0.45, stiffness: 28, damping: 6.5 },

  rightShoulder: { minX: -0.35, maxX: 0.35, minY: -0.3, maxY: 0.3, minZ: -0.45, maxZ: 0.25, stiffness: 40, damping: 8.5 },
  rightUpperArm: { minX: -1.35, maxX: 2.35, minY: -1.05, maxY: 0.95, minZ: -0.45, maxZ: 1.65, stiffness: 26, damping: 6.2 },
  rightForearm: { minX: 0.06, maxX: 2.05, minY: -0.45, maxY: 0.45, minZ: -0.35, maxZ: 0.35, stiffness: 30, damping: 7.0 },
  rightHand: { minX: -0.65, maxX: 0.65, minY: -0.35, maxY: 0.35, minZ: -0.45, maxZ: 0.45, stiffness: 28, damping: 6.5 },

  leftThigh: { minX: -0.65, maxX: 1.85, minY: -0.45, maxY: 0.55, minZ: -0.58, maxZ: 0.25, stiffness: 32, damping: 7.4 },
  leftShin: { minX: -2.05, maxX: -0.04, minY: -0.15, maxY: 0.15, minZ: -0.12, maxZ: 0.12, stiffness: 34, damping: 7.6 },
  leftFoot: { minX: -0.65, maxX: 0.65, minY: -0.25, maxY: 0.25, minZ: -0.22, maxZ: 0.22, stiffness: 38, damping: 8.5 },

  rightThigh: { minX: -0.65, maxX: 1.85, minY: -0.55, maxY: 0.45, minZ: -0.25, maxZ: 0.58, stiffness: 32, damping: 7.4 },
  rightShin: { minX: -2.05, maxX: -0.04, minY: -0.15, maxY: 0.15, minZ: -0.12, maxZ: 0.12, stiffness: 34, damping: 7.6 },
  rightFoot: { minX: -0.65, maxX: 0.65, minY: -0.25, maxY: 0.25, minZ: -0.22, maxZ: 0.22, stiffness: 38, damping: 8.5 },
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function stepJointSpring(
  st: JointSpringState,
  targetX: number,
  targetY: number,
  targetZ: number,
  lim: JointLimits,
  dt: number,
): void {
  const ax = -lim.stiffness * (st.x - targetX) - lim.damping * st.vx;
  const ay = -lim.stiffness * (st.y - targetY) - lim.damping * st.vy;
  const az = -lim.stiffness * (st.z - targetZ) - lim.damping * st.vz;

  st.vx += ax * dt;
  st.vy += ay * dt;
  st.vz += az * dt;

  st.x += st.vx * dt;
  st.y += st.vy * dt;
  st.z += st.vz * dt;

  if (st.x < lim.minX) {
    st.x = lim.minX;
    if (st.vx < 0) st.vx *= -0.22;
  } else if (st.x > lim.maxX) {
    st.x = lim.maxX;
    if (st.vx > 0) st.vx *= -0.22;
  }

  if (st.y < lim.minY) {
    st.y = lim.minY;
    if (st.vy < 0) st.vy *= -0.22;
  } else if (st.y > lim.maxY) {
    st.y = lim.maxY;
    if (st.vy > 0) st.vy *= -0.22;
  }

  if (st.z < lim.minZ) {
    st.z = lim.minZ;
    if (st.vz < 0) st.vz *= -0.22;
  } else if (st.z > lim.maxZ) {
    st.z = lim.maxZ;
    if (st.vz > 0) st.vz *= -0.22;
  }
}

export interface RagdollDropTimeline {
  samples: RagdollSample[];
  dt: number;
  duration: number;
  impactTime: number;
  sampleAt: (localT: number) => RagdollSample;
}

/**
 * Simulates a deterministic, multi-joint articulated ragdoll ejection, freefall tumble,
 * wet-concrete deck collision + slide, and staggered kneeling recovery.
 * Pre-baked into fixed-step frames (60 Hz) so scrubbing/seeking cutscenes backward or forward is instant and exact.
 */
export function simulateRagdollDrop(config: RagdollDropConfig): RagdollDropTimeline {
  const stepDt = 1 / 60;
  const duration = Math.max(1.5, config.duration);
  const steps = Math.ceil(duration / stepDt);
  const groundY = config.groundY;
  const recoveryStart = config.recoveryStartLocal ?? 2.35;
  const finalYaw = config.finalYaw ?? Math.PI * 1.12;
  const seed = config.seed ?? 1.0;
  const handsTied = Boolean(config.handsTied);

  let x = config.startPos.x;
  let y = config.startPos.y;
  let z = config.startPos.z;
  let vx = config.startVel.x;
  let vy = config.startVel.y;
  let vz = config.startVel.z;

  // Whole-body tumble orientation: tied falls pitch head/shoulder forward (-X tilt, shoulder roll)
  let rootRx = handsTied ? -0.45 : -0.24;
  let rootRy = finalYaw - 0.85;
  let rootRz = handsTied ? -0.42 : -0.32;
  let rootVrx = handsTied ? -1.45 : -0.95;
  let rootVry = 0.75;
  let rootVrz = handsTied ? -0.55 : -0.72;

  let hipsOffsetY = -0.10;
  let hipsOffsetVy = 0;

  const joints: Record<string, JointSpringState> = {};
  for (const j of RAGDOLL_JOINTS) {
    joints[j] = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  }
  // Start pose matches doorway grab/hurl momentum
  joints.spine.x = -0.28;
  joints.chest.x = -0.24;
  joints.head.x = 0.22;
  if (handsTied) {
    joints.leftShoulder.x = -0.14;
    joints.leftShoulder.y = -0.14;
    joints.leftUpperArm.x = -0.62;
    joints.leftUpperArm.y = -1.02;
    joints.leftUpperArm.z = 0.17;
    joints.leftForearm.x = 0.96;
    joints.rightShoulder.x = -0.14;
    joints.rightShoulder.y = 0.14;
    joints.rightUpperArm.x = -0.62;
    joints.rightUpperArm.y = 1.02;
    joints.rightUpperArm.z = -0.17;
    joints.rightForearm.x = 0.96;
  } else {
    joints.leftUpperArm.x = 1.05;
    joints.leftUpperArm.z = -0.58;
    joints.leftForearm.x = 0.65;
    joints.rightUpperArm.x = 0.88;
    joints.rightUpperArm.z = 0.64;
    joints.rightForearm.x = 0.52;
  }
  joints.leftThigh.x = 1.05;
  joints.leftShin.x = -1.28;
  joints.rightThigh.x = 0.78;
  joints.rightShin.x = -0.96;

  let grounded = false;
  let hasImpacted = false;
  let impactTime = duration * 0.35;
  let impactSpeed = 0;
  let groundTimer = 0;

  const samples: RagdollSample[] = [];

  for (let s = 0; s <= steps; s++) {
    const t = s * stepDt;
    let justImpacted = false;

    if (!grounded) {
      // Aerodynamic drag + gravity
      vx *= Math.max(0, 1 - 0.42 * stepDt);
      vz *= Math.max(0, 1 - 0.42 * stepDt);
      vy -= 9.81 * stepDt;

      x += vx * stepDt;
      y += vy * stepDt;
      z += vz * stepDt;

      if (handsTied) {
        // Bound-arms tumble pitches forward toward shoulder & face-first deck strike
        rootRx = clamp(rootRx + rootVrx * stepDt, -1.28, 0.25);
        rootRy += rootVry * stepDt;
        rootRz = clamp(rootRz + rootVrz * stepDt, -0.78, 0.55);
        rootVrx = rootVrx * Math.max(0, 1 - 0.85 * stepDt) - 0.55 * stepDt;
        rootVry *= Math.max(0, 1 - 1.1 * stepDt);
        rootVrz = rootVrz * Math.max(0, 1 - 1.2 * stepDt) - (rootRz + 0.42) * 1.1 * stepDt;
      } else {
        // Bounded freefall tumble so body stays naturally braced feet-toward-ground for impact
        rootRx = clamp(rootRx + rootVrx * stepDt, -0.45, 0.35);
        rootRy += rootVry * stepDt;
        rootRz = clamp(rootRz + rootVrz * stepDt, -0.48, 0.42);
        rootVrx = rootVrx * Math.max(0, 1 - 1.45 * stepDt) - rootRx * 1.4 * stepDt;
        rootVry *= Math.max(0, 1 - 1.1 * stepDt);
        rootVrz = rootVrz * Math.max(0, 1 - 1.45 * stepDt) - rootRz * 1.4 * stepDt;
      }

      const flailWave = Math.sin(t * 11.5 + seed);
      const flailAlt = Math.cos(t * 9.8 + seed * 1.7);

      stepJointSpring(joints.spine, -0.24 + flailWave * 0.14, flailAlt * 0.12, flailWave * 0.16, JOINT_LIMITS.spine, stepDt);
      stepJointSpring(joints.chest, -0.28 + flailAlt * 0.15, -flailWave * 0.14, -flailAlt * 0.12, JOINT_LIMITS.chest, stepDt);
      stepJointSpring(joints.neck, 0.18 + flailWave * 0.12, -flailAlt * 0.18, flailWave * 0.1, JOINT_LIMITS.neck, stepDt);
      stepJointSpring(joints.head, 0.22 - flailAlt * 0.14, flailWave * 0.22, -flailAlt * 0.12, JOINT_LIMITS.head, stepDt);

      if (handsTied) {
        // Arms pinned behind back — no breakfall possible
        stepJointSpring(joints.leftShoulder, -0.14, -0.14, 0, JOINT_LIMITS.leftShoulder, stepDt);
        stepJointSpring(joints.leftUpperArm, -0.62, -1.02, 0.17, JOINT_LIMITS.leftUpperArm, stepDt);
        stepJointSpring(joints.leftForearm, 0.96, 0, 0, JOINT_LIMITS.leftForearm, stepDt);
        stepJointSpring(joints.leftHand, 0.12, -0.25, 0.18, JOINT_LIMITS.leftHand, stepDt);

        stepJointSpring(joints.rightShoulder, -0.14, 0.14, 0, JOINT_LIMITS.rightShoulder, stepDt);
        stepJointSpring(joints.rightUpperArm, -0.62, 1.02, -0.17, JOINT_LIMITS.rightUpperArm, stepDt);
        stepJointSpring(joints.rightForearm, 0.96, 0, 0, JOINT_LIMITS.rightForearm, stepDt);
        stepJointSpring(joints.rightHand, 0.12, 0.25, -0.18, JOINT_LIMITS.rightHand, stepDt);
      } else {
        stepJointSpring(joints.leftShoulder, 0.08, 0.05, 0.22, JOINT_LIMITS.leftShoulder, stepDt);
        stepJointSpring(joints.leftUpperArm, 1.35 + flailWave * 0.55, 0.25, -0.95 - flailAlt * 0.35, JOINT_LIMITS.leftUpperArm, stepDt);
        stepJointSpring(joints.leftForearm, 0.52 + Math.max(0, flailAlt) * 0.62, 0.1, -0.1, JOINT_LIMITS.leftForearm, stepDt);
        stepJointSpring(joints.leftHand, -0.25 + flailWave * 0.2, 0, 0, JOINT_LIMITS.leftHand, stepDt);

        stepJointSpring(joints.rightShoulder, 0.08, -0.05, -0.22, JOINT_LIMITS.rightShoulder, stepDt);
        stepJointSpring(joints.rightUpperArm, 1.18 - flailWave * 0.58, -0.25, 0.88 + flailAlt * 0.35, JOINT_LIMITS.rightUpperArm, stepDt);
        stepJointSpring(joints.rightForearm, 0.48 + Math.max(0, -flailAlt) * 0.65, -0.1, 0.1, JOINT_LIMITS.rightForearm, stepDt);
        stepJointSpring(joints.rightHand, -0.22 - flailWave * 0.2, 0, 0, JOINT_LIMITS.rightHand, stepDt);
      }

      stepJointSpring(joints.leftThigh, 1.05 + flailAlt * 0.22, 0.14, -0.22, JOINT_LIMITS.leftThigh, stepDt);
      stepJointSpring(joints.leftShin, -1.32 - Math.max(0, flailWave) * 0.35, 0, 0, JOINT_LIMITS.leftShin, stepDt);
      stepJointSpring(joints.leftFoot, 0.28, 0, 0, JOINT_LIMITS.leftFoot, stepDt);

      stepJointSpring(joints.rightThigh, 0.84 - flailAlt * 0.2, -0.14, 0.2, JOINT_LIMITS.rightThigh, stepDt);
      stepJointSpring(joints.rightShin, -1.08 - Math.max(0, -flailWave) * 0.35, 0, 0, JOINT_LIMITS.rightShin, stepDt);
      stepJointSpring(joints.rightFoot, 0.24, 0, 0, JOINT_LIMITS.rightFoot, stepDt);

      const pullGain = Math.min(1, t / 1.1) * 1.45;
      x += (config.targetLandPos.x - x) * pullGain * stepDt;
      z += (config.targetLandPos.z - z) * pullGain * stepDt;

      if (y <= groundY) {
        y = groundY;
        if (!hasImpacted) {
          hasImpacted = true;
          justImpacted = true;
          impactTime = t;
          impactSpeed = Math.abs(vy);

          joints.spine.vx -= 4.2;
          joints.chest.vx -= 4.8;
          joints.neck.vx -= 3.6;
          joints.head.vx -= 4.5;
          if (!handsTied) {
            joints.leftUpperArm.vx += 3.2;
            joints.rightUpperArm.vx += 3.0;
            joints.leftForearm.vx += 4.2;
            joints.rightForearm.vx += 4.0;
          }
          joints.leftThigh.vx += 2.6;
          joints.rightThigh.vx += 2.2;
          joints.leftShin.vx -= 3.2;
          joints.rightShin.vx -= 2.8;

          hipsOffsetVy = handsTied ? -0.6 : -1.9;
          rootVrx = handsTied ? -2.1 : 1.6;
          rootVrz = handsTied ? -1.4 : 1.2;
        }

        if (Math.abs(vy) > 3.2 && groundTimer === 0) {
          vy = Math.abs(vy) * (handsTied ? 0.11 : 0.16);
          vx *= 0.62;
          vz *= 0.62;
        } else {
          vy = 0;
          grounded = true;
        }
      }
    } else {
      groundTimer += stepDt;

      const slideDecay = Math.exp(-5.4 * stepDt);
      vx *= slideDecay;
      vz *= slideDecay;
      x += vx * stepDt + (config.targetLandPos.x - x) * Math.min(1, 3.6 * stepDt);
      z += vz * stepDt + (config.targetLandPos.z - z) * Math.min(1, 3.6 * stepDt);

      if (handsTied) {
        // Stunned shoulder/face concrete impact + prone lie (~7.5s) -> slow shoulder roll to knees
        const stunnedDur = Math.max(4.5, recoveryStart - impactTime - 2.6);
        const riseProgress = clamp((groundTimer - stunnedDur) / 3.4, 0, 1);
        const riseSmooth = riseProgress * riseProgress * (3 - 2 * riseProgress);

        // Shoulder/face tumble rebound -> flat prone/side stunned slump -> kneeling pushup
        const desiredRootRx = THREE.MathUtils.lerp(
          -1.36 + (groundTimer < 0.45 ? Math.sin(groundTimer * Math.PI * 2.2) * 0.14 : 0),
          -0.22,
          riseSmooth,
        );
        const desiredRootRz = THREE.MathUtils.lerp(-0.46, 0.0, riseSmooth);
        rootVrx += (-28 * (rootRx - desiredRootRx) - 8.5 * rootVrx) * stepDt;
        rootVry += (-18 * (rootRy - finalYaw) - 7.5 * rootVry) * stepDt;
        rootVrz += (-28 * (rootRz - desiredRootRz) - 8.5 * rootVrz) * stepDt;
        rootRx = clamp(rootRx + rootVrx * stepDt, -1.48, 0.3);
        rootRy += rootVry * stepDt;
        rootRz = clamp(rootRz + rootVrz * stepDt, -0.78, 0.45);

        // Keep horizontal prone torso, shoulders & sacked head cleanly above concrete deck (no underground clipping)
        const bounceH = groundTimer < 0.35 ? Math.sin((groundTimer / 0.35) * Math.PI) * 0.06 : 0;
        y = groundY + THREE.MathUtils.lerp(0.36, 0.05, riseSmooth) + bounceH;
        hipsOffsetY = THREE.MathUtils.lerp(0.0, -0.18, riseSmooth);

        const weakBreath = Math.sin(groundTimer * 3.1) * 0.045;
        stepJointSpring(joints.spine, -0.14 - riseSmooth * 0.14 + weakBreath, 0.12 * (1 - riseSmooth), 0.16 * (1 - riseSmooth), JOINT_LIMITS.spine, stepDt);
        stepJointSpring(joints.chest, -0.15 + riseSmooth * 0.06 + weakBreath, 0.15 * (1 - riseSmooth), 0.18 * (1 - riseSmooth), JOINT_LIMITS.chest, stepDt);
        stepJointSpring(joints.neck, 0.18 - riseSmooth * 0.22, 0.26 * (1 - riseSmooth) + Math.sin(groundTimer * 1.1) * 0.08, 0.14 * (1 - riseSmooth), JOINT_LIMITS.neck, stepDt);
        stepJointSpring(joints.head, 0.22 + riseSmooth * 0.06, 0.32 * (1 - riseSmooth) + Math.sin(groundTimer * 0.9) * 0.1, 0.16 * (1 - riseSmooth), JOINT_LIMITS.head, stepDt);

        stepJointSpring(joints.leftShoulder, -0.14, -0.14, 0, JOINT_LIMITS.leftShoulder, stepDt);
        stepJointSpring(joints.leftUpperArm, -0.66, -0.96, 0.14, JOINT_LIMITS.leftUpperArm, stepDt);
        stepJointSpring(joints.leftForearm, 0.90, 0, 0, JOINT_LIMITS.leftForearm, stepDt);
        stepJointSpring(joints.leftHand, 0.12, -0.25, 0.18, JOINT_LIMITS.leftHand, stepDt);

        stepJointSpring(joints.rightShoulder, -0.14, 0.14, 0, JOINT_LIMITS.rightShoulder, stepDt);
        stepJointSpring(joints.rightUpperArm, -0.66, 0.96, -0.14, JOINT_LIMITS.rightUpperArm, stepDt);
        stepJointSpring(joints.rightForearm, 0.90, 0, 0, JOINT_LIMITS.rightForearm, stepDt);
        stepJointSpring(joints.rightHand, 0.12, 0.25, -0.18, JOINT_LIMITS.rightHand, stepDt);

        // Legs sprawled behind while stunned, tucking under to kneel as riseSmooth advances
        stepJointSpring(joints.leftThigh, THREE.MathUtils.lerp(0.18, -0.16, riseSmooth), 0.12, -0.16, JOINT_LIMITS.leftThigh, stepDt);
        stepJointSpring(joints.leftShin, THREE.MathUtils.lerp(-0.42, -1.48, riseSmooth), 0, 0, JOINT_LIMITS.leftShin, stepDt);
        stepJointSpring(joints.leftFoot, THREE.MathUtils.lerp(0.45, 0.35, riseSmooth), 0, 0, JOINT_LIMITS.leftFoot, stepDt);

        stepJointSpring(joints.rightThigh, THREE.MathUtils.lerp(0.38, 1.24, riseSmooth), -0.12, 0.18, JOINT_LIMITS.rightThigh, stepDt);
        stepJointSpring(joints.rightShin, THREE.MathUtils.lerp(-0.68, -1.36, riseSmooth), 0, 0, JOINT_LIMITS.rightShin, stepDt);
        stepJointSpring(joints.rightFoot, THREE.MathUtils.lerp(0.35, 0.14, riseSmooth), 0, 0, JOINT_LIMITS.rightFoot, stepDt);
      } else {
        y = groundY + (Math.abs(rootRx) + Math.abs(rootRz)) * 0.16;

        const postImpactPhase = clamp(groundTimer / 0.65, 0, 1);
        const targetHipsOff = postImpactPhase < 0.45 ? -0.26 : -0.20;
        const hipsAcc = -52 * (hipsOffsetY - targetHipsOff) - 10.5 * hipsOffsetVy;
        hipsOffsetVy += hipsAcc * stepDt;
        hipsOffsetY = clamp(hipsOffsetY + hipsOffsetVy * stepDt, -0.30, 0.05);

        const settleAlpha = clamp(groundTimer / 0.55, 0, 1);
        const desiredRootRx = -0.10 * (1 - settleAlpha);
        const desiredRootRz = -0.06 * (1 - settleAlpha);
        rootVrx += (-36 * (rootRx - desiredRootRx) - 10.0 * rootVrx) * stepDt;
        rootVry += (-22 * (rootRy - finalYaw) - 8.5 * rootVry) * stepDt;
        rootVrz += (-36 * (rootRz - desiredRootRz) - 10.0 * rootVrz) * stepDt;
        rootRx = clamp(rootRx + rootVrx * stepDt, -0.42, 0.35);
        rootRy += rootVry * stepDt;
        rootRz = clamp(rootRz + rootVrz * stepDt, -0.42, 0.35);

        const brace = clamp(groundTimer / 0.75, 0, 1);
        const staggerBreath = Math.sin(groundTimer * 3.4) * 0.04;

        stepJointSpring(joints.spine, -0.42 + brace * 0.16 + staggerBreath, 0.06 * (1 - brace), -0.08 * (1 - brace), JOINT_LIMITS.spine, stepDt);
        stepJointSpring(joints.chest, -0.46 + brace * 0.22 + staggerBreath, 0.05, -0.06 * (1 - brace), JOINT_LIMITS.chest, stepDt);
        stepJointSpring(joints.neck, -0.16 + brace * 0.26, 0.12 * Math.sin(groundTimer * 1.3), 0, JOINT_LIMITS.neck, stepDt);
        stepJointSpring(joints.head, -0.20 + brace * 0.34, 0.16 * Math.sin(groundTimer * 1.1), 0.08 * (1 - brace), JOINT_LIMITS.head, stepDt);

        stepJointSpring(joints.leftShoulder, 0.12, 0.08, 0.16, JOINT_LIMITS.leftShoulder, stepDt);
        stepJointSpring(joints.leftUpperArm, 0.85 + brace * 0.22, 0.22, -0.32 + brace * 0.08, JOINT_LIMITS.leftUpperArm, stepDt);
        stepJointSpring(joints.leftForearm, 0.72 - brace * 0.22, 0, 0, JOINT_LIMITS.leftForearm, stepDt);
        stepJointSpring(joints.leftHand, -0.32, 0, 0, JOINT_LIMITS.leftHand, stepDt);

        stepJointSpring(joints.rightShoulder, 0.12, -0.08, -0.16, JOINT_LIMITS.rightShoulder, stepDt);
        stepJointSpring(joints.rightUpperArm, 0.78 + brace * 0.18, -0.24, 0.36 - brace * 0.1, JOINT_LIMITS.rightUpperArm, stepDt);
        stepJointSpring(joints.rightForearm, 0.68 - brace * 0.16, 0, 0, JOINT_LIMITS.rightForearm, stepDt);
        stepJointSpring(joints.rightHand, -0.28, 0, 0, JOINT_LIMITS.rightHand, stepDt);

        stepJointSpring(joints.leftThigh, -0.16, 0.08, -0.12, JOINT_LIMITS.leftThigh, stepDt);
        stepJointSpring(joints.leftShin, -1.48, 0, 0, JOINT_LIMITS.leftShin, stepDt);
        stepJointSpring(joints.leftFoot, 0.35, 0, 0, JOINT_LIMITS.leftFoot, stepDt);

        stepJointSpring(joints.rightThigh, 1.24, -0.10, 0.12, JOINT_LIMITS.rightThigh, stepDt);
        stepJointSpring(joints.rightShin, -1.36, 0, 0, JOINT_LIMITS.rightShin, stepDt);
        stepJointSpring(joints.rightFoot, 0.14, 0, 0, JOINT_LIMITS.rightFoot, stepDt);
      }
    }

    // Smooth ragdoll -> keyframe recovery blend after recoveryStart
    const recAlpha = clamp((t - recoveryStart) / Math.max(0.5, duration - recoveryStart), 0, 1);
    const ragdollWeight = 1 - recAlpha * recAlpha * (3 - 2 * recAlpha);

    const boneRotations: Partial<Record<StandardBoneName, BoneEulerPose>> = {};
    for (const j of RAGDOLL_JOINTS) {
      const st = joints[j];
      boneRotations[j] = { x: st.x, y: st.y, z: st.z };
    }

    samples.push({
      time: t,
      grounded,
      justImpacted,
      impactTime,
      impactSpeed,
      pos: { x, y, z },
      vel: { x: vx, y: vy, z: vz },
      rootRot: { x: rootRx, y: rootRy, z: rootRz },
      hipsOffsetY,
      ragdollWeight,
      handsTied,
      boneRotations,
    });
  }

  const sampleAt = (localT: number): RagdollSample => {
    const clamped = clamp(localT, 0, duration);
    const idxFloat = clamped / stepDt;
    const i0 = Math.min(samples.length - 1, Math.floor(idxFloat));
    const i1 = Math.min(samples.length - 1, i0 + 1);
    const u = idxFloat - i0;
    const a = samples[i0];
    const b = samples[i1];
    if (i0 === i1 || u < 0.001) return a;

    const lerp = (p: number, q: number) => p + (q - p) * u;
    const blendedBones: Partial<Record<StandardBoneName, BoneEulerPose>> = {};
    for (const j of RAGDOLL_JOINTS) {
      const ba = a.boneRotations[j];
      const bb = b.boneRotations[j];
      if (ba && bb) {
        blendedBones[j] = {
          x: lerp(ba.x, bb.x),
          y: lerp(ba.y, bb.y),
          z: lerp(ba.z, bb.z),
        };
      }
    }

    return {
      time: clamped,
      grounded: u < 0.5 ? a.grounded : b.grounded,
      justImpacted: a.justImpacted || b.justImpacted,
      impactTime: a.impactTime,
      impactSpeed: Math.max(a.impactSpeed, b.impactSpeed),
      pos: {
        x: lerp(a.pos.x, b.pos.x),
        y: lerp(a.pos.y, b.pos.y),
        z: lerp(a.pos.z, b.pos.z),
      },
      vel: {
        x: lerp(a.vel.x, b.vel.x),
        y: lerp(a.vel.y, b.vel.y),
        z: lerp(a.vel.z, b.vel.z),
      },
      rootRot: {
        x: lerp(a.rootRot.x, b.rootRot.x),
        y: lerp(a.rootRot.y, b.rootRot.y),
        z: lerp(a.rootRot.z, b.rootRot.z),
      },
      hipsOffsetY: lerp(a.hipsOffsetY, b.hipsOffsetY),
      ragdollWeight: lerp(a.ragdollWeight, b.ragdollWeight),
      handsTied,
      boneRotations: blendedBones,
    };
  };

  return {
    samples,
    dt: stepDt,
    duration,
    impactTime,
    sampleAt,
  };
}

/**
 * Applies a sampled ragdoll pose onto a 21-bone SkinnedMesh skeleton, blending smoothly
 * over any underlying AnimationMixer pose using `sample.ragdollWeight`.
 */
export function applyRagdollPoseToBones(
  bones: Record<StandardBoneName, THREE.Bone>,
  restPositions: Record<StandardBoneName, readonly [number, number, number]>,
  sample: RagdollSample,
  weightOverride?: number,
): void {
  const w = clamp(weightOverride ?? sample.ragdollWeight, 0, 1);
  if (w <= 0.001) return;

  const restHipY = restPositions.hips[1];
  bones.hips.position.y = THREE.MathUtils.lerp(
    bones.hips.position.y,
    restHipY + sample.hipsOffsetY,
    w,
  );

  for (const j of RAGDOLL_JOINTS) {
    const pose = sample.boneRotations[j];
    const bone = bones[j];
    if (!pose || !bone) continue;
    bone.rotation.x = THREE.MathUtils.lerp(bone.rotation.x, pose.x, w);
    bone.rotation.y = THREE.MathUtils.lerp(bone.rotation.y, pose.y, w);
    bone.rotation.z = THREE.MathUtils.lerp(bone.rotation.z, pose.z, w);
  }
}
