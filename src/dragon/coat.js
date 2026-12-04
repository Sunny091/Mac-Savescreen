import { createSkin } from "./skin.js";

const rad = Math.PI / 180;
const clamp = t => Math.min(1, Math.max(0, t));
const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
const mix = (a, b, t) => a + (b - a) * t;
const between = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
const offset = (p, x, y) => ({ x: p.x + x, y: p.y + y });
const direction = (a, b) => Math.atan2(b.x - a.x, Math.max(2, a.y - b.y));
const vertex = (p, u, v, alpha = 1) => ({ ...p, u, v, alpha });

// Each row follows the same patch of coat from the shoulder to the toes.
// The texture is continuous through the elbow, hock and wrist.
function limb(leg) {
  const { root, joint, ankle, foot } = leg;
  const front = foot.front;
  const bend = between(between(root, ankle, .5), joint, front ? .24 : .55);
  const fold = clamp((35 - Math.hypot(root.x - ankle.x, root.y - ankle.y)) / 18);
  const hock = offset(between(bend, ankle, .55), front ? 0 : -2 - 3 * fold, 0);
  if (!front) hock.y = Math.max(hock.y, ankle.y + 4);
  const upper = direction(root, bend);
  const lower = direction(bend, hock);
  const wrist = -foot.angle * rad;
  const heel = direction(hock, ankle);
  const rows = [];
  function row(v, axis, at, angle, scale, alpha = 1) {
    const left = front ? 28 : 235, right = front ? 176 : 419;
    for (const u of [left, axis, right]) {
      const w = (u - axis) * scale;
      rows.push(vertex(offset(at, w * Math.cos(angle), w * Math.sin(angle)), u, v, alpha));
    }
  }

  const start = offset(root, -4 * Math.sin(upper), 7);
  row(610, front ? 111 : 323, start, upper * .25, .115, 0);
  row(681, front ? 95 : 326, root, upper * .45, .123, .15);
  row(738, front ? 91 : 328, between(root, bend, .52), upper * .65, .122, .68);
  row(front ? 805 : 783, front ? 92 : 325, bend, (upper + lower) * .36, .12);
  row(825, front ? 93 : 306, between(bend, hock, .58), lower * .8, .115);
  row(853, front ? 93 : 292, hock, (lower + heel) * .4, .112);
  row(907, front ? 96 : 303, between(hock, ankle, .57), heel * .55 + wrist * .35, .11);
  row(948, front ? 103 : 320, ankle, wrist, .11);
  row(998, front ? 103 : 320, offset(ankle, 5.5 * Math.sin(wrist), -5.5 * Math.cos(wrist)), wrist, .11);
  return rows;
}

function tailStrip(points) {
  const rows = [];
  for (let i = 0; i < points.length; i++) {
    const t = i / (points.length - 1);
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const angle = Math.atan2(a.y - b.y, a.x - b.x);
    const u = mix(990, 429, t);
    const axis = 770 + 27 * Math.sin(t * Math.PI * .65);
    for (const v of [714, 833]) {
      const d = (v - axis) * .103;
      rows.push(vertex(offset(points[i], d * Math.sin(angle), -d * Math.cos(angle)), u, v, smooth(t * 8)));
    }
  }
  return rows;
}

// The spine flexes between the pelvis and shoulder. Fade the painted neck
// stump under the moving throat, keeping the dorsal silhouette intact.
function body(p, hip, chest, head) {
  const dx = chest.x - hip.x, dy = chest.y - hip.y;
  const length = Math.hypot(dx, dy);
  const rows = [];
  for (const u of [1, 64, 120, 205, 285, 344, 382, 405, 432, 462, 492, 510]) {
    const t = (u - 120) / 285;
    const along = t < 0 ? (u - 120) * .113 : t > 1 ? length + (u - 405) * .108 : t * length;
    const center = between(hip, chest, along / length);
    const arch = (1 - Math.abs(2 * clamp(t) - 1)) * (1 - p.spine * .37);
    for (const v of [305, 349, 369, 390, 420, 455, 503, 599]) {
      const neck = clamp((u - 344) / 148) * (1 - smooth((v - 390) / 113));
      const h = (465 - v) * .112 + arch;
      const at = offset(center, -dy * h / length, dx * h / length);
      const fade = 1 - smooth((u - 475) / 35);
      const nape = offset(head, -4, 2 + (350 - v) * .11);
      const fur = mix(u, 344 + (u - 344) * .36, neck);
      const edge = v === 305 ? 1 - smooth((u - 344) / 38) : 1;
      rows.push(vertex(between(at, nape, neck), fur, v, fade * edge));
    }
  }
  return rows;
}

const heads = {
  profile: [1, 259, 1, 126, 151],
  toward: [262, 510, 1, 378, 151],
  front: [520, 754, 1, 633, 151],
  away: [755, 998, 1, 867, 151],
  closed: [526, 755, 301, 640, 456],
  lick: [757, 996, 301, 866, 456],
};

function face(p, head, chest) {
  let name = p.lick ? "lick" : p.blink ? "closed" : "profile";
  if (p.gaze > .45) name = "away";
  else if (p.gaze < -1.45) name = "front";
  else if (p.gaze < -.45) name = "toward";
  const [left, right, top, ox, oy] = heads[name];
  const angle = -p.look * rad * (1 - .42 * Math.abs(p.gaze));
  const rows = [];
  const neck = direction(head, chest);
  for (const [v, blend, alpha] of [[top, 0, 1], [oy+27, 0, 1], [oy+64, .16, 1],
    [oy+88, .48, 1], [oy+110, .78, .64], [oy+132, 1, 0]]) {
    for (const u of [left, ox-38, ox+10, ox+58, right]) {
      const x = (u - ox) * .108, y = (oy - v) * .108;
      const at = offset(head, x * Math.cos(angle) - y * Math.sin(angle),
        x * Math.sin(angle) + y * Math.cos(angle));
      const across = x + 3;
      const base = offset(chest, across * Math.cos(neck) + 5 * Math.sin(neck),
        across * Math.sin(neck) - 5 * Math.cos(neck));
      // Keep the muzzle and tongue rigid while the nape follows the shoulder.
      const jaw = smooth((u - ox - 10) / 48) * (1 - smooth((v - oy - 88) / 32));
      const nape = smooth((ox - u) / 87) * smooth((v - oy + 10) / 80);
      rows.push(vertex(between(at, base, blend * (1 - .85 * jaw)), u, v, alpha * (1 - .9 * nape)));
    }
  }
  return rows;
}

export function createCoat(atlas) {
  const skin = createSkin(atlas);
  return (ctx, p, { hip, chest, head, legs, tail }) => {
    const behind = p.yaw <= .45;
    if (behind) skin(ctx, tailStrip(tail));
    skin(ctx, limb(legs[0]), .74, 3);
    skin(ctx, limb(legs[1]), .74, 3);
    skin(ctx, body(p, hip, chest, head), 1, 8);
    skin(ctx, limb(legs[2]), 1, 3);
    skin(ctx, limb(legs[3]), 1, 3);
    skin(ctx, face(p, head, chest), 1, 5);
    if (!behind) skin(ctx, tailStrip(tail));
  };
}
