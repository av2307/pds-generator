// Clear glass that bends what is behind it at the rim, the way a thick pane does.
// Each pane gets a map of how far to shift every pixel near its edge; the browser applies it to
// the backdrop. Only Chromium can do this, so elsewhere the panes stay clear but do not bend.
const RIM = 22; // how far in from the edge the bending reaches, in px
const BEND = 30; // the strongest shift, right at the edge

const canBend = navigator.userAgentData?.brands?.some((b) => b.brand === 'Chromium')
  && !matchMedia('(prefers-reduced-transparency: reduce)').matches;

/** Red carries the sideways shift and green the up-down shift; mid-grey means none. */
function drawMap(w, h, corner) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(w, h);
  const px = image.data;
  const r = Math.min(Math.max(corner, RIM), w / 2, h / 2);
  const reach = Math.min(RIM, w / 2, h / 2);
  for (let y = 0; y < h; y++) {
    const dy = y + 0.5 - h / 2;
    const qy = Math.abs(dy) - (h / 2 - r);
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - w / 2;
      const qx = Math.abs(dx) - (w / 2 - r);
      const i = (y * w + x) * 4;
      let [nx, ny, depth] = [0, 0, 0];
      if (qx > 0 && qy > 0) {
        const d = Math.hypot(qx, qy);
        [nx, ny, depth] = [(qx / d) * Math.sign(dx), (qy / d) * Math.sign(dy), r - d];
      } else if (qx > qy) [nx, depth] = [Math.sign(dx), r - qx];
      else [ny, depth] = [Math.sign(dy), r - qy];
      const pull = depth < reach ? (1 - Math.max(depth, 0) / reach) ** 2 : 0;
      px[i] = 128 - nx * pull * 127;
      px[i + 1] = 128 - ny * pull * 127;
      px[i + 2] = 128;
      px[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

const NS = 'http://www.w3.org/2000/svg';
const make = (tag, attrs) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

/** Fits a lens to each pane and keeps it fitted as the pane changes size. */
export function fitLenses(panes) {
  if (!canBend) return;
  const defs = make('svg', { width: 0, height: 0, 'aria-hidden': 'true', class: 'lenses' });
  document.body.append(defs);
  document.documentElement.classList.add('bends');
  const timers = new Map();
  const fit = (pane, id) => {
    const w = Math.round(pane.offsetWidth);
    const h = Math.round(pane.offsetHeight);
    if (!w || !h || pane.dataset.lens === `${w}x${h}`) return;
    pane.dataset.lens = `${w}x${h}`;
    const filter = make('filter', { id, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
    filter.append(
      make('feImage', { href: drawMap(w, h, parseFloat(getComputedStyle(pane).borderRadius) || 0), x: 0, y: 0, width: w, height: h, result: 'map', preserveAspectRatio: 'none' }),
      make('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: BEND * 2, xChannelSelector: 'R', yChannelSelector: 'G' }));
    defs.querySelector(`#${id}`)?.remove();
    defs.append(filter);
    pane.style.setProperty('--lens', `url(#${id})`);
  };
  const watch = new ResizeObserver((entries) => {
    for (const { target } of entries) {
      clearTimeout(timers.get(target));
      timers.set(target, setTimeout(() => fit(target, `lens-${panes.indexOf(target)}`), 60));
    }
  });
  for (const pane of panes) watch.observe(pane);
}
