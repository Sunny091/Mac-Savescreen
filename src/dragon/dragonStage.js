import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

// Hybrid scene: a transparent WebGL canvas that renders the 3D dragon over the
// DOM/CSS plaque. The choreography (GSAP) drives `api.rig` (position/rotation/
// scale), toggles fire with `api.setFire`, and opens the jaw with `api.setJaw`.
const MODEL_URL = "/dragon_flying_test.glb";

export function createDragonStage(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0, 13);
  camera.lookAt(0, 0, 0);

  // procedural environment for soft PBR reflections (no asset needed)
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  // --- cinematic lighting: cool key + cold backlight + warm ember accent ---
  const hemi = new THREE.HemisphereLight(0x7f97ba, 0x05070b, 0.55);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xcfe0f4, 1.5);
  key.position.set(-5, 8, 6);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0x4f73a6, 1.1);
  rim.position.set(4, 1, -8);
  scene.add(rim);

  // warm light that lives at the dragon's mouth; flares up while breathing fire
  const ember = new THREE.PointLight(0xff7a2e, 0, 14, 2);
  scene.add(ember);

  // ---- dragon rig (GSAP moves this group; clip motion plays inside) ----
  const rig = new THREE.Group();
  scene.add(rig);

  let mixer = null;
  let jawBone = null;
  let jawRestX = 0;
  let headBone = null;
  let forward = new THREE.Vector3(0, 0, 1); // mouth-forward in rig space
  let loaded = false;

  const clock = new THREE.Clock();

  // ---------------------------------------------------------------- fire jet
  const fireTex = makeFireTexture();
  const fireGroup = new THREE.Group();
  fireGroup.visible = false;
  scene.add(fireGroup);
  const fireSprites = [];
  const FIRE_N = 9;
  for (let i = 0; i < FIRE_N; i++) {
    const mat = new THREE.SpriteMaterial({
      map: fireTex,
      color: new THREE.Color().setHSL(0.06 - i * 0.004, 1, 0.6),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    const s = new THREE.Sprite(mat);
    const t = i / (FIRE_N - 1);
    s.position.set(0, 0, 0.5 + t * 3.4); // marched along breath direction
    s.userData.baseScale = 0.5 + t * 1.7;
    s.userData.t = t;
    fireSprites.push(s);
    fireGroup.add(s);
  }
  let firing = false;
  let fireLevel = 0; // 0..1 eased

  // ----------------------------------------------------------------- loaders
  const loader = new GLTFLoader();
  const readyPromise = new Promise((resolve, reject) => {
    loader.load(
      MODEL_URL,
      (gltf) => {
        const model = gltf.scene;

        // normalise: center at origin, scale so the longest side ~ 5 units
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 5 / maxDim;
        model.position.sub(center);
        const holder = new THREE.Group();
        holder.add(model);
        holder.scale.setScalar(scale);
        rig.add(holder);

        // mixer + the single baked flight/flap clip
        if (gltf.animations && gltf.animations.length) {
          mixer = new THREE.AnimationMixer(model);
          const action = mixer.clipAction(gltf.animations[0]);
          action.play();
        }

        // find jaw + head bones for fire origin and mouth opening
        model.traverse((o) => {
          if (o.isBone) {
            const n = (o.name || "").toLowerCase();
            if (!jawBone && /jaw|mandible|chin|lowerteeth/.test(n)) jawBone = o;
            if (!headBone && /head|skull/.test(n)) headBone = o;
          }
          if (o.isMesh) {
            o.frustumCulled = false;
            const m = o.material;
            // make the eyes glow
            if (m && /eye/i.test(m.name || "")) {
              m.emissive = new THREE.Color(0xff9a3c);
              m.emissiveIntensity = 1.4;
            }
          }
        });
        if (jawBone) jawRestX = jawBone.rotation.x;

        loaded = true;
        resolve(api);
      },
      undefined,
      (err) => reject(err),
    );
  });

  // ------------------------------------------------------------------ render
  const mouthWorld = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  let raf = 0;

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (mixer) mixer.update(dt);

    // jaw open is set externally via api.setJaw -> jawTarget
    if (jawBone) {
      jawBone.rotation.x = jawRestX + jawOpenCurrent * 0.6;
    }

    // ease fire level
    fireLevel += ((firing ? 1 : 0) - fireLevel) * Math.min(dt * 8, 1);

    // place the fire jet at the mouth, pointing along the rig's forward
    if (loaded) {
      if (headBone) headBone.getWorldPosition(mouthWorld);
      else rig.getWorldPosition(mouthWorld);
      // nudge toward the snout along forward
      tmp.copy(forward).applyQuaternion(rig.quaternion).multiplyScalar(2.4);
      mouthWorld.add(tmp);
      fireGroup.position.copy(mouthWorld);
      fireGroup.quaternion.copy(rig.quaternion);
      ember.position.copy(mouthWorld);
      ember.intensity = fireLevel * 6;

      fireGroup.visible = fireLevel > 0.02;
      const time = performance.now() * 0.001;
      for (const s of fireSprites) {
        const flick = 0.7 + 0.3 * Math.sin(time * 22 + s.userData.t * 9);
        const taper = 1 - s.userData.t * 0.15;
        s.material.opacity = fireLevel * taper * flick;
        const sc = s.userData.baseScale * (0.85 + 0.3 * flick) * (0.6 + fireLevel * 0.6);
        s.scale.setScalar(sc);
      }
    }

    renderer.render(scene, camera);
  }
  frame();

  // jaw easing
  let jawTarget = 0;
  let jawOpenCurrent = 0;
  (function jawTick() {
    jawOpenCurrent += (jawTarget - jawOpenCurrent) * 0.18;
    setTimeout(jawTick, 16);
  })();

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();

  const api = {
    THREE,
    scene,
    camera,
    rig,
    ready: readyPromise,
    setFire(on) {
      firing = !!on;
    },
    setJaw(open) {
      jawTarget = Math.max(0, Math.min(1, open));
    },
    setForward(x, y, z) {
      forward.set(x, y, z).normalize();
    },
    isLoaded: () => loaded,
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      renderer.dispose();
      pmrem.dispose();
    },
  };
  return api;
}

// soft radial fire blob texture (no asset file)
function makeFireTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,245,1)");
  g.addColorStop(0.25, "rgba(255,214,140,0.95)");
  g.addColorStop(0.55, "rgba(255,122,44,0.6)");
  g.addColorStop(1, "rgba(150,40,10,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
