import gsap from "gsap";

// Master cinematic loop. The dragon stays in FRONT of the plaque and swoops
// around it several times (up/down/left/right, near/far), easing toward a
// moving look target so it banks and turns smoothly. Close passes set the
// plaque swinging; then it settles upper-right and breathes fire whose burn
// time builds the plaque's redness proportionally, followed by a slow cool.
export function buildShow(api, swing) {
  const THREE = api.THREE;
  const rig = api.rig;
  rig.scale.setScalar(1.35); // big, with presence
  api.setFacingSpeed(4.5);

  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  // all in front (z stays positive) — several up/down/left/right swoops
  const path = new THREE.CatmullRomCurve3(
    [
      v(9, 3, 1.5), // enter upper-right
      v(2.5, 2.6, 3.2), // swoop in near the top
      v(-4.5, 1, 1.6), // sweep left
      v(-5, -1.2, 3), // dive lower-left (near, big)
      v(-0.5, -1.8, 2), // bottom centre (close pass)
      v(4.5, -0.6, 1.6), // lower-right
      v(5, 1.6, 3.4), // up the right (near)
      v(0.5, 2.9, 2), // over the top centre
      v(-4.5, 1.4, 1.5), // back left, high
      v(-1.5, -0.6, 3.4), // down-left, near
      v(3.5, 0.4, 2), // swing back right
      v(4.8, 2.2, 1.4), // upper-right — fire spot
    ],
    false,
    "catmullrom",
    0.5,
  );
  const exit = new THREE.CatmullRomCurve3(
    [v(4.8, 2.2, 1.4), v(2, 2.6, 2), v(-5, 3, 1.5), v(-12, 3.2, 1)],
    false,
    "catmullrom",
    0.5,
  );

  const plaqueC = v(0, 0, 0);
  let lastKick = -10;
  const kick = (deg, settle = 3.2) => {
    gsap.killTweensOf(swing);
    gsap
      .timeline()
      .to(swing, { rotation: deg, duration: 0.45, ease: "power2.out" })
      .to(swing, { rotation: 0, duration: settle, ease: "elastic.out(1, 0.32)" });
  };

  const ahead = new THREE.Vector3();
  const place = (curve, u) => {
    const uu = Math.min(Math.max(u, 0), 1);
    curve.getPointAt(uu, rig.position);
    curve.getPointAt(Math.min(uu + 0.02, 1), ahead);
    api.setLookTarget(ahead.x, ahead.y, ahead.z);
    api.setOccluderEnabled(rig.position.z < 0.5); // stays off — always in front
    // wing-wash: sway the plaque whenever the dragon swoops close to it
    const d = rig.position.distanceTo(plaqueC);
    const now = performance.now() / 1000;
    if (d < 3.3 && now - lastKick > 2.2) {
      kick(d < 2.6 ? 6 : 4);
      lastKick = now;
    }
  };

  // redness is driven by --heat (0..1) on the plaque, set every frame
  const heat = { v: 0 };
  const applyHeat = () => swing.style.setProperty("--heat", heat.v.toFixed(3));

  const flyP = { u: 0 };
  const exitP = { u: 0 };
  const tl = gsap.timeline({ repeat: -1 });

  // 1) enter + swoop around the front several times
  tl.set(flyP, { u: 0 });
  tl.set(heat, { v: 0 });
  tl.call(applyHeat);
  tl.call(() => {
    place(path, 0);
    api.snapFacing();
  });
  tl.to(flyP, {
    u: 1,
    duration: 15,
    ease: "power1.inOut",
    onUpdate: () => place(path, flyP.u),
  });

  // 2) settle upper-right and turn to face the plaque centre
  tl.addLabel("fire");
  tl.call(() => api.setLookTarget(0, 0.3, 0), null, "fire");
  tl.to({}, { duration: 1.2 }, "fire");

  // 3) breathe fire — redness builds in proportion to the burn time
  tl.addLabel("blast", ">");
  tl.call(() => {
    api.setFire(true);
    kick(-9, 4.6); // recoil
  }, null, "blast");
  tl.to(heat, { v: 1, duration: 4.2, ease: "power1.in", onUpdate: applyHeat }, "blast");

  // 4) cut the fire, peel away while the plaque slowly cools (concurrently)
  tl.call(() => api.setFire(false));
  tl.set(exitP, { u: 0 });
  tl.to(exitP, {
    u: 1,
    duration: 3.4,
    ease: "power1.in",
    onUpdate: () => place(exit, exitP.u),
  });
  tl.to(heat, { v: 0, duration: 9, ease: "power2.out", onUpdate: applyHeat }, "<");
  tl.to({}, { duration: 1.5 }); // small beat before the loop repeats

  return tl;
}
