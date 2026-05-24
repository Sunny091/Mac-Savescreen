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
  const pool = swing.querySelector(".molten-pool");
  const chains = swing.querySelectorAll(".chain");

  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  // front only, fewer swoops than before
  const path = new THREE.CatmullRomCurve3(
    [
      v(11.5, 3, 1.2), // enter (well off-screen right, wings hidden too)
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

  // reset for a fresh loop — dragon fully hidden, parked off-screen
  tl.set(flyP, { u: 0 });
  tl.set(heat, { v: 0 });
  tl.set(face, { y: 0, scaleY: 1, skewY: 0, opacity: 1, filter: "blur(0px)" });
  tl.set(chains, { y: 0, scaleY: 1, opacity: 1 });
  tl.set(drips, { opacity: 0, y: 0, scaleY: 0.4 });
  tl.set(pool, { opacity: 0, y: 0 });
  tl.call(applyHeat);
  tl.call(() => {
    api.setVisible(false);
    place(path, 0);
    api.snapFacing();
  });

  // 0) hold on the bare plaque — no dragon, not even a wing
  tl.to({}, { duration: 4 });

  // 1) dragon appears and swoops the front (slower)
  tl.call(() => api.setVisible(true));
  tl.to(flyP, {
    u: 1,
    duration: 10,
    ease: "power1.inOut",
    onUpdate: () => place(path, flyP.u),
  });

  // 2) settle upper-right, turn to face the plaque centre
  tl.call(() => api.setLookTarget(0, 0.3, 0));
  tl.to({}, { duration: 1.4 });

  // 3) breathe fire; heat to red, then MELT dramatically while still burning
  tl.addLabel("blast", ">");
  tl.call(() => {
    api.setFire(true);
    kick(-9, 4.6);
  }, null, "blast");
  tl.to(heat, { v: 1, duration: 1.8, ease: "power1.in", onUpdate: applyHeat }, "blast");

  tl.addLabel("melt", "blast+=1.6");
  // a pool of molten iron wells up at the base
  tl.to(pool, { opacity: 0.95, duration: 0.8 }, "melt+=0.2");
  tl.to(pool, { opacity: 0, y: 64, duration: 2.4, ease: "power2.in" }, "melt+=1.8");
  // drips first droop/stretch from the base, then break off and fall
  tl.set(drips, { opacity: 1, scaleY: 0.5 }, "melt");
  tl.to(drips, {
    scaleY: 3.4,
    duration: 0.9,
    ease: "power1.in",
    stagger: { each: 0.04, from: "edges" },
  }, "melt");
  tl.to(drips, {
    y: "+=520",
    scaleY: 5,
    opacity: 0,
    duration: 2.8,
    ease: "power2.in",
    stagger: { each: 0.06, from: "center" },
  }, "melt+=0.7");
  // the plaque face slumps and droops, then fades once it's mostly gone
  tl.to(face, {
    scaleY: 1.55,
    y: 84,
    skewY: 1.5,
    filter: "blur(4px)",
    duration: 2.2,
    ease: "power2.in",
    transformOrigin: "top center",
  }, "melt+=0.2");
  tl.to(face, { opacity: 0, duration: 1.4, ease: "power2.in" }, "melt+=1.9");
  // the chains melt too: stretch/droop from the eye-bolts, then fade
  tl.to(chains, {
    scaleY: 1.9,
    y: 24,
    duration: 2.2,
    ease: "power2.in",
    transformOrigin: "top center",
  }, "melt+=0.3");
  tl.to(chains, { opacity: 0, duration: 1.4, ease: "power2.in" }, "melt+=2");
  tl.call(() => api.setFire(false), null, "melt+=3");
  tl.to(heat, { v: 0, duration: 1.6, ease: "power1.in", onUpdate: applyHeat }, "melt+=2.4");

  // 4) the dragon drifts fully away (slower), then hides
  tl.addLabel("leave", "melt+=3");
  tl.set(exitP, { u: 0 }, "leave");
  tl.to(exitP, {
    u: 1,
    duration: 5,
    ease: "power1.in",
    onUpdate: () => place(exit, exitP.u),
  }, "leave");
  tl.call(() => api.setVisible(false));

  // 5) long empty beat — bare chains, no dragon, no plaque
  tl.to({}, { duration: 2.6 });

  // 6) a fresh plaque drops in from above
  tl.addLabel("drop");
  // a fresh plaque AND fresh chains drop in together, then hang still (no sway)
  tl.call(() => {
    gsap.killTweensOf(swing);
    gsap.set(swing, { rotation: 0 });
  }, null, "drop");
  tl.set(face, { y: -500, scaleY: 1, skewY: 0, opacity: 1, filter: "blur(0px)" }, "drop");
  tl.set(chains, { y: -500, scaleY: 1, opacity: 1 }, "drop");
  tl.to([face, ...chains], { y: 0, duration: 1.5, ease: "power3.out" }, "drop");

  // 7) settle — the dragon stays away a good while before re-entering
  tl.to({}, { duration: 3 });

  return tl;
}
