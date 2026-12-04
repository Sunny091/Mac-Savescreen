// Bend one continuous fur texture along a strip of paired vertices. Rasterize
// only the small moving strip: clipping separate Canvas triangles leaves
// antialiased cracks along every shared edge, especially on pale fur.
export function createSkin(atlas) {
  const surface = document.createElement("canvas");
  surface.width = atlas.width;
  surface.height = atlas.height;
  const brush = surface.getContext("2d", { willReadFrequently: true });
  brush.drawImage(atlas, 0, 0);
  const pixels = brush.getImageData(0, 0, atlas.width, atlas.height).data;
  // Cool skylight on the coat, with the white bib and socks left neutral.
  for (let i = 0; i < pixels.length; i += 4) {
    const light = pixels[i+1] / 255;
    const silver = 4 * light * (1 - light);
    const contrast = 65 * (light - .41);
    pixels[i] += (contrast + 4) * silver;
    pixels[i+1] += (contrast + 15) * silver;
    pixels[i+2] += (contrast + 28) * silver;
  }
  const stride = atlas.width * 4;
  const texel = atlas.width / 1000;
  let tile;

  function triangle(a, b, c, width, tint) {
    const bx = b.x - a.x, by = b.y - a.y;
    const cx = c.x - a.x, cy = c.y - a.y;
    const det = bx * cy - by * cx;
    if (Math.abs(det) < .001) return;
    const x0 = Math.floor(Math.min(a.x, b.x, c.x));
    const x1 = Math.ceil(Math.max(a.x, b.x, c.x));
    const y0 = Math.floor(Math.min(a.y, b.y, c.y));
    const y1 = Math.ceil(Math.max(a.y, b.y, c.y));
    const out = tile.data;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const dx = x + .5 - a.x, dy = y + .5 - a.y;
        const s = (dx * cy - dy * cx) / det;
        const t = (dy * bx - dx * by) / det;
        const r = 1 - s - t;
        if (Math.min(r, s, t) < -1e-7) continue;
        const u = (r * a.u + s * b.u + t * c.u) * texel;
        const v = (r * a.v + s * b.v + t * c.v) * texel;
        const i = Math.floor(v) * stride + Math.floor(u) * 4;
        const fx = u % 1, fy = v % 1;
        const dest = (y * width + x) * 4;
        // Interpolate the alpha-weighted color so transparent pixels cannot
        // bleed dark outlines into the white socks or the shoulder blend.
        const tl = (1-fx) * (1-fy) * pixels[i+3];
        const tr = fx * (1-fy) * pixels[i+7];
        const bl = (1-fx) * fy * pixels[i+stride+3];
        const br = fx * fy * pixels[i+stride+7];
        const sum = tl + tr + bl + br;
        const alpha = sum * (r * a.alpha + s * b.alpha + t * c.alpha);
        if (alpha <= out[dest+3]) continue;
        out[dest+3] = alpha;
        for (let channel = 0; channel < 3; channel++) {
          const j = i + channel;
          out[dest+channel] = tint * (tl * pixels[j] + tr * pixels[j+4]
            + bl * pixels[j+stride] + br * pixels[j+stride+4]) / sum;
        }
      }
    }
  }

  return function draw(ctx, vertices, tint = 1, columns = 2) {
    const scale = Math.min(4, Math.abs(ctx.getTransform().a));
    const xs = vertices.map(v => v.x);
    const ys = vertices.map(v => -v.y);
    const left = Math.floor(Math.min(...xs) * scale) - 3;
    const top = Math.floor(Math.min(...ys) * scale) - 3;
    const w = Math.ceil(Math.max(...xs) * scale) - left + 3;
    const h = Math.ceil(Math.max(...ys) * scale) - top + 3;
    if (!tile || tile.width < w || tile.height < h) {
      surface.width = Math.ceil(Math.max(tile?.width || 0, w) / 64) * 64;
      surface.height = Math.ceil(Math.max(tile?.height || 0, h) / 64) * 64;
      tile = brush.createImageData(surface.width, surface.height);
    }
    tile.data.fill(0, 0, h * tile.width * 4);
    const points = vertices.map((v, i) => ({
      ...v, x: xs[i] * scale - left, y: ys[i] * scale - top,
    }));
    for (let i = columns + 1; i < points.length; i++) {
      if (i % columns === 0) continue;
      triangle(points[i-columns-1], points[i-columns], points[i-1], tile.width, tint);
      triangle(points[i-columns], points[i-1], points[i], tile.width, tint);
    }
    // Filtering a subrectangle can sample the previous strip beyond its edges.
    brush.clearRect(0, 0, surface.width, surface.height);
    brush.putImageData(tile, 0, 0, 0, 0, w, h);
    ctx.drawImage(surface, 0, 0, w, h, left / scale, top / scale, w / scale, h / scale);
  };
}
