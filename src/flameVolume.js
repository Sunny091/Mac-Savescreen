import {
  Data3DTexture, GLSL3, LinearFilter, Mesh, NoBlending, OrthographicCamera,
  PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, Vector3, Vector4, WebGLRenderer,
} from "three";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";

const breeze = new ImprovedNoise();
export const ATLAS_SIZE = 512;

// A repeatable, trilinearly filtered 3D field. Each channel perturbs a
// different axis. Drift the field upward through the gas, not across the art.
function turbulence() {
  const size = 32;
  const data = new Uint8Array(size ** 3 * 4);
  let seed = 97;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const field = new Data3DTexture(data, size, size, size);
  field.wrapS = field.wrapT = field.wrapR = RepeatWrapping;
  field.minFilter = field.magFilter = LinearFilter;
  field.needsUpdate = true;
  return field;
}

const fragmentShader = `
  precision highp sampler3D;
  uniform sampler3D field;
  uniform vec4 shape; // patch aspect, turbulence, flame height, twist
  uniform vec3 drift;
  uniform vec3 air;   // sideways and depth lean, heat
  in vec2 point;
  out vec4 color;

  vec3 eddy(vec3 p) {
    return texture(field, p / 32.0).rgb * 2.0 - 1.0;
  }

  void main() {
    float rough = shape.y;
    float span = mix(.18, .32, rough);
    float x = (point.x - .5) * shape.x;
    float y = point.y * 1.28;
    if (rough < .1 && abs(x) > .19) {
      color = vec4(0., 0., 0., 1.);
      return;
    }
    float light = 0.0;
    float transmission = 1.0;

    // Integrate emission from front to back. The slightly elevated viewpoint
    // lets a tongue leaning toward us appear shorter and overlap the hot core.
    for (int i = 0; i < 36; ++i) {
      float z = span * (1.0 - (float(i) + .5) / 18.0);
      vec3 p = vec3(x, y, z);
      p.xy *= 1.0 - .19 * z;
      p.y += .20 * z;
      float h = max(0.0, p.y / shape.z);
      float freeTip = smoothstep(.02, .62, h);
      vec3 q = p * vec3(5.5, 3.7, 5.5);
      vec3 roll = eddy(q + drift);
      vec3 detail = eddy(q * 2.35 + drift * 2.0 + .55 * roll);
      vec3 curl = roll + .26 * detail;
      vec2 axis = p.xz - air.xy * h * h;
      axis += curl.xz * (.016 + .135 * rough) * (.18 + freeTip);
      h += curl.y * (.018 + .15 * rough) * (.16 + freeTip);

      // A twisting, elliptical hot shell around cooler unburned gas. Keep the
      // foot at the wick. Wood separates into smaller tongues above the logs.
      float angle = shape.w + h * (1.2 + 2.1 * rough) + roll.z * rough;
      float c = cos(angle), s = sin(angle);
      vec2 section = mat2(c, s, -s, c) * axis;
      float density;
      if (rough < .1) {
        float width = .134 * pow(max(.0, 1.0 - h), 1.08)
                    * (.25 + .75 * smoothstep(-.12, .25, h));
        float d = length(section * vec2(1., 1.18)) / max(.004, width);
        float core = (1.0 - smoothstep(.0, .32, h)) * (1.0 - smoothstep(.1, .65, d));
        density = (1.0 - smoothstep(.67, 1.13, d)) * (1.0 - .96 * core);
      } else {
        // Thin luminous folds are brightest edge-on. Two shorter, offset
        // plumes feed the base without turning the entire volume white.
        float width = .125 * max(.0, 1.0 - h) + .005;
        float sheet = length(section * vec2(1.42, .84)) - width;
        density = .72 * exp(-abs(sheet) / .016) + .15 * (1. - smoothstep(-.04, .02, sheet));
        float side = length((axis - vec2(.128, .05) - .04 * roll.yz) * vec2(1.4, 1.0));
        float back = length((axis + vec2(.12, .046) + .04 * roll.zx) * vec2(1.1, 1.0));
        density += .76 * exp(-abs(side - .082 * (1. - h * 1.65 + .35 * roll.x)) / .019);
        density += .80 * exp(-abs(back - .085 * (1. - h * 1.95 - .38 * roll.z)) / .018);
        density *= max(.0, 1.0 + .48 * detail.y + .55 * roll.x);
      }
      density *= smoothstep(-.015, .07, y) * (1.0 - smoothstep(.83, 1.02, h));
      float heat = (1.0 - .46 * h) * (1.0 + .16 * air.z);
      light += transmission * density * heat;
      transmission *= 1.0 - .055 * density;
    }

    // The canvas adds this radiance to the fixed amber light in the painting.
    float e = light * (rough < .1 ? .115 : rough < .9 ? .29 : .137);
    vec3 emission = vec3(.42 * (1.0 - exp(-5.0 * e)),
                         .80 * (1.0 - exp(-1.3 * e)),
                         smoothstep(.12, rough > .9 ? 1.65 : 1.25, e));
    color = vec4(emission, 1.0);
  }
`;

// One small offscreen renderer per document, shared by every light. Only
// the painted flame patches are rendered in 3D, never a full desktop buffer.
function createRenderer() {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", {
    alpha: false, antialias: false, depth: false, powerPreference: "low-power",
  });
  if (!context) return null;
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.setSize(ATLAS_SIZE, ATLAS_SIZE, false);
  renderer.autoClear = false;
  const uniforms = {
    field: { value: turbulence() },
    shape: { value: new Vector4() },
    air: { value: new Vector3() },
    drift: { value: new Vector3() },
  };
  const material = new ShaderMaterial({
    glslVersion: GLSL3, uniforms, fragmentShader, depthTest: false, depthWrite: false,
    blending: NoBlending,
    vertexShader: `
      out vec2 point;
      void main() {
        point = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }
    `,
  });
  const scene = new Scene();
  scene.add(new Mesh(new PlaneGeometry(2, 2), material));
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  renderer.compile(scene, camera);
  return { renderer, scene, camera, uniforms };
}

let shared;
export function volumeRenderer() {
  if (shared === undefined) shared = createRenderer();
  return shared?.renderer.getContext().isContextLost() ? null : shared;
}

// Both wind components and heat change continuously, but not periodically.
// Most of a candle's life is quiet. A passing draught bends just the free tip.
export function conditions(seconds, seed, rough) {
  const t = seconds * (1.05 + rough * .61);
  const gust = Math.max(0, breeze.noise(t * .23, seed, 2)) ** 2;
  const movement = .095 + .105 * rough + .26 * gust;
  const x = movement * breeze.noise(t * .82, seed, 3);
  const z = movement * 1.6 * breeze.noise(t * .94, seed, 8);
  const heat = breeze.noise(t * 1.6, seed, 14) + .32 * breeze.noise(t * 3.7, seed, 6);
  const height = .96 + heat * (.095 + .18 * rough) - .28 * Math.hypot(x, z);
  const twist = seed + 1.45 * breeze.noise(t * .59, seed, 21);
  return { x, z, heat, height, twist, t };
}

// Close the airflow path, not the rendered image: a video dissolve would
// show two flame tips. The repeating density field rises by whole tiles.
export function loopConditions(seconds, seed, rough, period) {
  const t = seconds % period;
  const motion = conditions(t, seed, rough);
  const u = Math.max(0, 1 - (period - t) / 2);
  if (u > 0) {
    const next = conditions(t - period, seed, rough);
    const blend = u * u * (3 - 2 * u);
    for (const key of ["x", "z", "heat", "height", "twist"]) {
      motion[key] += (next[key] - motion[key]) * blend;
    }
  }
  const angle = 2 * Math.PI * t / period;
  const rises = Math.max(1, Math.round(period * 2.35 * (1.05 + rough * .61) / 32));
  motion.flow = [seed + Math.sin(angle), -32 * rises * t / period, seed + Math.cos(angle)];
  return motion;
}

export function drawVolume(gpu, tile, motion) {
  const { renderer, scene, camera, uniforms } = gpu;
  const { x, z, heat, height, twist, t } = motion;
  const { left, top, width, height: rows, aspect, rough, seed } = tile;
  uniforms.shape.value.set(aspect, rough, height, twist);
  uniforms.air.value.set(x, z, heat);
  // Wrap only integral periods of the texture before converting to GPU floats.
  if (motion.flow) uniforms.drift.value.fromArray(motion.flow);
  else uniforms.drift.value.set((seed + .23 * t) % 32, (-2.35 * t) % 32, (seed - .32 * t) % 32);
  renderer.setViewport(left, ATLAS_SIZE - top - rows, width, rows);
  renderer.render(scene, camera);
}
