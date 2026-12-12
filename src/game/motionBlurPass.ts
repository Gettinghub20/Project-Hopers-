import * as THREE from 'three';
import type { Ps2FilterMode } from './types';

export function getPs2QuantizeSteps(mode: Ps2FilterMode): number {
  if (mode === 'off') return 0;
  if (mode === 'light') return 68;
  return 44;
}

export class MotionBlurCompositor {
  private target: THREE.WebGLRenderTarget;
  private quadScene: THREE.Scene;
  private quadCamera: THREE.OrthographicCamera;
  private quadMesh: THREE.Mesh;
  private material: THREE.ShaderMaterial;

  constructor(width: number, height: number) {
    this.target = new THREE.WebGLRenderTarget(
      Math.max(1, width),
      Math.max(1, height),
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
      },
    );

    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: this.target.texture },
        uBlurDir: { value: new THREE.Vector2(0, 0) },
        uRadialStrength: { value: 0 },
        uVignette: { value: 0.42 },
        uQuantize: { value: 44.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 uBlurDir;
        uniform float uRadialStrength;
        uniform float uVignette;
        uniform float uQuantize;
        varying vec2 vUv;

        void main() {
          vec2 toCenter = vUv - vec2(0.5);
          vec2 velocity = uBlurDir + toCenter * uRadialStrength;
          vec3 col;
          if (abs(velocity.x) + abs(velocity.y) > 0.0004) {
            vec3 accum = vec3(0.0);
            const int SAMPLES = 6;
            for (int i = 0; i < SAMPLES; i++) {
              float t = (float(i) / float(SAMPLES - 1)) - 0.5;
              vec2 sampleUv = clamp(vUv + velocity * t, vec2(0.002), vec2(0.998));
              accum += texture2D(tDiffuse, sampleUv).rgb;
            }
            col = accum / float(SAMPLES);
          } else {
            col = texture2D(tDiffuse, vUv).rgb;
          }

          // Moody vignette (scaled by filter mode)
          if (uVignette > 0.001) {
            float dist = length(toCenter);
            float vig = smoothstep(0.35, 0.90, dist);
            col *= (1.0 - vig * uVignette);
          }

          // Clean flat PS2 color quantization without Bayer ordered dithering
          if (uQuantize > 1.0) {
            col = clamp(floor(col * uQuantize + 0.5) / uQuantize, 0.0, 1.0);
          } else {
            col = clamp(col, 0.0, 1.0);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    const geo = new THREE.PlaneGeometry(2, 2);
    this.quadMesh = new THREE.Mesh(geo, this.material);
    this.quadScene.add(this.quadMesh);
  }

  public resize(width: number, height: number): void {
    this.target.setSize(Math.max(1, width), Math.max(1, height));
  }

  public render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    blurX: number,
    blurY: number,
    radialStrength: number,
    vignetteStrength: number,
    enabled: boolean,
    ps2Filter: Ps2FilterMode = 'full',
  ): void {
    if (!enabled) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      return;
    }

    const quantizeSteps = getPs2QuantizeSteps(ps2Filter);
    const effectiveVignette =
      ps2Filter === 'off'
        ? 0
        : ps2Filter === 'light'
          ? vignetteStrength * 0.6
          : vignetteStrength;

    this.material.uniforms.uBlurDir.value.set(blurX, blurY);
    this.material.uniforms.uRadialStrength.value = radialStrength;
    this.material.uniforms.uVignette.value = effectiveVignette;
    this.material.uniforms.uQuantize.value = quantizeSteps;

    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);

    renderer.setRenderTarget(null);
    renderer.render(this.quadScene, this.quadCamera);
  }

  public dispose(): void {
    this.target.dispose();
    this.quadMesh.geometry.dispose();
    this.material.dispose();
  }
}
