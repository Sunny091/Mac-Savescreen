import gsap from "gsap";

// Master cinematic loop. The dragon follows a smooth 3D path and always faces
// its travel direction (so it banks/turns and never flies backward); the orbit
// brings it near the camera (large) and far behind (small) via perspective.
//   fly in → orbit the plaque once → settle in front → breathe a fire jet →
//   plaque glows red → peel away → cool → repeat.
export function buildShow(api, swing) {
  const THREE = api.THREE;
  const rig = api.rig;
  rig.scale.setScalar(1);

  // flight path: enter (far right/high) → orbit around the plaque (origin),
  // swinging near the camera at the front and far away at the back → arrive at
  // the fire spot in front-right.
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const path = new THREE.CatmullRomCurve3(
    [
      v(8, 3.6, -3),
      v(4.5, 2.2, -1),
      v(3.6, 0.3, 3.2), // near front-right (big, on-screen)
      v(0, -0.4, 4.2), // closest, low-centre (biggest, head stays in frame)
      v(-3.6, 0.3, 3.2), // near front-left (big)
      v(-4.5, 1.6, -3), // far back-left (small)
      v(0, 2.8, -5.5), // farthest, top-back (smallest)
      v(3.5, 2, -1), // swing back to the right
      v(2.2, 1.4, 2.6), // arrive: fire spot, in front-right of the plaque
    ],
    false,
    "catmullrom",
    0.5,
  );
  const exit = new THREE.CatmullRomCurve3(
    [v(2.4, 1.5, 2.6), v(-2, 2.2, 1.5), v(-7, 3, 0), v(-11, 3.4, -2)],
    false,
    "catmullrom",
    0.5,
  );

  const ahead = new THREE.Vector3();
  const place = (curve, u) => {
    const uu = Math.min(Math.max(u, 0), 1);
    curve.getPointAt(uu, rig.position);
    curve.getPointAt(Math.min(uu + 0.02, 1), ahead);
    rig.lookAt(ahead); // face the direction of travel
  };

  // bump the pendulum, then let it settle with a decaying swing
  const kick = (deg, settle = 3.4) => {
    gsap.killTweensOf(swing);
    gsap
      .timeline()
      .to(swing, { rotation: deg, duration: 0.42, ease: "power2.out" })
      .to(swing, { rotation: 0, duration: settle, ease: "elastic.out(1, 0.3)" });
  };

  const flyP = { u: 0 };
  const exitP = { u: 0 };
  const tl = gsap.timeline({ repeat: -1 });

  // 1) enter + orbit the plaque once, facing along the path
  tl.set(flyP, { u: 0 });
  tl.call(() => place(path, 0));
  tl.to(flyP, {
    u: 1,
    duration: 11,
    ease: "power1.inOut",
    onUpdate: () => place(path, flyP.u),
  });
  tl.call(kick, [5], ">-2"); // wash as it sweeps in for the approach

  // 2) face the plaque and breathe a fire jet
  tl.addLabel("fire");
  tl.call(() => {
    rig.lookAt(0, 0.3, 0);
    api.setJaw(1);
    api.setFire(true);
    kick(-7, 3.6); // recoil
  }, null, "fire");
  tl.call(() => swing.classList.add("is-hot"), null, "fire+=0.4");
  tl.to({}, { duration: 2.6 }, "fire"); // hold the breath

  // 3) cut the fire, peel away to the left (still facing travel)
  tl.call(() => {
    api.setFire(false);
    api.setJaw(0);
  });
  tl.set(exitP, { u: 0 });
  tl.to(exitP, {
    u: 1,
    duration: 3,
    ease: "power1.in",
    onUpdate: () => place(exit, exitP.u),
  });

  // 4) cool down (CSS handles the slow fade once the class is gone), then loop
  tl.call(() => swing.classList.remove("is-hot"), null, "<+=0.3");
  tl.to({}, { duration: 2.4 });

  return tl;
}
