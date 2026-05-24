import gsap from "gsap";

// Master cinematic loop. Drives the 3D dragon rig (position/rotation/scale)
// and the DOM plaque (pendulum swing + heat) on one GSAP timeline:
//   fly in → approach the plaque → plaque sways → breathe fire → plaque glows
//   red → fly off → plaque cools → loop.
export function buildShow(api, swing) {
  const rig = api.rig;
  api.setForward(-1, 0, 0); // model faces -X (mouth/head to the left)
  rig.scale.setScalar(0.75);

  // bump the pendulum, then let it settle with a decaying swing
  const kick = (deg, settle = 3.2) => {
    gsap.killTweensOf(swing);
    gsap
      .timeline()
      .to(swing, { rotation: deg, duration: 0.42, ease: "power2.out" })
      .to(swing, { rotation: 0, duration: settle, ease: "elastic.out(1, 0.3)" });
  };

  const tl = gsap.timeline({ repeat: -1, defaults: { ease: "power1.inOut" } });

  // park off-screen (upper right), banked
  tl.set(rig.position, { x: 8.5, y: 3, z: -2 });
  tl.set(rig.rotation, { x: 0.05, y: 0, z: -0.2 });
  tl.set(rig.scale, { x: 0.62, y: 0.62, z: 0.62 });

  // 1) enter + cruise across to the left
  tl.to(rig.position, { x: 2.4, y: 1.5, z: 0.2, duration: 3 }, 0);
  tl.to(rig.rotation, { z: -0.06, y: 0.1, duration: 3 }, 0);
  tl.to(rig.scale, { x: 0.72, y: 0.72, z: 0.72, duration: 3 }, 0);

  // 2) bank in toward the plaque (upper area), turning to face it
  tl.to(rig.position, { x: 0.4, y: 1.8, z: 1.3, duration: 2.4 });
  tl.to(rig.rotation, { y: 0.7, z: 0.06, duration: 2.4 }, "<");
  tl.to(rig.scale, { x: 0.86, y: 0.86, z: 0.86, duration: 2.4 }, "<");
  tl.call(kick, [5], "<+=1.5"); // wash from the approach bumps the sign

  // 3) breathe fire at the plaque
  tl.addLabel("fire", ">-0.2");
  tl.call(() => { api.setJaw(1); api.setFire(true); }, null, "fire");
  tl.call(kick, [-7, 3.6], "fire"); // recoil from the blast
  tl.call(() => swing.classList.add("is-hot"), null, "fire+=0.4");
  tl.to({}, { duration: 2.6 }, "fire"); // hold the breath

  // 4) cut the fire, peel away to the left
  tl.call(() => { api.setFire(false); api.setJaw(0); });
  tl.to(rig.position, { x: -9, y: 2.6, z: -1, duration: 2.8 });
  tl.to(rig.rotation, { y: 0.0, z: -0.18, duration: 2.8 }, "<");
  tl.to(rig.scale, { x: 0.5, y: 0.5, z: 0.5, duration: 2.8 }, "<");

  // 5) let the plaque cool (CSS handles the slow fade once the class is gone)
  tl.call(() => swing.classList.remove("is-hot"), null, "<+=0.6");
  tl.to({}, { duration: 2.4 }); // beat before the loop repeats

  return tl;
}
