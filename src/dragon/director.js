import gsap from "gsap";

// Master cinematic loop:
//   dragon flies in, swoops around the FRONT a couple of times (close passes
//   sway the plaque) → settles upper-right → breathes fire (redness builds
//   with burn time) → the plaque MELTS into molten-iron drips that fall away →
//   the dragon leaves → a fresh plaque drops in from above → repeat.
export function buildShow(api, swing) {
  const THREE = api.THREE;
  const rig = api.rig;
  rig.scale.setScalar(1.35);
  api.setFacingSpeed(4.5);

  const face = swing.querySelector(".plaque-face");
  const drips = swing.querySelectorAll(".drip");

  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  // front only, fewer swoops than before
  const path = new THREE.CatmullRomCurve3(
    [
      v(9, 3, 1.5), // enter upper-right
      v(0.5, 2.4, 3.2), // sweep over the top (near)
      v(-4.5, -0.4, 2), // dive to lower-left
      v(2, -1.4, 3), // bottom centre (close pass)
      v(5, 1.2, 2), // up the right
      v(4.8, 2.2, 1.4), // upper-right — fire spot
    ],
    false,
    "catmullrom",
    0.5,
  );
  const exit = new THREE.CatmullRomCurve3(
    [v(4.8, 2.2, 1.4), v(2, 2.8, 2), v(-5, 3.2, 1.5), v(-12, 3.4, 1)],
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
    const d = rig.position.distanceTo(plaqueC);
    const now = performance.now() / 1000;
    if (d < 3.3 && now - lastKick > 2.2) {
      kick(d < 2.6 ? 6 : 4);
      lastKick = now;
    }
  };

  const heat = { v: 0 };
  const applyHeat = () => swing.style.setProperty("--heat", heat.v.toFixed(3));

  const flyP = { u: 0 };
  const exitP = { u: 0 };
  const tl = gsap.timeline({ repeat: -1 });

  // reset everything for a fresh loop (dragon parked off-screen at path start)
  tl.set(flyP, { u: 0 });
  tl.set(heat, { v: 0 });
  tl.set(face, { y: 0, scaleY: 1, opacity: 1, filter: "blur(0px)" });
  tl.set(drips, { opacity: 0, y: 0, scaleY: 0.35 });
  tl.call(applyHeat);
  tl.call(() => {
    place(path, 0);
    api.snapFacing();
  });

  // 0) hold on the plaque alone — the dragon enters a little later
  tl.to({}, { duration: 2.4 });

  // 1) enter + a couple of front swoops (slower)
  tl.to(flyP, {
    u: 1,
    duration: 10,
    ease: "power1.inOut",
    onUpdate: () => place(path, flyP.u),
  });

  // 2) settle upper-right, turn to face the plaque centre
  tl.call(() => api.setLookTarget(0, 0.3, 0));
  tl.to({}, { duration: 1.4 });

  // 3) breathe fire; the plaque heats to red, then MELTS while it keeps burning
  tl.addLabel("blast", ">");
  tl.call(() => {
    api.setFire(true);
    kick(-9, 4.6);
  }, null, "blast");
  tl.to(heat, { v: 1, duration: 1.8, ease: "power1.in", onUpdate: applyHeat }, "blast");

  tl.addLabel("melt", "blast+=1.6"); // melt begins while still firing
  tl.set(drips, { opacity: 1 }, "melt");
  tl.to(drips, {
    y: "+=470",
    scaleY: 2.6,
    opacity: 0,
    duration: 3.2,
    ease: "power2.in",
    stagger: { each: 0.07, from: "center" },
  }, "melt");
  tl.to(face, {
    scaleY: 1.2,
    y: 48,
    filter: "blur(3px)",
    opacity: 0,
    duration: 3,
    ease: "power2.in",
    transformOrigin: "top center",
  }, "melt+=0.2");
  tl.call(() => api.setFire(false), null, "melt+=2.8"); // fire stops once it's gone
  tl.to(heat, { v: 0, duration: 1.6, ease: "power1.in", onUpdate: applyHeat }, "melt+=2.4");

  // 4) the dragon flies fully away
  tl.addLabel("leave", "melt+=2.8");
  tl.set(exitP, { u: 0 }, "leave");
  tl.to(exitP, {
    u: 1,
    duration: 3.4,
    ease: "power1.in",
    onUpdate: () => place(exit, exitP.u),
  }, "leave");

  // 5) empty beat — dragon gone, no plaque, bare chains
  tl.to({}, { duration: 2.2 });

  // 6) a fresh plaque drops in from above
  tl.addLabel("drop");
  tl.set(face, { y: -500, scaleY: 1, opacity: 1, filter: "blur(0px)" }, "drop");
  tl.to(face, { y: 0, duration: 1.6, ease: "bounce.out" }, "drop");
  tl.call(() => kick(4), null, ">-0.3"); // chains jolt as it lands
  tl.to({}, { duration: 2 }); // settle before the loop repeats

  return tl;
}
