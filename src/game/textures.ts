import * as THREE from 'three';

export interface Ps2ShaderUniforms {
  uVertexSnap: { value: number };
}

export interface MaterialLibrary {
  concrete: THREE.MeshStandardMaterial;
  rust: THREE.MeshStandardMaterial;
  hazard: THREE.MeshStandardMaterial;
  darkIron: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  ledgeRail: THREE.MeshStandardMaterial;
  setWetness: (wetness: number) => void;
  dispose: () => void;
}

function makeSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createPS2CanvasTexture(
  size: number,
  drawFn: (ctx: CanvasRenderingContext2D, size: number, rand: () => number) => void,
  seed: number,
  maxAnisotropy: number,
  isColorMap = true,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  drawFn(ctx, size, makeSeededRandom(seed));

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  // Crisp PS2 pixel grit
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = Math.min(4, maxAnisotropy);
  if (isColorMap) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function applyPs2VertexJitter(
  material: THREE.MeshStandardMaterial,
  uniforms: Ps2ShaderUniforms,
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uVertexSnap = uniforms.uVertexSnap;
    shader.vertexShader =
      'uniform float uVertexSnap;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        if (uVertexSnap > 0.001 && gl_Position.w > 0.45) {
          float grid = mix(380.0, 96.0, clamp(uVertexSnap, 0.0, 1.0));
          float snapFade = smoothstep(0.45, 2.2, gl_Position.w);
          vec2 ndc = gl_Position.xy / gl_Position.w;
          vec2 snappedNdc;
          snappedNdc.x = floor(grid * ndc.x + 0.5) / grid;
          snappedNdc.y = floor(grid * 0.75 * ndc.y + 0.5) / (grid * 0.75);
          gl_Position.xy = mix(ndc, snappedNdc, snapFade) * gl_Position.w;
        }`,
      );
  };
  material.customProgramCacheKey = () => 'ps2_vertex_snap_v3';
}

export function createMaterialLibrary(
  renderer: THREE.WebGLRenderer,
  ps2Uniforms: Ps2ShaderUniforms,
): MaterialLibrary {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const textures: THREE.Texture[] = [];

  const concreteColor = createPS2CanvasTexture(
    64,
    (ctx, s, rand) => {
      ctx.fillStyle = '#626872';
      ctx.fillRect(0, 0, s, s);
      // Grimy concrete blotches
      for (let i = 0; i < 420; i++) {
        const v = Math.floor(66 + rand() * 44);
        const a = 0.28 + rand() * 0.35;
        ctx.fillStyle = `rgba(${v},${v + 3},${v + 6},${a})`;
        ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 2, 2);
      }
      // Slab seams
      ctx.strokeStyle = 'rgba(20, 23, 28, 0.72)';
      ctx.lineWidth = 1;
      ctx.strokeRect(0.5, 0.5, s - 1, s - 1);
      ctx.beginPath();
      ctx.moveTo(0, s / 2);
      ctx.lineTo(s, s / 2);
      ctx.stroke();
      // Subtle damp water stain
      ctx.fillStyle = 'rgba(24, 32, 34, 0.26)';
      ctx.fillRect(8, 0, 10, s);
    },
    101,
    maxAniso,
  );
  concreteColor.repeat.set(2, 2);
  textures.push(concreteColor);

  const concreteBump = createPS2CanvasTexture(
    64,
    (ctx, s, rand) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 500; i++) {
        const v = Math.floor(96 + rand() * 68);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 2, 2);
      }
      ctx.strokeStyle = '#404040';
      ctx.strokeRect(0.5, 0.5, s - 1, s - 1);
    },
    102,
    maxAniso,
    false,
  );
  concreteBump.magFilter = THREE.LinearFilter;
  concreteBump.repeat.set(2, 2);
  textures.push(concreteBump);

  const rustColor = createPS2CanvasTexture(
    64,
    (ctx, s, rand) => {
      ctx.fillStyle = '#634133';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 480; i++) {
        const r = Math.floor(72 + rand() * 76);
        const g = Math.floor(38 + rand() * 38);
        const b = Math.floor(24 + rand() * 24);
        ctx.fillStyle = `rgba(${r},${g},${b},0.65)`;
        ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 3, 2);
      }
      // Rivet grid lines
      ctx.fillStyle = '#2c1f1c';
      for (let y = 4; y < s; y += 16) {
        ctx.fillRect(0, y, s, 1);
        for (let x = 6; x < s; x += 16) {
          ctx.fillRect(x, y - 2, 2, 2);
        }
      }
    },
    203,
    maxAniso,
  );
  rustColor.repeat.set(2, 2);
  textures.push(rustColor);

  const hazardColor = createPS2CanvasTexture(
    64,
    (ctx, s, rand) => {
      ctx.fillStyle = '#292b30';
      ctx.fillRect(0, 0, s, s);
      // Worn warning stripes
      ctx.fillStyle = '#b9782c';
      for (let x = -s; x < s * 2; x += 16) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 8, 0);
        ctx.lineTo(x - 12, s);
        ctx.lineTo(x - 20, s);
        ctx.closePath();
        ctx.fill();
      }
      // Scratches and grime
      for (let i = 0; i < 260; i++) {
        const v = Math.floor(24 + rand() * 38);
        ctx.fillStyle = `rgba(${v},${v},${v},0.5)`;
        ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 3, 2);
      }
    },
    305,
    maxAniso,
  );
  hazardColor.repeat.set(2, 1);
  textures.push(hazardColor);

  const plasterColor = createPS2CanvasTexture(
    64,
    (ctx, s, rand) => {
      ctx.fillStyle = '#737067';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 420; i++) {
        const v = Math.floor(78 + rand() * 48);
        ctx.fillStyle = `rgba(${v},${v - 2},${v - 7},0.5)`;
        ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 3, 3);
      }
      // Dark mold streaks
      ctx.fillStyle = 'rgba(26, 30, 24, 0.32)';
      ctx.fillRect(14, 0, 6, s);
      ctx.fillRect(42, 12, 8, s - 12);
    },
    409,
    maxAniso,
  );
  plasterColor.repeat.set(2, 2);
  textures.push(plasterColor);

  const darkIronColor = createPS2CanvasTexture(
    64,
    (ctx, s, rand) => {
      ctx.fillStyle = '#2d333b';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 320; i++) {
        const v = Math.floor(34 + rand() * 34);
        ctx.fillStyle = `rgba(${v},${v + 3},${v + 6},0.6)`;
        ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 2, 2);
      }
    },
    511,
    maxAniso,
  );
  textures.push(darkIronColor);

  const concrete = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: concreteColor,
    bumpMap: concreteBump,
    bumpScale: 0.045,
    roughness: 0.95,
    metalness: 0.02,
    flatShading: true,
  });

  const rust = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: rustColor,
    bumpMap: concreteBump,
    bumpScale: 0.05,
    roughness: 0.72,
    metalness: 0.42,
    flatShading: true,
  });

  const hazard = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: hazardColor,
    roughness: 0.65,
    metalness: 0.25,
    flatShading: true,
  });

  const darkIron = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: darkIronColor,
    roughness: 0.55,
    metalness: 0.58,
    flatShading: true,
  });

  const plaster = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: plasterColor,
    bumpMap: concreteBump,
    bumpScale: 0.05,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  });

  const ledgeRail = new THREE.MeshStandardMaterial({
    color: 0xd99b52,
    emissive: new THREE.Color(0x5a3412),
    emissiveIntensity: 0.45,
    roughness: 0.52,
    metalness: 0.45,
    flatShading: true,
  });

  const allMaterials = [concrete, rust, hazard, darkIron, plaster, ledgeRail];
  for (const mat of allMaterials) {
    applyPs2VertexJitter(mat, ps2Uniforms);
  }

  const dryTint = new THREE.Color(0xffffff);
  const wetConcreteTint = new THREE.Color(0xa6b0bc);
  const wetPlasterTint = new THREE.Color(0xb2b6bc);
  const wetRustTint = new THREE.Color(0xc2b6b0);
  const wetIronTint = new THREE.Color(0xc4ccd6);
  let lastWetness = -1;

  const setWetness = (rawWetness: number) => {
    const w = Math.max(0, Math.min(1, rawWetness));
    if (Math.abs(w - lastWetness) < 0.01) return;
    lastWetness = w;

    concrete.roughness = THREE.MathUtils.lerp(0.95, 0.24, w);
    concrete.bumpScale = THREE.MathUtils.lerp(0.045, 0.03, w);
    concrete.color.copy(dryTint).lerp(wetConcreteTint, w);

    plaster.roughness = THREE.MathUtils.lerp(0.92, 0.34, w);
    plaster.color.copy(dryTint).lerp(wetPlasterTint, w);

    rust.roughness = THREE.MathUtils.lerp(0.72, 0.26, w);
    rust.color.copy(dryTint).lerp(wetRustTint, w);

    darkIron.roughness = THREE.MathUtils.lerp(0.55, 0.18, w);
    darkIron.color.copy(dryTint).lerp(wetIronTint, w);

    hazard.roughness = THREE.MathUtils.lerp(0.65, 0.28, w);
    hazard.color.copy(dryTint).lerp(wetIronTint, w * 0.85);
  };

  return {
    concrete,
    rust,
    hazard,
    darkIron,
    plaster,
    ledgeRail,
    setWetness,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      allMaterials.forEach((m) => m.dispose());
    },
  };
}
