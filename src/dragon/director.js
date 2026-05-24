import gsap from "gsap";

// Master cinematic loop. The dragon follows a 3D path and eases (slerps) toward
// a moving look target, so it banks and turns smoothly and never flies
// backward or snaps. It swoops *behind* the plaque (depth occluder hides it,
// and the wash sets the plaque swinging), bursts to the front, then turns
// side-on and breathes a fire jet you can actually see as a column.
//   fly in → behind the plaque (sway) → burst to front → turn → fire jet →
//   plaque glows red → peel away → slow cool → repeat.
export function buildShow(api, swing) {
  const THREE = api.THREE;
  const rig = api.rig;
  rig.scale.setScalar(1.35); // big, with presence
  api.setFacingSpeed(4.5);

  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const path = new THREE.CatmullRomCurve3(
    [
      v(9, 2.4, -1), // enter, right
      v(3.5, 1.4, -2.6), // diving in, behind the plane
      v(0, 0.6, -5), // BEHIND the plaque, deep (fully hidden) — bumps it
      v(-3.8, -0.2, 2), // bursts out to the front-left (big)
      v(-1.5, 1, 3), // near front pass (biggest; overflow is fine)
      v(4.5, 2.2, 1.3), // upper-RIGHT of the plaque — fire spot (clear of it)
    ],
    false,
    "catmullrom",
    0.5,
  );
  const exit = new THREE.CatmullRomCurve3(
    [v(4.5, 2.2, 1.3), v(2, 2.6, 1.5), v(-5, 3, 0.5), v(-11, 3.2, -1)],
    false,
    "catmullrom",
    0.5,
  );

  const ahead = new THREE.Vector3();
  const place = (curve, u) => {
    const uu = Math.min(Math.max(u, 0), 1);
    curve.getPointAt(uu, rig.position);
    curve.getPointAt(Math.min(uu + 0.02, 1), ahead);
    api.setLookTarget(ahead.x, ahead.y, ahead.z);
    // occlude only while genuinely behind the plaque plane (avoids clipping
    // the big near/fire poses in front of it)
    api.setOccluderEnabled(rig.position.z < 0.5);
  };

  const kick = (deg, settle = 4) => {
    gsap.killTweensOf(swing);
    gsap
      .timeline()
      .to(swing, { rotation: deg, duration: 0.45, ease: "power2.out" })
      .to(swing, { rotation: 0, duration: settle, ease: "elastic.out(1, 0.32)" });
  };

  const flyP = { u: 0 };
  const exitP = { u: 0 };
  const tl = gsap.timeline({ repeat: -1 });

  // 1) enter, dive behind the plaque, burst to the front
  tl.set(flyP, { u: 0 });
  tl.call(() => {
    place(path, 0);
    api.snapFacing();
  });
  tl.to(flyP, {
    u: 1,
    duration: 8.5,
    ease: "power1.inOut",
    onUpdate: () => place(path, flyP.u),
  });
  tl.call(kick, [7, 4.4], 3.4); // wash as it passes behind → plaque swings

  // 2) pitch down smoothly to face the plaque from above (this hides the
  //    closed mouth — the model has no jaw bone — and breathes fire downward)
  tl.addLabel("fire");
  tl.call(() => api.setLookTarget(0, 0.3, 0), null, "fire"); // damping turns it
  tl.to({}, { duration: 1.2 }, "fire");
  tl.addLabel("blast", ">");
  tl.call(() => {
    api.setFire(true);
    kick(-9, 4.6); // recoil from the blast
  }, null, "blast");
  tl.call(() => swing.classList.add("is-hot"), null, "blast+=0.4");
  tl.to({}, { duration: 4 }, "blast"); // longer fire

  // 3) cut the fire, peel away to the left (smoothly turning)
  tl.call(() => {
    api.setFire(false);
  });
  tl.set(exitP, { u: 0 });
  tl.to(exitP, {
    u: 1,
    duration: 3.4,
    ease: "power1.in",
    onUpdate: () => place(exit, exitP.u),
  });

  // 4) slow cool-down (CSS handles the fade once the class is gone), then loop
  tl.call(() => swing.classList.remove("is-hot"), null, "<+=0.5");
  tl.to({}, { duration: 5 });

  return tl;
}
