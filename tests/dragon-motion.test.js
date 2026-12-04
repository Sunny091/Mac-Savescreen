import test from "node:test";
import assert from "node:assert/strict";
import { createVisit, FEET, LID, nextVisit } from "../src/dragon/visit.js";
import { skeleton } from "../src/dragon/puppet.js";

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const epsilon = 1e-6;

test("first visit shows the stairs and barrel", () => {
  const first = nextVisit();
  assert.equal(first.game, "stairs");
  assert.ok(first.barrel);
  assert.notEqual(nextVisit(first).game, first.game);
});

for (const scene of [
  { width: 2560 / (1440 * .18) * 100, stairs: [.742, .685].map(y => (.9 - y) / .18 * 100) },
  { width: 625, stairs: [.799, .765, .733].map(y => (.856 - y) / .09 * 100) },
]) {
  const { width, stairs } = scene;
  for (const side of [-1, 1]) {
    for (const game of ["pounce", "chase", "stretch", "stairs"]) {
      test(`${game} from ${side > 0 ? "left" : "right"}, ${width > 900 ? "landscape" : "portrait"}`, () => {
        for (const barrel of [false, true]) {
          const visit = createVisit(width, width * .8, {
            side, game, barrel, peek: barrel, pause: 1, pace: 1,
          }, stairs);
          const offstage = x => x < -100 || x > width + 100;
          assert.ok(offstage(visit.sample(0).x));
          assert.ok(offstage(visit.sample(visit.duration).x));

          let previous;
          let plantedSteps = 0;
          let perched = false;
          const landings = [];
          for (let frame = 0; frame < visit.duration * 120; frame++) {
            const p = visit.sample(frame / 120);
            const bones = skeleton(p);
            const anchors = [];
            perched ||= p.drape === 1 && p.z === LID && p.lick;
            if (p.treads?.length === 2) {
              const [from, to] = p.treads;
              assert.equal(p.gaze, Math.sign(to - from));
              // Count a landing only when all four paws reach the painted tread.
              if (bones.legs.every(({ foot }) => {
                const depth = (foot.far ? 3 : 0) + p.yaw * (foot.front ? 2.5 : -2.5);
                return Math.abs(p.z + foot.y - depth - to) < epsilon;
              }) && landings.at(-1) !== to) landings.push(to);
            }
            bones.legs.forEach(({ root, joint, ankle, foot }, i) => {
              const where = `frame ${frame}, paw ${i}`;
              assert.ok(Math.abs(distance(root, joint) - 17.1) < epsilon, where);
              assert.ok(Math.abs(distance(joint, ankle) - 17.1) < epsilon, where);
              if (previous) {
                // A wrist crossing its shoulder can flip the elbow in one frame.
                assert.ok(distance(joint, previous.legs[i].joint) < 15, where);
              }
              const x = p.x + side * foot.x;
              const y = p.z + foot.y;
              if (p.treads) {
                // Front and rear paws project to different depths on a turn.
                assert.ok(y >= Math.min(...p.treads) - 2.5 - epsilon, where);
                if (p.treads.length === 1) assert.ok(distance(foot, p.feet[i]) < epsilon, where);
                return;
              }
              const surface = barrel && Math.abs(x - visit.barrel) < 42 ? LID : 0;
              assert.ok(y >= surface - epsilon, where);
              if (p.z !== surface || p.feet[i].y !== FEET[i].y) return;
              assert.ok(distance(foot, p.feet[i]) < epsilon, where);
              anchors[i] = x;
              if (previous?.anchors[i] != null && previous.x !== p.x) {
                assert.ok(Math.abs(x - previous.anchors[i]) < epsilon, where);
                plantedSteps++;
              }
            });
            previous = { x: p.x, legs: bones.legs, anchors };
          }
          assert.ok(plantedSteps > 100);
          assert.equal(perched, barrel);
          assert.deepEqual(landings, game === "stairs"
            ? [...stairs, ...stairs.slice(0, -1).reverse(), 0] : []);
        }
      });
    }
  }
}
