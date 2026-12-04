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

function surface(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d");
}

// Split a small patch into fixed scenery and emitted light. For each channel
// min(pixel, floor) + max(pixel - floor, 0) reconstructs the painting. Only
// the second term moves, so dark brick joints and ironwork don't bend. Canvas
// blending works for bundled file: images without reading back their pixels.
function splitLight(image, x, y, w, h, floor) {
  const base = surface(w, h);
  base.drawImage(image, -x, -y);
  base.globalCompositeOperation = "darken";
  base.fillStyle = floor;
  base.fillRect(0, 0, w, h);

  const pad = Math.ceil(h * .38);
  const fire = surface(w + 2 * pad, h + 2 * pad);
  fire.drawImage(image, pad - x, pad - y);
  fire.fillStyle = floor;
  fire.globalCompositeOperation = "lighten";
  fire.fillRect(0, 0, fire.canvas.width, fire.canvas.height);
  fire.globalCompositeOperation = "difference";
  fire.fillRect(0, 0, fire.canvas.width, fire.canvas.height);
  return { base: base.canvas, fire: fire.canvas, pad };
}

function flame(layer, image, [x, y, height, kind, radius = Math.ceil(height * .44)]) {
  const wood = kind === "log" || kind === "hearth";
  const phase = x * .381 + y * .729;
  const speed = (wood ? 1.45 : kind === "lamp" ? 1.14 : 1) * (1 + .14 * Math.sin(phase));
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

  // Sample only the small painted tongue. Feather the edges into the original
  // so the wick, lantern bars, stonework and grate stay in their original places.
  const h = Math.ceil(height * 1.28), w = radius * 2;
  const canvas = element(layer, "canvas", {
    ...position(x - radius, y - h, w, h),
    maskImage: "radial-gradient(ellipse 50% 68% at 50% 56%, black 55%, transparent 99%)",
  });
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const floor = wood ? "#b35418" : kind === "lamp" ? "#eb9c19" : "#d76410";
  const { base, fire, pad } = splitLight(image, x - radius, y - h, w, h, floor);
  const sway = kind === "glass" ? .16 : wood ? .43 : .40;

  return (seconds, wind) => {
    const t = seconds * speed, p = phase;
    const lean = .45 * wind + .40 * Math.sin(4.1*t+p) + .22 * Math.sin(8.7*t-p);
    const pulse = .46 * Math.sin(5.3*t+p) + .29 * Math.sin(10.7*t-p)
      + .15 * Math.sin(17*t+2*p) + .10 * Math.sin(26.3*t+p);
    const strength = pulse - .24 * Math.abs(lean);
    const lift = (wood ? .17 : .105) * strength;
    const dx = radius * sway * lean;
    halo.style.transform = `translate(${dx * 150 / reach}%, ${-lift * height * 60 / reach}%)`;
    warm.style.opacity = String(.035 + .23 * Math.max(0, strength));
    shadow.style.opacity = String(.025 + .29 * Math.max(0, -strength));

    // Inverse warp: displacement grows above the fuel. A travelling wave
    // reaches the tip later than the base, bending the silhouette as it rises.
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(base, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    for (let row = 0; row < h; row++) {
      const u = (h - row) / height;
      const bend = u * (dx + radius * sway * .47 * Math.sin(11*t - 5*u + p));
      const rise = u * (1 + lift + .024 * Math.sin(14*t - 4*u - p));
      const pinch = radius * u * .12 * Math.sin(13*t - 6*u + p);
      ctx.drawImage(fire, pad - bend - pinch, pad + h - height * rise, w + 2*pinch, 1, 0, row, w, 1);
    }
  };
}

// The same crop is used by CSS background-size:cover, object-fit:cover and
// the native desktop. Keep the fire attached to the painting across resizes.
export function firelight(host, image, file) {
  const layer = element(host, "div", { pointerEvents: "none", opacity: "0" });
  layer.className = "firelight";
  layer.hidden = true;
  const lights = (sources[file] || []).map(source => flame(layer, image, source));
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
  let last = -Infinity;
  return {
    paint(seconds, amount = 1) {
      const opacity = reduced.matches ? 0 : clamp(amount);
      if (layer.hidden !== !opacity) layer.hidden = !opacity;
      if (layer.style.opacity !== String(opacity)) layer.style.opacity = String(opacity);
      if (!opacity || Math.abs(seconds - last) < 1/31) return;
      last = seconds;
      const wind = .68 * Math.sin(seconds * 1.59) + .32 * Math.sin(seconds * 3.71);
      for (const draw of lights) draw(seconds, wind);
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
