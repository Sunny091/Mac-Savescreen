import { ATLAS_SIZE, conditions, drawVolume, loopConditions, volumeRenderer } from "./flameVolume.js";

// Positions are wick coordinates in the original, uncropped paintings.
// Each row is [x, baseY, height, kind, optional half-width]. Separate tongues
// above a log share the same draught but rise at different rates.
const sources = {
  "tavern.jpg": [
    [291, 365, 57, "lamp", 20], [1394, 365, 55, "lamp", 20],
    [73, 702, 28], [99, 732, 21], [1556, 705, 22], [1583, 686, 25],
    [20, 449, 18], [51, 451, 15], [1618, 453, 12], [1653, 450, 16],
    [63, 311, 21, "glass"], [78, 384, 20, "glass"], [1634, 296, 32, "glass"],
  ],
  "tavern-portrait.jpg": [
    [74, 745, 46, "lamp", 16], [862, 745, 45, "lamp", 16],
    [45, 1080, 22], [64, 1106, 18], [861, 1104, 17], [883, 1085, 23],
    [357, 337, 20, "glass"], [473, 281, 23, "glass"], [592, 337, 19, "glass"],
    [436, 354, 17, "glass"], [512, 351, 16, "glass"],
  ],
  "01-left-hearth.png": [
    [168, 819, 51, "lamp", 22], [439, 856, 45], [1057, 877, 42], [1379, 1543, 47],
    [657, 1518, 93, "log", 28], [693, 1506, 66, "log", 19],
    [736, 1490, 121, "hearth", 44], [791, 1510, 51, "log", 18],
    [834, 1525, 50, "log", 15], [866, 1544, 37, "log", 11],
  ],
  "02-center-taproom.png": [
    [465, 196, 35], [529, 149, 44], [644, 151, 37], [734, 132, 38],
    [857, 155, 42], [919, 195, 31], [580, 224, 24], [797, 223, 21],
    [50, 517, 12], [73, 502, 18], [100, 520, 20], [276, 528, 12],
    [287, 535, 11], [334, 552, 10], [353, 558, 13], [372, 554, 16],
    [548, 736, 17], [752, 729, 10], [761, 727, 9], [914, 713, 20], [946, 696, 24],
    [1662, 725, 26], [110, 1030, 51],
    [896, 541, 35, "lamp", 16], [1924, 532, 31, "lamp", 16], [2258, 712, 29, "lamp", 10],
    [186, 808, 58, "log", 17], [214, 790, 100, "hearth", 37], [247, 802, 40, "log", 15],
  ],
  "03-right-gallery.png": [
    [657, 509, 41, "lamp", 18], [390, 986, 54], [1037, 744, 20], [1073, 765, 18],
    [472, 657, 12], [492, 644, 17], [513, 656, 10], [2389, 457, 25],
    [34, 727, 13], [193, 910, 13], [217, 904, 15], [292, 907, 16], [429, 934, 16],
  ],
  "04-ipad-guestroom.png": [[2237, 882, 52, "lamp", 16]],
};

const clamp = n => Math.max(0, Math.min(1, n));
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

function element(parent, tag, style) {
  const node = document.createElement(tag);
  Object.assign(node.style, { position: "absolute", ...style });
  parent.append(node);
  return node;
}

// Remove the painted hot core, keeping the existing bounce light, wick and
// fixtures. File-backed WebKit canvases can composite but cannot read pixels.
function backdrop(image, x, y, w, h, floor) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, -x, -y);
  ctx.globalCompositeOperation = "darken";
  ctx.fillStyle = floor;
  ctx.fillRect(0, 0, w, h);
  return canvas;
}

function flame(layer, image, [x, y, height, kind, radius = Math.ceil(height * .44)]) {
  const wood = kind === "log" || kind === "hearth";
  const rough = wood ? 1 : kind === "lamp" ? .60 : 0;
  const seed = x * .381 + y * .729;
  const reach = height * (kind === "lamp" ? 3.7 : kind === "hearth" ? 3.9 : 2.5);
  const position = (left, top, w, h) => ({
    left: left / image.naturalWidth * 100 + "%", top: top / image.naturalHeight * 100 + "%",
    width: w / image.naturalWidth * 100 + "%", height: h / image.naturalHeight * 100 + "%",
  });
  const halo = element(layer, "div", position(x - reach, y - height * .46 - reach, 2 * reach, 2 * reach));
  const warm = element(halo, "div", {
    inset: "0", background: "radial-gradient(circle, #ffce5f, #ff8d15a8 30%, transparent 71%)",
  });
  const shadow = element(halo, "div", {
    inset: "0", background: "radial-gradient(circle, #451600, #260d00aa 34%, transparent 71%)",
  });

  const h = Math.ceil(height * 1.28), w = radius * 2;
  const canvas = element(layer, "canvas", {
    ...position(x - radius, y - h, w, h),
    maskImage: "radial-gradient(ellipse 50% 70% at 50% 56%, black 57%, transparent 99%), " +
      `linear-gradient(to top, transparent, black ${wood ? 22 : 10}%)`,
    maskComposite: "intersect",
  });
  const scale = Math.min(2, 160 / h);
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  const base = backdrop(image, x - radius, y - h, w, h,
    wood ? "#be5917" : kind === "lamp" ? "#ffac20" : "#eb7c15");
  const tile = { width: canvas.width, height: canvas.height, aspect: w / height, rough, seed };

  return {
    tile,
    render(gpu, seconds, period) {
      const motion = period ? loopConditions(seconds, seed, rough, period) : conditions(seconds, seed, rough);
      const intensity = motion.heat * (.65 + .35 * rough) - .55 * motion.z;
      const size = 1 + .11 * motion.z + .035 * intensity;
      halo.style.transform = `translate(${motion.x * 10}%, ${(1 - motion.height) * 10}%) scale(${size})`;
      warm.style.opacity = String(.025 + .17 * Math.max(0, intensity));
      shadow.style.opacity = String(.02 + .20 * Math.max(0, -intensity));
      canvas.hidden = !gpu;
      if (gpu) drawVolume(gpu, tile, motion);
    },
    composite(atlas) {
      const { left, top, width, height } = tile;
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(base, 0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(atlas, left, top, width, height, 0, 0, width, height);
    },
  };
}

// Pack the small patches in rows so all flames share one WebGL context
// and a single transfer to the 2D compositor per frame.
function pack(lights) {
  let left = 0, top = 0, rowHeight = 0, width = 0;
  const tiles = lights.map(light => light.tile).sort((a, b) => b.height - a.height);
  for (const tile of tiles) {
    if (left + tile.width > ATLAS_SIZE) {
      top += rowHeight;
      left = rowHeight = 0;
    }
    Object.assign(tile, { left, top });
    left += tile.width;
    width = Math.max(width, left);
    rowHeight = Math.max(rowHeight, tile.height);
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = top + rowHeight;
  if (canvas.height > ATLAS_SIZE) throw new Error("Firelight patches exceed the render atlas");
  return canvas.getContext("2d");
}

// The same crop is used by CSS background-size:cover, object-fit:cover and
// the native desktop. Keep the fire attached to the painting across resizes.
export function firelight(host, image, file) {
  const layer = element(host, "div", { pointerEvents: "none", opacity: "0" });
  layer.className = "firelight";
  layer.hidden = true;
  const lights = (sources[file] || []).map(source => flame(layer, image, source));
  const atlas = pack(lights);
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    const scale = Math.max(w / image.naturalWidth, h / image.naturalHeight);
    const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
    Object.assign(layer.style, {
      width: width + "px", height: height + "px", left: (w-width)/2 + "px", top: (h-height)/2 + "px",
    });
  }
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  let lastFrame = -1;
  function update(seconds, period = 0) {
    const frame = Math.floor(seconds * 30);
    if (!period && (reduced.matches || frame === lastFrame)) return;
    lastFrame = period ? -1 : frame;
    const gpu = volumeRenderer();
    if (period && !gpu) throw new Error("WebGL 2 is required for animated wallpaper export");
    for (const light of lights) light.render(gpu, period ? seconds : frame / 30, period);
    if (gpu) {
      atlas.drawImage(gpu.renderer.domElement, 0, 0);
      for (const light of lights) light.composite(atlas.canvas);
    }
  }
  return {
    loopFrame(seconds, period) {
      layer.hidden = false;
      layer.style.opacity = "1";
      update(seconds, period);
    },
    prime() {
      if (lastFrame < 0) update(Date.now() / 1000);
    },
    paint(seconds, amount = 1) {
      const opacity = reduced.matches ? 0 : clamp(amount);
      if (layer.hidden !== !opacity) layer.hidden = !opacity;
      if (layer.style.opacity !== String(opacity)) layer.style.opacity = String(opacity);
      if (opacity) update(seconds);
    },
    destroy() {
      observer.disconnect();
      layer.remove();
    },
  };
}

export function animateFirelight(host, image, file) {
  const fire = firelight(host, image, file);
  let frame;
  function tick() {
    if (document.hidden) return;
    // Both the room behind the doors and the desktop use the same clock.
    fire.paint(Date.now() / 1000);
    if (!reduced.matches) frame = requestAnimationFrame(tick);
  }
  function restart() {
    cancelAnimationFrame(frame);
    tick();
  }
  reduced.addEventListener("change", restart);
  document.addEventListener("visibilitychange", restart);
  tick();
  return () => {
    reduced.removeEventListener("change", restart);
    document.removeEventListener("visibilitychange", restart);
    cancelAnimationFrame(frame);
    fire.destroy();
  };
}
