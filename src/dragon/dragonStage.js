import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

// Hybrid scene: a transparent WebGL canvas renders the 3D dragon over the DOM
// plaque. The director moves `api.rig` along a flight path and sets a look
// target; the rig eases (slerps) toward facing it, so the dragon banks/turns
// smoothly and never snaps. A depth-only occluder matched to the plaque lets
// the dragon pass *behind* it.
const MODEL_URL = "/dragon_flying_test.glb";
// model is authored facing -X; rotate it so its forward aligns with rig +Z
// (the axis a lookAt aims at the target). Tuned by screenshot.
const MODEL_YAW = -Math.PI / 2;
const UP = new THREE.Vector3(0, 1, 0);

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

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  scene.add(new THREE.HemisphereLight(0x7f97ba, 0x05070b, 0.55));
  const key = new THREE.DirectionalLight(0xcfe0f4, 1.5);
  key.position.set(-5, 8, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x4f73a6, 1.1);
  rim.position.set(4, 1, -8);
  scene.add(rim);
  const ember = new THREE.PointLight(0xff7a2e, 0, 16, 2);
  scene.add(ember);

  // rig (director moves it + sets lookTarget); orient pre-rotates the model
  const rig = new THREE.Group();
  const orient = new THREE.Group();
  orient.rotation.y = MODEL_YAW;
  rig.add(orient);
  scene.add(rig);

  // smooth facing
  const lookTarget = new THREE.Vector3(-1, 0, 0);
  const facingDummy = new THREE.Object3D();
  let facingSpeed = 5; // higher = snappier turns

  // depth-only occluder matched to the plaque so the dragon can go behind it
  const occluder = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ colorWrite: false }),
  );
  occluder.renderOrder = -1;
  occluder.visible = false;
  scene.add(occluder);
  let occluderEl = null;
  // only occlude while the dragon is actually behind the plaque plane — when
  // it's in front, an occluder would clip the big near/fire poses ("破圖")
  let occluderEnabled = true;

  let mixer = null;
  let jawBone = null;
  let jawRestX = 0;
  let headBone = null;
  let loaded = false;
  const clock = new THREE.Clock();

  // directed fire jet
  const fireTex = makeFireTexture();
  const fireSprites = [];
  const FIRE_N = 18;
  for (let i = 0; i < FIRE_N; i++) {
    const t = i / (FIRE_N - 1);
    const mat = new THREE.SpriteMaterial({
      map: fireTex,
      color: new THREE.Color().setHSL(0.13 - t * 0.12, 1, 0.78 - t * 0.2),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      opacity: 0,
    });
    const s = new THREE.Sprite(mat);
    s.visible = false;
    s.renderOrder = 10;
    s.userData.t = t;
    fireSprites.push(s);
    scene.add(s);
  }
  let firing = false;
  let fireLevel = 0;
  const fireTarget = new THREE.Vector3(0, 0.3, 0);

  const loader = new GLTFLoader();
  const readyPromise = new Promise((resolve, reject) => {
    loader.load(
      MODEL_URL,
      (gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        model.position.sub(center);
        const holder = new THREE.Group();
        holder.add(model);
        holder.scale.setScalar(4 / maxDim);
        orient.add(holder);

        if (gltf.animations && gltf.animations.length) {
          mixer = new THREE.AnimationMixer(model);
          mixer.clipAction(gltf.animations[0]).play();
        }

        model.traverse((o) => {
          if (o.isBone) {
            const n = (o.name || "").toLowerCase();
            if (!jawBone && /jaw|mandible|chin/.test(n)) jawBone = o;
            if (!headBone && /head|skull/.test(n)) headBone = o;
          }
          if (o.isMesh) {
            o.frustumCulled = false;
            const m = o.material;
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

  const mouthWorld = new THREE.Vector3();
  const mouthStart = new THREE.Vector3();
  const fdir = new THREE.Vector3();
  const perp1 = new THREE.Vector3();
  const perp2 = new THREE.Vector3();
  let jawTarget = 0;
  let jawOpenCurrent = 0;
  let raf = 0;

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (mixer) mixer.update(dt);

    // ease facing toward the look target (smooth banked turns, no snap)
    facingDummy.position.copy(rig.position);
    facingDummy.up.copy(UP);
    facingDummy.lookAt(lookTarget);
    rig.quaternion.slerp(facingDummy.quaternion, Math.min(dt * facingSpeed, 1));

    jawOpenCurrent += (jawTarget - jawOpenCurrent) * Math.min(dt * 12, 1);
    if (jawBone) jawBone.rotation.x = jawRestX + jawOpenCurrent * 0.6;

    fireLevel += ((firing ? 1 : 0) - fireLevel) * Math.min(dt * 7, 1);

    if (loaded) {
      if (headBone) headBone.getWorldPosition(mouthWorld);
      else rig.getWorldPosition(mouthWorld);
      fdir.copy(fireTarget).sub(mouthWorld);
      const dist = fdir.length() || 1;
      fdir.divideScalar(dist);
      mouthStart.copy(mouthWorld).addScaledVector(fdir, 0.5);
      ember.position.copy(mouthStart);
      ember.intensity = fireLevel * 7;

      perp1.copy(fdir).cross(UP);
      if (perp1.lengthSq() < 1e-4) perp1.set(1, 0, 0);
      perp1.normalize();
      perp2.copy(fdir).cross(perp1).normalize();

      // reach a little past the plaque centre so the jet lands on it
      const len = Math.min(dist * 1.22, 15);
      const time = performance.now() * 0.001;
      const visible = fireLevel > 0.02;
      for (let i = 0; i < FIRE_N; i++) {
        const s = fireSprites[i];
        s.visible = visible;
        if (!visible) continue;
        const t = s.userData.t;
        const flick = 0.62 + 0.38 * Math.sin(time * 26 + i * 1.7);
        const spread = 0.08 + t * 0.85;
        const ang = time * 7 + i * 2.1;
        const o1 = (Math.sin(ang) * 0.6 + Math.sin(ang * 1.9) * 0.3) * spread;
        const o2 = Math.cos(ang * 1.3) * 0.6 * spread;
        s.position
          .copy(mouthStart)
          .addScaledVector(fdir, t * len)
          .addScaledVector(perp1, o1)
          .addScaledVector(perp2, o2);
        s.scale.setScalar((0.55 + t * 2) * (0.82 + 0.36 * flick) * (0.55 + fireLevel * 0.55));
        s.material.opacity = fireLevel * (1 - t * 0.38) * flick;
      }
    }

    // while the dragon is behind, track the plaque every frame so the occluder
    // follows it as it swings (otherwise the dragon pokes through during sway)
    if (occluderEnabled && occluderEl) updateOccluder();

    renderer.render(scene, camera);
  }
  frame();

  // occluder sits a little in front of the plaque plane so the dragon is
  // cleanly hidden when it passes behind (no parts poking through)
  const OCC_Z = 0.6;
  function updateOccluder() {
    if (!occluderEl) return;
    const r = occluderEl.getBoundingClientRect();
    const W = canvas.clientWidth || window.innerWidth;
    const H = canvas.clientHeight || window.innerHeight;
    if (!r.width || !W) {
      occluder.visible = false;
      return;
    }
    const halfH = Math.tan(((camera.fov * Math.PI) / 180) / 2) * (camera.position.z - OCC_Z);
    const halfW = halfH * camera.aspect;
    const cx = ((r.left + r.width / 2) / W) * 2 - 1;
    const cy = -(((r.top + r.height / 2) / H) * 2 - 1);
    occluder.position.set(cx * halfW, cy * halfH, OCC_Z);
    occluder.scale.set((r.width / W) * 2 * halfW, (r.height / H) * 2 * halfH, 1);
    occluder.visible = occluderEnabled;

    // aim the fire at the true plaque centre (world z ≈ 0)
    const halfH0 = Math.tan(((camera.fov * Math.PI) / 180) / 2) * camera.position.z;
    fireTarget.set(cx * halfH0 * camera.aspect, cy * halfH0, 0);
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    updateOccluder();
  }
  window.addEventListener("resize", resize);
  resize();

  const api = {
    THREE,
    scene,
    camera,
    rig,
    ready: readyPromise,
    setLookTarget(x, y, z) {
      lookTarget.set(x, y, z);
    },
    snapFacing() {
      facingDummy.position.copy(rig.position);
      facingDummy.up.copy(UP);
      facingDummy.lookAt(lookTarget);
      rig.quaternion.copy(facingDummy.quaternion);
    },
    setFacingSpeed(s) {
      facingSpeed = s;
    },
    setVisible(on) {
      rig.visible = !!on;
    },
    setFire(on) {
      firing = !!on;
    },
    setJaw(open) {
      jawTarget = Math.max(0, Math.min(1, open));
    },
    setFireTarget(x, y, z) {
      fireTarget.set(x, y, z);
    },
    setOccluderTarget(el) {
      occluderEl = el;
      updateOccluder();
    },
    setOccluderEnabled(on) {
      occluderEnabled = !!on;
      occluder.visible = occluderEnabled && !!occluderEl;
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
