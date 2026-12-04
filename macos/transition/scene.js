import { fitSign } from "../../src/components/fitSign.js";
import { animateFirelight, firelight } from "../../src/firelight.js";

const $ = selector => document.querySelector(selector);
const tavern = $(".tavern");
const room = $("#room"), facade = $("#facade"), opening = $("#opening");
const roomImage = $("#room img");
let outsideFire, insideFire;
const left = $(".left"), right = $(".right"), light = $("#light");
const first = $(".mount"), second = first.cloneNode(true);
second.classList.add("second");
right.append(second);
const mounts = [first, second];
const cinema = $("#cinema"), shade = $(".shade"), dusk = $(".dusk");
const upper = $(".upper"), lower = $(".lower"), threshold = $(".threshold");
const line = $(".line"), trace = $("#trace");
const clamp = t => Math.max(0, Math.min(1, t));
function ease(t, start, end) {
  const x = clamp((t - start) / (end - start));
  return x * x * (3 - 2 * x);
}

// Coordinates in the original paintings, normalized before the cover crop.
// The small notch at the crown keeps the stone carving on the wall.
const doors = {
  wide: {
    image: "tavern.jpg", ratio: 1672 / 941, hinge: .271, top: .104, bottom: .895,
    path: "M.271 .895V.415 C.271 .246 .355 .118 .475 .104 L.5 .151 .525 .104 C.645 .118 .729 .246 .729 .415 V.895Z",
  },
  tall: {
    image: "tavern-portrait.jpg", ratio: 941 / 1672, hinge: .192, top: .302, bottom: .724,
    path: "M.192 .724V.437 C.192 .367 .32 .309 .473 .302 L.5 .319 .527 .302 C.68 .309 .808 .367 .808 .437 V.724Z",
  },
};
let geometry, terminal = false, liveDesktop = false, fadeInFromDoor = false;
const artwork = new Map();
function preload(file) {
  if (!artwork.has(file)) {
    const image = new Image();
    image.src = file;
    artwork.set(file, image);
  }
  return artwork.get(file).decode();
}

function layout() {
  const w = innerWidth, h = innerHeight;
  const d = h >= w ? doors.tall : doors.wide;
  const width = Math.max(w, h * d.ratio), height = width / d.ratio;
  const gap = (d.top + d.bottom - 1) * height / 2;
  const center = h / 2 + gap;
  const spanX = width * (1 - 2 * d.hinge) / w;
  const spanY = height * (d.bottom - d.top) / h;
  geometry = { gap, spanX, spanY, zoom: 1.48 / Math.min(spanX, spanY) };
  cinema.style.setProperty("--door-width", spanX * w + "px");
  cinema.style.setProperty("--door-height", spanY * h + "px");
  cinema.style.setProperty("--crown", center - spanY * h * .43 + "px");
  cinema.style.setProperty("--sill", center + spanY * h / 2 + "px");
  tavern.style.setProperty("--exterior", 'url("' + d.image + '")');
  // Keep every painted layer exactly viewport-sized. Map the cutouts and
  // hinges into that crop instead of resizing the scene at unlock.
  facade.style.transformOrigin = "50% " + center + "px";
  const crop = "translate(" + (1-width/w)/2 + " " + (1-height/h)/2 +
    ") scale(" + width/w + " " + height/h + ")";
  for (const path of document.querySelectorAll("clipPath path")) path.setAttribute("transform", crop);
  $("#outside path").setAttribute("d", "M0 0H1V1H0Z " + d.path);
  $("#inside path").setAttribute("d", d.path);
  opening.style.setProperty("--depth", width * .85 + "px");
  opening.style.perspectiveOrigin = "50% " + center + "px";
  left.style.transformOrigin = (1-spanX) * 50 + "% 50%";
  right.style.transformOrigin = (1+spanX) * 50 + "% 50%";
  return d.image;
}

// macOS supplies the fade to dark on unlock. Preview and an unlocked saver
// start on the closed door, so they need to play that first beat themselves.
window.beginCinema = fromDoor => {
  if (terminal) return;
  fadeInFromDoor = fromDoor;
  const board = first.getBoundingClientRect();
  cinema.style.setProperty("--sign-top", board.top + "px");
  cinema.style.setProperty("--sign-bottom", board.bottom + "px");
  cinema.hidden = false;
  draw(0);
};

function lightDoor(t) {
  const dip = fadeInFromDoor ? .13 : 0;
  const u = clamp((t - dip) / (1 - dip));
  const dark = dip ? ease(t, 0, dip) : 1;
  shade.style.opacity = dark * (1 - ease(u, .015, .28));
  dusk.style.opacity = dark * (1 - ease(u, .09, .38));
  const spill = 1 - ease(u, .18, .26);
  lower.style.opacity = ease(u, 0, .12) * spill;
  upper.style.opacity = ease(u, .035, .16) * spill;
  threshold.style.opacity = ease(u, .04, .18) * (1 - ease(u, .24, .36));
  // Withdraw the fixed seam before the camera starts moving.
  return clamp((u - .14) / .86);
}

function draw(t) {
  if (terminal) {
    const collapse = ease(t, .06, .46);
    const erase = ease(t, .43, .76);
    line.style.transform = "scaleY(" + (1 - .99 * collapse) + ")";
    line.style.opacity = 1 - ease(t, .32, .47);
    trace.style.opacity = ease(t, .31, .45) * (1 - ease(t, .68, .78));
    trace.style.transform = "scaleX(" + (1 - .998 * erase) + ")";
    return;
  }
  const { gap, spanX, spanY, zoom } = geometry;
  const motion = cinema.hidden ? t : lightDoor(t);
  // The pinned lock frame must stay identical to the static system wallpaper.
  const now = Date.now() / 1000;
  outsideFire?.paint(now, ease(t, 0, .12) * (1 - ease(t, .72, .86)));
  if (!liveDesktop) insideFire?.paint(now, ease(motion, .04, .25));
  const swing = ease(motion, 0, .68);
  facade.classList.toggle("closed", swing === 0);
  left.style.transform = swing ? "rotateY(" + 112 * swing + "deg)" : "none";
  right.style.transform = swing ? "rotateY(" + -112 * swing + "deg)" : "none";
  opening.style.setProperty("--shade", .77 * swing);
  opening.style.setProperty("--warmth", cinema.hidden ? 0 : 1 - ease(motion, .11, .34));
  light.style.opacity = ease(motion, cinema.hidden ? .1 : .025, .32) * (1 - ease(motion, .32, .65));

  const advance = ease(motion, .34, .86);
  const scale = zoom ** advance;
  facade.style.transform = advance ? "translateY(" + (-gap * advance) + "px) scale(" + scale + ")" : "none";
  facade.style.opacity = 1 - ease(t, .76, .86);
  if (liveDesktop) {
    // Only the painted doorway moves. Dim bright windows as the crack opens,
    // then leave the underlying desktop at its native position and brightness.
    tavern.style.setProperty("--veil", .32 * (1 - ease(motion, .18, .68)));
    return;
  }
  // The room moves more slowly than the doorway. Its final pixels align
  // with the desktop wallpaper, including when the display is vertical.
  const inside = Math.min(1, Math.max(spanX, spanY) * scale + .015);
  const shift = gap * (1 - advance) * clamp((1 - inside) * 6);
  room.style.transform = "translateY(" + shift + "px) scale(" + inside + ")";
  room.style.filter = "brightness(" + (.77 + .23 * ease(t, .25, .78)) + ")";
}

// RoomWindow loads its own copy of the local scene underneath Finder's icons.
window.showWallpaper = async file => {
  facade.hidden = true;
  roomImage.src = file;
  await roomImage.decode();
  animateFirelight(room, roomImage, file);
  return true;
};

window.warm = async file => {
  const exterior = layout();
  roomImage.src = file;
  await Promise.all([roomImage.decode(), preload(exterior), preload("bolted-oak.png")]);
  outsideFire?.destroy();
  insideFire?.destroy();
  outsideFire = firelight($("#sconces"), artwork.get(exterior), exterior);
  insideFire = firelight(room, roomImage, file);
  return true;
};
window.prepare = (mode, message, desktop = false, still = false) => {
  cinema.hidden = true;
  terminal = mode === "terminal";
  liveDesktop = !terminal && desktop;
  document.body.classList.toggle("live-desktop", liveDesktop);
  tavern.hidden = terminal;
  $("#terminal").hidden = !terminal;
  const text = message.replace(/\r\n?/g, "\n").trimEnd();
  if (terminal) {
    $("#output").textContent = text || "Awaiting message...";
  } else {
    layout();
    // Compile and draw offscreen before the first moving frame. The lock
    // wallpaper renderer only needs a still and never allocates a GPU scene.
    if (!still) outsideFire?.prime();
    for (const mount of mounts) {
      mount.querySelector("p").textContent = text;
      fitSign(mount);
    }
  }
  draw(0);
  return true;
};
// AppKit supplies one shared progress value, even when WebKit throttles a
// recently hidden panel's requestAnimationFrame callbacks.
window.renderTransition = draw;
window.renderLockFrame = (seconds, period) => {
  outsideFire.loopFrame(seconds, period);
  const scroll = .5 - .5 * Math.cos(2 * Math.PI * seconds / period);
  for (const text of document.querySelectorAll(".inscription p")) {
    for (const animation of text.getAnimations()) {
      animation.pause();
      animation.currentTime = scroll * (animation.effect.getComputedTiming().duration - 1);
    }
  }
};
window.stopScene = () => {
  for (const mount of mounts) {
    const text = mount.querySelector("p");
    text.getAnimations().forEach(animation => animation.cancel());
    text.textContent = "";
  }
  $("#output").textContent = "";
};
