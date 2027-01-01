import * as THREE from 'three';

export type GfxMode = 'full' | 'low' | 'off';

const POST_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const POST_FRAG = `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uTime;
uniform float uGrain;
uniform float uDither;
uniform float uChroma;
uniform float uOutline;
uniform float uWobble;
uniform float uNear;
uniform float uFar;
uniform float uExposure;
varying vec2 vUv;

float linearDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}

float bayer(vec2 p) {
  int x = int(mod(p.x, 4.0));
  int y = int(mod(p.y, 4.0));
  int i = x + y * 4;
  float m[16];
  m[0]=0.0; m[1]=8.0; m[2]=2.0; m[3]=10.0;
  m[4]=12.0; m[5]=4.0; m[6]=14.0; m[7]=6.0;
  m[8]=3.0; m[9]=11.0; m[10]=1.0; m[11]=9.0;
  m[12]=15.0; m[13]=7.0; m[14]=13.0; m[15]=5.0;
  float v = 0.0;
  for (int k = 0; k < 16; k++) if (k == i) v = m[k];
  return v / 16.0;
}

vec3 rrtAndOdtFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}

vec3 aces(vec3 color) {
  const mat3 inMat = mat3(
    vec3(0.59719, 0.07600, 0.02840),
    vec3(0.35458, 0.90834, 0.13383),
    vec3(0.04823, 0.01566, 0.83777)
  );
  const mat3 outMat = mat3(
    vec3(1.60475, -0.10208, -0.00327),
    vec3(-0.53108, 1.10813, -0.07276),
    vec3(-0.07367, -0.00605, 1.07602)
  );
  color *= uExposure / 0.6;
  color = inMat * color;
  color = rrtAndOdtFit(color);
  color = outMat * color;
  return clamp(color, 0.0, 1.0);
}

vec3 linearToSrgb(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

void main() {
  vec2 uv = vUv;
  uv.x += sin(uv.y * 90.0 + uTime * 7.0) * uWobble;
  uv.y += sin(uTime * 1.7) * uWobble * 0.35;

  vec2 chroma = vec2(uChroma, 0.0);
  vec3 col;
  col.r = texture2D(tColor, uv + chroma).r;
  col.g = texture2D(tColor, uv).g;
  col.b = texture2D(tColor, uv - chroma).b;

  float d = linearDepth(texture2D(tDepth, uv).r);
  float dx = abs(d - linearDepth(texture2D(tDepth, uv + vec2(uTexel.x, 0.0)).r));
  float dy = abs(d - linearDepth(texture2D(tDepth, uv + vec2(0.0, uTexel.y)).r));
  float edge = smoothstep(0.08, 0.45, dx + dy);
  col *= 1.0 - edge * uOutline;

  // Scene target is linear and untonemapped. Grade it the same way the
  // direct renderer path does, then lay the tape effects on top.
  col = linearToSrgb(aces(col));

  float g = fract(sin(dot(uv * vec2(127.1, 311.7) + uTime, vec2(12.9898, 78.233))) * 43758.5453);
  col += (g - 0.5) * uGrain;

  float levels = 24.0;
  vec3 dithered = floor(col * levels + bayer(gl_FragCoord.xy) * uDither) / levels;
  col = mix(col, dithered, clamp(uDither, 0.0, 1.0));

  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  float sodium = smoothstep(0.42, 0.82, luma) * smoothstep(0.02, 0.18, col.r - col.b);
  col += vec3(0.05, 0.025, 0.0) * sodium;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export class TapeLook {
  mode: GfxMode = 'full';
  sceneCalls = 0;
  sceneTriangles = 0;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private target: THREE.WebGLRenderTarget;
  private postScene = new THREE.Scene();
  private postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private material: THREE.ShaderMaterial;
  private gradient: THREE.DataTexture;
  private toonCache = new WeakMap<THREE.Material, THREE.MeshToonMaterial>();

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.gradient = makeGradient();
    const depth = new THREE.DepthTexture(1, 1);
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthTexture: depth,
    });
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: depth },
        uTexel: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 0 },
        uGrain: { value: 0.07 },
        uDither: { value: 0.85 },
        uChroma: { value: 0.0018 },
        uOutline: { value: 0.72 },
        uWobble: { value: 0.0012 },
        uNear: { value: camera.near },
        uFar: { value: camera.far },
        uExposure: { value: renderer.toneMappingExposure },
      },
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.postScene.add(quad);
  }

  setMode(mode: GfxMode): void {
    this.mode = mode;
    const u = this.material.uniforms;
    if (mode === 'low') {
      u.uGrain.value = 0.025;
      u.uDither.value = 0.28;
      u.uChroma.value = 0.0005;
      u.uOutline.value = 0.36;
      u.uWobble.value = 0.0003;
    } else {
      u.uGrain.value = 0.045;
      u.uDither.value = 0.42;
      u.uChroma.value = 0.0012;
      u.uOutline.value = 0.52;
      u.uWobble.value = 0.0008;
    }
  }

  applyToon(root: THREE.Object3D): void {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const next = mats.map((m) => this.toToon(m));
      mesh.material = Array.isArray(mesh.material) ? next : next[0]!;
    });
  }

  private toToon(material: THREE.Material): THREE.Material {
    const maybeToon = material as THREE.MeshToonMaterial;
    if (maybeToon.isMeshToonMaterial) {
      maybeToon.gradientMap = this.gradient;
      return maybeToon;
    }
    const cached = this.toonCache.get(material);
    if (cached) return cached;
    const src = material as THREE.MeshStandardMaterial;
    if (!src.isMeshStandardMaterial) return material;
    const toon = new THREE.MeshToonMaterial({
      color: src.color,
      map: src.map,
      emissive: src.emissive,
      emissiveIntensity: Math.max(src.emissiveIntensity, src.emissive.getHex() ? 0.85 : 0),
      gradientMap: this.gradient,
      transparent: src.transparent,
      opacity: src.opacity,
      side: src.side,
      vertexColors: src.vertexColors,
    });
    toon.polygonOffset = src.polygonOffset;
    toon.polygonOffsetFactor = src.polygonOffsetFactor;
    toon.polygonOffsetUnits = src.polygonOffsetUnits;
    this.toonCache.set(material, toon);
    src.dispose();
    return toon;
  }

  resize(width: number, height: number): void {
    if (this.mode === 'off') {
      this.target.setSize(1, 1);
      return;
    }
    const scale = this.mode === 'full' ? 0.78 : this.mode === 'low' ? 0.65 : 1;
    const w = Math.max(2, Math.floor(width * scale));
    const h = Math.max(2, Math.floor(height * scale));
    this.target.setSize(w, h);
    this.material.uniforms.uTexel.value.set(1 / w, 1 / h);
  }

  render(time: number): void {
    if (this.mode === 'off') {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      this.sceneCalls = this.renderer.info.render.calls;
      this.sceneTriangles = this.renderer.info.render.triangles;
      return;
    }
    this.material.uniforms.uTime.value = time % 1000;
    this.material.uniforms.tColor.value = this.target.texture;
    this.material.uniforms.tDepth.value = this.target.depthTexture;
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(this.scene, this.camera);
    this.sceneCalls = this.renderer.info.render.calls;
    this.sceneTriangles = this.renderer.info.render.triangles;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
  }
}

function makeGradient(): THREE.DataTexture {
  const data = new Uint8Array([78, 78, 78, 255, 132, 132, 132, 255, 196, 196, 196, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

export interface GameSettings {
  gfx: GfxMode;
  profanity: boolean;
  touchSens: number;
  mouseSens: number;
  masterVol: number;
  sfxVol: number;
  voiceVol: number;
  muted: boolean;
}

const SETTINGS_KEY = 'comedown_settings_v1';

export function defaultSettings(mobile = false): GameSettings {
  return {
    gfx: mobile ? 'low' : 'full',
    profanity: true,
    touchSens: 1,
    mouseSens: 1,
    masterVol: 1,
    sfxVol: 1,
    voiceVol: 1,
    muted: false,
  };
}

export function clampTouchSens(value: unknown): number {
  return Math.round(clampRange(value, 0.5, 2, 1) * 10) / 10;
}

export function clampMouseSens(value: unknown): number {
  return Math.round(clampRange(value, 0.4, 2.5, 1) * 10) / 10;
}

export function clampVolume(value: unknown, fallback = 1): number {
  return clampRange(value, 0, 1, fallback);
}

function clampRange(value: unknown, min: number, max: number, fallback: number): number {
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

function settingsAreMobile(): boolean {
  return (
    typeof window !== 'undefined' &&
    (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0)
  );
}

export function loadSettings(): GameSettings {
  const mobile = settingsAreMobile();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings(mobile);
    const data = JSON.parse(raw) as Partial<GameSettings> | null;
    if (!data || typeof data !== 'object' || Array.isArray(data)) return defaultSettings(mobile);
    const gfx = data.gfx === 'low' || data.gfx === 'off' || data.gfx === 'full' ? data.gfx : mobile ? 'low' : 'full';
    return {
      gfx,
      profanity: data.profanity !== false,
      touchSens: clampTouchSens(data.touchSens ?? 1),
      mouseSens: clampMouseSens(data.mouseSens ?? 1),
      masterVol: clampVolume(data.masterVol ?? 1),
      sfxVol: clampVolume(data.sfxVol ?? 1),
      voiceVol: clampVolume(data.voiceVol ?? 1),
      muted: data.muted === true,
    };
  } catch {
    return defaultSettings(mobile);
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Private mode and blocked storage should not break the settings UI.
  }
}
