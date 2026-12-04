import { createCoat } from "./coat.js";
import { LID } from "./visit.js";

const rad = Math.PI / 180;
const clamp = t => Math.min(1, Math.max(0, t));
const mix = (a, b, t) => a + (b - a) * t;
const point = (x, y) => ({ x, y });
const offset = (p, x, y) => point(p.x + x, p.y + y);

// Solve from a fixed ankle back to the moving body. Elbows bend back, knees forward.
function leg(root, target) {
  const angle = target.angle * rad;
  const toeX = 4.6 * Math.sin(angle);
  const toeY = -4.6 * Math.cos(angle);
  const dx = target.x - toeX - root.x;
  const dy = target.y - toeY - root.y;
  const reach = Math.max(.01, Math.hypot(dx, dy));
  // A distant landing point is a direction until the body is within reach.
  const length = Math.min(reach, 34);
  const ankle = offset(root, dx * length / reach, dy * length / reach);
  const foot = { ...target, ...offset(ankle, toeX, toeY) };
  const bend = (foot.front ? -1 : 1) * Math.sqrt(17.1 ** 2 - (length / 2) ** 2);
  const joint = offset(root, (ankle.x - root.x) / 2 - dy / reach * bend,
    (ankle.y - root.y) / 2 + dx / reach * bend);
  return { root, joint, ankle, foot };
}

export function skeleton(p) {
  const tilt = p.pitch * rad;
  const span = (17 + p.spine * .45) * (1 - .43 * Math.abs(p.yaw));
  const center = point(p.shift, p.body);
  const hip = offset(center, -span * Math.cos(tilt) + p.wiggle, -15 * Math.sin(tilt) - 2 * p.yaw);
  const chest = offset(center, span * Math.cos(tilt), 15 * Math.sin(tilt) + 2 * p.yaw);
  const neck = (p.neck + 7) * rad;
  const head = offset(chest, 18 * Math.sin(neck) * (1 - .36 * Math.abs(p.gaze)),
    4 + 17 * Math.cos(neck) - p.nod);
  const legs = p.feet.map(foot => {
    const side = foot.far ? 1 : -1;
    return leg(offset(foot.front ? chest : hip, -side * p.yaw * 5, foot.far ? 2 : 0), foot);
  });
  const tail = [offset(hip, -7, 4)];
  for (let i = 0; i < 36; i++) {
    const u = i / 36;
    const sway = Math.sin(p.time * 3.4 - 4 * u);
    const tip = Math.sin(p.time * 7 - 5 * u);
    const free = p.tail - 26 + 58 * Math.sin(Math.PI * u)
      + (20 * sway + 9 * tip - 35) * u ** 2;
    const hanging = -5 - 98 * (.5 - .5 * Math.cos(Math.PI * clamp((u - .11) / .58)))
      + (28 + 20 * sway) * u ** 4;
    const a = mix(free, hanging, p.drape) * rad;
    tail.push(offset(tail[i], -1.53 * Math.cos(a), 1.53 * Math.sin(a)));
  }
  return { center, hip, chest, head, legs, tail };
}

export function createPainter(canvas, atlas) {
  const ctx = canvas.getContext("2d");
  const cat = createCoat(atlas);
  let unit = 1;

  function shadow(x, y, rx, ry, opacity, color = "20,7,4") {
    if (opacity <= 0) return;
    ctx.save();
    ctx.translate(x, -y);
    ctx.scale(rx, ry);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, `rgba(${color},${opacity})`);
    gradient.addColorStop(.45, `rgba(${color},${opacity * .55})`);
    gradient.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function contact(p, bones, z, surface) {
    const gap = Math.max(0, z - surface);
    const strength = 1 / (1 + gap / 29);
    shadow(p.shift - 4, surface + 1, 49 + gap * .15, 7 + gap * .08, .65 * strength);
    // Project the mass of the body and head away from the lantern. The
    // silhouette spreads with height, while the toe contact stays sharp.
    for (const [v, radius] of [[bones.hip, 18], [bones.chest, 16], [bones.head, 13]]) {
      const h = gap + v.y;
      shadow(v.x - h * .32, surface + h * .075, radius + h * .17, 4 + h * .07, 15 / (18 + h));
    }
    for (let i = 0; i < bones.tail.length; i += 4) {
      const v = bones.tail[i];
      const h = Math.max(0, gap + v.y);
      shadow(v.x - h * .32, surface + h * .075, 10, 2 + h * .08, 4 / (10 + h));
    }
    for (const { foot } of bones.legs) {
      const y = surface + (foot.far ? 3 : 0) + p.yaw * (foot.front ? 2.5 : -2.5);
      const distance = Math.max(0, z + foot.y - y);
      shadow(foot.x + 2, y, 12 + distance * .2, 2.8 + distance * .1, .86 / (1 + distance / 4));
      shadow(foot.x + 2, y, 8, 1.6, .98 * clamp(1 - distance / 4));
    }
  }

  function firefly(bug, time) {
    ctx.save();
    ctx.globalAlpha = bug.alpha;
    ctx.globalCompositeOperation = "screen";
    shadow(bug.x, bug.y, 15, 15, .7, "255,146,14");
    shadow(bug.x, bug.y, 5, 5, 1, "255,227,71");
    ctx.fillStyle = "#fff9ad";
    ctx.beginPath();
    ctx.arc(bug.x, -bug.y, 1.25, 0, 2 * Math.PI);
    ctx.fill();
    for (const side of [-1, 1]) {
      ctx.fillStyle = "#fff6b8b0";
      ctx.beginPath();
      ctx.ellipse(bug.x + side * 1.5, -bug.y - 1, 1.6, .6, -side * (.6 + .6 * Math.sin(time * 96)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function clear() {
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  return {
    clear,
    resize(scale) {
      unit = scale;
      const resolution = Math.min(5, scale * window.devicePixelRatio);
      canvas.width = Math.round(400 * resolution);
      canvas.height = Math.round(310 * resolution);
      ctx.imageSmoothingQuality = "high";
    },
    draw(p, side, barrel) {
      clear();
      canvas.style.left = p.x * unit + "px";
      ctx.setTransform(side * canvas.width / 400, 0, 0, canvas.height / 310, canvas.width / 2, canvas.height * 280 / 310);
      const bones = skeleton(p);
      const lidX = (barrel - p.x) * side;
      if (p.treads) {
        // Project onto each painted tread independently. Never draw a
        // contact shadow halfway up the vertical face between two steps.
        for (const surface of p.treads) {
          const gap = Math.abs(p.z - surface);
          if (p.z < surface - 8) continue;
          if (surface === 0) {
            contact(p, bones, p.z, 0);
            continue;
          }
          shadow(0, surface + 1, 36, 4, .48 / (1 + gap / 12));
          for (const { foot } of bones.legs) {
            const y = p.z + foot.y;
            const plane = surface + (foot.far ? 3 : 0) + p.yaw * (foot.front ? 2.5 : -2.5);
            const h = Math.abs(y - plane);
            shadow(foot.x + 1, plane, 9 + h * .18, 1.9, .93 / (1 + h / 2));
          }
        }
      } else {
        ctx.save();
        ctx.globalAlpha = 1 - clamp((p.z - 52) / 38) * clamp((85 - Math.abs(lidX)) / 45);
        contact(p, bones, p.z, 0);
        ctx.restore();
        if (p.z > 52 && Math.abs(lidX) < 105) {
          ctx.save();
          ctx.globalAlpha = clamp((p.z - 52) / 38);
          ctx.beginPath();
          ctx.ellipse(lidX, -LID, 43, 9.6, 0, 0, Math.PI * 2);
          ctx.clip();
          contact(p, bones, p.z, LID);
          ctx.restore();
        }
      }
      ctx.save();
      ctx.translate(0, -p.z);
      cat(ctx, p, bones);
      ctx.restore();
      if (p.bug) {
        ctx.save();
        ctx.globalCompositeOperation = "source-atop";
        shadow(p.bug.x, p.bug.y, 30, 30, .42 * p.bug.alpha, "255,184,66");
        ctx.restore();
        firefly(p.bug, p.time);
      }
    },
  };
}
