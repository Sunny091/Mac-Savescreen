const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = t => Math.min(1, Math.max(0, t));
const smooth = t => clamp(t) ** 2 * (3 - 2 * clamp(t));
const ramp = (t, a, b) => smooth((t - a) / (b - a));
const pulse = t => Math.sin(Math.PI * clamp(t));

export const LID = 93;
export const FEET = [
  { front: false, far: true, x: -13, y: 3 },
  { front: true, far: true, x: 20, y: 3 },
  { front: false, far: false, x: -18, y: 0 },
  { front: true, far: false, x: 15, y: 0 },
];

export function nextVisit(previous) {
  const games = ["stairs", "stairs", "pounce", "stretch", "chase"].filter(game => game !== previous?.game);
  return {
    game: previous ? games[Math.floor(Math.random() * games.length)] : "stairs",
    side: Math.random() < .5 ? 1 : -1,
    barrel: !previous || Math.random() < .6,
    peek: Math.random() < .65,
    pause: .8 + Math.random() * 1.2,
    pace: .93 + Math.random() * .15,
  };
}

// Travel always increases. Mirror the entire skeleton at render time.
// Coordinates are hundredths of a barrel height, positive up from the paving.
export function createVisit(width, barrel, plan, stairs) {
  const cask = plan.side > 0 ? barrel : width - barrel;
  const clips = [];
  let duration = 0;
  let x = -135;
  let z = 0;
  let onStairs = false;

  function clip(seconds, sample) {
    clips.push({ start: duration, seconds, x, z, onStairs, sample });
    duration += seconds;
  }

  function watch(seconds) {
    clip(seconds, (p, t) => {
      const sniff = pulse(t) ** 2;
      p.shift = 5 * sniff;
      p.body -= 6 * sniff;
      p.pitch -= 15 * sniff;
      p.neck += 34 * sniff;
      p.look += 26 * sniff + 6 * Math.sin(TAU * 2 * t) * sniff;
      p.tail += 16 * sniff;
      p.blink = Math.abs(t - .75) < .035;
    });
  }

  function run(to, slow = false) {
    const start = x;
    const distance = to - start;
    if (distance < 1) return;
    const cycles = Math.max(1, Math.round(distance / (slow ? 43 : 76)));
    const end = cycles + .65;
    // Integrate a trapezoidal speed profile. The first and last steps are shorter.
    const travel = s => {
      const ease = .55;
      const edge = Math.min(s, end - s);
      const d = edge < ease ? edge * edge / (2 * ease) : edge - ease / 2;
      const fraction = d / (end - ease);
      return start + distance * (s < end / 2 ? fraction : 1 - fraction);
    };

    // Plan every footfall in world space. Between swings the paw stays on
    // exactly the same stone while the shoulder or hip travels over it.
    const duty = slow ? .57 : .31;
    const phases = slow ? [.5, .68, 0, .18] : [.09, .49, 0, .40];
    const swings = phases.map(phase => {
      const steps = [];
      for (let lift = phase; lift < end; lift++) {
        const last = end - lift < 1.28;
        const land = Math.min(end, lift + 1 - duty);
        steps.push({ lift, land, target: last ? to : travel(land + duty / 2) });
        if (last) break;
      }
      return steps;
    });

    clip(end * (slow ? .55 : .34), (p, t) => {
      const s = t * end;
      const moving = ramp(s, 0, .5) * ramp(end - s, 0, .55);
      const wave = TAU * s;
      p.x = travel(s);
      p.body += moving * (slow ? -4 + Math.sin(2 * wave) : -6 + 5 * Math.cos(2 * wave));
      p.pitch += moving * (slow ? -5 : -11 * Math.sin(wave) - 5);
      p.neck += moving * (slow ? 16 : 37 + 8 * Math.cos(wave));
      p.look += moving * (5 + 6 * Math.sin(wave - .6));
      p.tail += moving * (slow ? 18 : -40 + 10 * Math.sin(wave - 1));
      p.spine = moving * (slow ? 1 : 5 * Math.sin(wave - .7));
      p.feet.forEach((foot, index) => {
        let anchor = start;
        for (const step of swings[index]) {
          if (s <= step.lift) break;
          if (s >= step.land) {
            anchor = step.target;
            continue;
          }
          const u = (s - step.lift) / (step.land - step.lift);
          anchor = mix(anchor, step.target, smooth(u));
          // Leave room between wrist and shoulder even at the lowest stride.
          foot.y += (slow ? 9 : foot.front ? 10 : 13) * pulse(u) ** 1.5;
          foot.angle = (slow ? 16 : 36) * Math.sin(TAU * u) * pulse(u);
          break;
        }
        foot.x += anchor - p.x;
      });
    });
    x = to;
  }

  function leap(to, landing, lift, hunting = false) {
    const start = x;
    const rise = landing - z;
    const seconds = Math.sqrt(lift / 140);
    const light = (p, dx, y, alpha) => { p.bug = { x: to - p.x + dx, y, alpha }; };

    // Load the hind legs. During a hunt the shoulders sink first, like a play bow.
    clip(hunting ? plan.pause + 1 : .35, (p, t) => {
      const load = smooth(t);
      p.body -= 11 * load;
      p.shift = -5 * load;
      p.pitch -= 17 * load;
      p.neck += 42 * load;
      p.look += 18 * load;
      p.tail += 38 * load;
      if (hunting) {
        p.shift += 2 * Math.sin(8 * Math.PI * t) * pulse(t);
        p.wiggle = 4 * Math.sin(8 * Math.PI * t) * pulse(t);
        p.tail += 17 * Math.sin(7 * Math.PI * t) * pulse(t);
        p.look -= 18 * pulse(t);
        light(p, 12 * Math.sin(TAU * t), 10 + 64 * (1 - load) + 8 * Math.sin(2 * TAU * t), ramp(t, 0, .2));
      }
    });

    clip(seconds, (p, elapsed) => {
      const t = elapsed * (1 - clamp(1 - elapsed / .09) ** 2);
      const launch = ramp(t, 0, .19);
      const reach = ramp(t, .47, .84);
      const land = ramp(t, .84, 1);
      const arc = 4 * lift * t * (1 - t);
      // Clear the rim vertically before travelling over the lid.
      const progress = t - Math.sign(rise) * .085 * pulse(t);
      p.x = mix(start, to, progress);
      p.z += rise * t + arc;
      p.body -= 11 * (1 - launch) + 7 * land;
      p.shift = -5 * (1 - launch);
      p.pitch += -17 + (rise > 0 ? 52 : 32) * launch - (rise > 0 ? 60 : 40) * reach + 15 * land;
      p.neck += 42 - 23 * launch + 17 * pulse(t) + 5 * reach;
      p.look += 18 - 38 * launch + 43 * reach - 8 * land;
      p.tail += 38 - 76 * launch + 69 * reach - 26 * land;
      p.spine = 4 * pulse(t);
      p.feet.forEach(foot => {
        const stagger = foot.far ? .025 : 0;
        const leave = ramp(t, foot.front ? 0 : .045, (foot.front ? .24 : .31) + stagger);
        const touch = ramp(t, (foot.front ? .72 : .82) + stagger, foot.front ? .94 : 1);
        const stretch = foot.front ? 10 + 14 * reach : -20 + 27 * reach;
        foot.x += mix(mix(start - p.x, stretch, leave), to - p.x, touch);
        const tucked = foot.front ? 15 - 16 * reach : (rise < 0 ? 12 : 5) * pulse(t);
        // Once the toes push off, tuck from extension, not from the distant floor.
        const push = -Math.min(foot.front ? 7 : 17, rise * t + arc);
        foot.y += mix(mix(push, tucked, leave), rise * (1 - t) - arc, touch);
        foot.angle = leave * (1 - touch) * (foot.front ? 32 - 48 * reach : 64);
      });
      if (hunting) light(p, 49 * t ** 5, 10 + 51 * t ** 6, 1);
    });
    x = to;
    z = landing;

    // Absorb the impact, then follow the escaping light with the head.
    clip(hunting ? 1.12 : .46, (p, t) => {
      const settle = 1 - ramp(t, .12, hunting ? .48 : 1);
      const impact = pulse(t / .32);
      p.body -= 7 * settle + 6 * impact;
      p.pitch -= 10 * settle + 5 * impact;
      p.neck += 24 * settle + 13 * impact;
      p.look += 15 * settle + 10 * impact;
      p.tail += 5 * settle + 14 * impact;
      if (hunting) {
        p.look -= 30 * pulse(t);
        light(p, 49 + 55 * t, 61 + 55 * t + 9 * Math.sin(TAU * t), 1 - smooth(t));
      }
    });
  }

  function stretch() {
    clip(2.65, (p, t) => {
      const bow = ramp(t, .12, .42) * (1 - ramp(t, .7, .95));
      const reach = ramp(t, 0, .34) * (1 - ramp(t, .78, 1));
      p.pitch -= 30 * bow;
      p.body -= 5 * bow;
      p.shift -= 4 * bow;
      p.neck += 46 * bow;
      p.look += 16 * bow;
      p.tail += 26 * bow;
      p.blink = bow > .8;
      for (const f of p.feet.filter(f => f.front)) {
        f.x += 16 * reach;
        f.y += 5 * Math.sin(Math.PI * reach);
      }
    });
  }

  function perch() {
    run(cask - 96);
    leap(cask, LID, 76);
    clip(4.2 + plan.pause, (p, t) => {
      const sit = ramp(t, 0, .16) * (1 - ramp(t, .82, 1));
      const wash = ramp(t, .21, .34) * (1 - ramp(t, .69, .8));
      const lick = (.5 - .5 * Math.cos(TAU * (t - .34) * 8)) * wash;
      p.body -= 9 * sit;
      p.pitch += 44 * sit;
      p.shift = -5 * sit;
      p.neck -= 12 * sit;
      p.neck += 32 * wash;
      p.look += 25 * wash + 11 * lick;
      p.nod = 6 * wash + 4 * lick;
      p.drape = sit;
      p.blink = wash > .8 || Math.abs(t - .17) < .016;
      p.lick = lick > .54;
      const paw = p.feet.find(f => f.front && !f.far);
      paw.x += 3 * wash;
      paw.y += 17 * wash + 1.5 * lick;
      paw.angle = -40 * wash;
    });
    leap(cask + 96, 0, 55);
  }

  // A turn is a sequence of small steps. Project each paw onto the tread
  // separately so the body can pivot without dragging all four paws.
  function stance(f, yaw) {
    const depth = f.far ? 1 : -1;
    return {
      x: f.x * (1 - .43 * Math.abs(yaw)) - depth * yaw * 5,
      y: f.y + yaw * (f.front ? 2.5 : -2.5),
    };
  }

  function turn(from, to) {
    clip(.5 + .23 * Math.abs(to - from), (p, t) => {
      p.yaw = mix(from, to, smooth(t));
      p.gaze = mix(from, to, ramp(t, .12, .56));
      p.nod = 3 * pulse((t - .12) / .44);
      p.body -= 2 * pulse(t);
      p.tail -= 12 * pulse(t);
      p.feet.forEach((f, i) => {
        const delay = [ .36, 0, .56, .17 ][i];
        const u = clamp((t - delay) / .44);
        const a = stance(f, from), b = stance(f, to);
        f.x = mix(a.x, b.x, smooth(u));
        f.y = mix(a.y, b.y, smooth(u)) + 6 * pulse(u);
      });
    });
  }

  function bound(to, level) {
    const start = x, floor = z;
    const rise = level - floor;
    const yaw = Math.sign(rise);
    const height = 10 + Math.abs(rise) * .32;
    clip(.48 + Math.abs(rise) * .003, (p, t) => {
      const travel = ramp(t, .13, .81);
      const air = clamp((t - .18) / .61);
      const lift = 4 * air * (1 - air);
      const load = pulse(t / .29) + pulse((t - .74) / .26);
      p.x = mix(start, to, travel);
      p.z = mix(floor, level, travel) + height * lift;
      p.treads = [floor, level];
      p.yaw = p.gaze = yaw;
      p.body -= 6 * load;
      p.pitch += (yaw * 22 + 15 * Math.cos(Math.PI * air)) * lift - 7 * load;
      p.neck += 27 * lift;
      p.look += (yaw > 0 ? -7 : 18) * lift + 6 * load;
      p.tail -= 32 * lift;
      p.feet.forEach(f => {
        const a = stance(f, yaw);
        const delay = f.far ? .035 : 0;
        const u = clamp((t - (f.front ? .14 : .23) - delay) / .62);
        const reach = smooth(u);
        f.x = a.x + mix(start, to, reach) - p.x;
        f.y = a.y + mix(floor, level, reach) - p.z
          + (height + 7) * 4 * u * (1 - u);
        // On a deep descent the trailing paws fold below the hips. Letting
        // them pass the hip reverses the knee in a single frame.
        const shoulderRise = 15 * Math.sin(p.pitch * Math.PI / 180) + 2 * yaw;
        const limit = p.body + (f.front ? shoulderRise : -shoulderRise) - 13;
        f.y = Math.min(f.y, limit);
        f.angle = 21 * Math.sin(TAU * u);
      });
    });
    x = to;
    z = level;
  }

  function climb() {
    const span = Math.min(width * .122, 125);
    const stride = span / stairs.length;
    run(width / 2 - span);
    onStairs = true;
    turn(0, 1);
    for (const level of stairs) bound(x + stride, level);
    turn(1, 0);
    clip(plan.pause + .6, (p, t) => {
      p.gaze = -2 * ramp(t, 0, .26) * (1 - ramp(t, .76, 1));
      p.look = 24 * Math.sin(TAU * t) * pulse(t);
      p.nod = 2 * pulse(t);
      p.tail += 9 * pulse(t);
    });
    turn(0, -1);
    for (const level of [0, ...stairs.slice(0, -1)].reverse()) bound(x + stride, level);
    turn(-1, 0);
    onStairs = false;
  }

  if (plan.peek) {
    run(1, true);
    watch(plan.pause);
  }
  if (plan.barrel && plan.side < 0) perch();
  if (plan.game === "stairs") {
    climb();
  } else {
    const start = width * .39;
    run(start);
    if (plan.game === "stretch") {
      stretch();
      run(width * .57, true);
    } else {
      leap(width * .51, 0, 25, true);
      if (plan.game === "chase") leap(width * .62, 0, 19);
      else watch(plan.pause);
    }
  }
  if (plan.barrel && plan.side > 0) perch();
  run(width + 135);

  return {
    barrel, duration: duration / plan.pace,
    sample(seconds) {
      const time = seconds * plan.pace;
      const clip = clips.find(c => time < c.start + c.seconds) ?? clips.at(-1);
      const p = {
        time, x: clip.x, z: clip.z, body: 33 + .45 * Math.sin(time * 4), shift: 0,
        pitch: 0, neck: 24, look: 0, drape: 0, yaw: 0, gaze: 0,
        nod: 0, wiggle: 0, spine: 0, lick: false,
        tail: 46 + 5 * Math.sin(time * 5), blink: false,
        feet: FEET.map(f => ({ ...f, angle: 0 })),
      };
      clip.sample(p, clamp((time - clip.start) / clip.seconds));
      if (clip.onStairs) p.treads ??= [clip.z];
      p.x = plan.side > 0 ? p.x : width - p.x;
      return p;
    },
  };
}
