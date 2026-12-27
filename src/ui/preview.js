// The printed form, drawn live from the same layout the PDF uses.
import { FIELDS, DETAILS, CHECKS, COUNTRY, SHEETS } from '../core/map.js';
import { tickPath, photoBox, signatureBox } from '../core/layout.js';
import { $ } from './dom.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const TAB = {
  C1: 'Page 1', C2: 'Page 2', C3: 'Page 3', C4: 'Page 4', C5: 'More training', C6: 'More work', C7: 'More family',
  C8: 'More schools', C9: 'More eligibility', C10: 'More voluntary', C11: 'More other info',
};

const PAPER = 816; // 8.5 inches on screen, so 100% is the size of the real paper
const ZOOMS = [0.25, 0.4, 0.5, 0.65, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4];

export class Preview {
  constructor({ root, geometry, onPick, onMove }) {
    this.onMove = onMove;
    this.geometry = geometry;
    this.tabs = $('.sheet-tabs', root);
    this.scroller = $('.sheet-scroll', root);
    this.svg = $('.sheet-scroll svg', root);
    this.sheet = 'C1';
    this.path = null;
    this.svg.innerHTML = '<image/><g></g>';
    this.layer = this.svg.lastChild;
    this.tabs.addEventListener('click', (e) => {
      const id = e.target.closest('button')?.dataset.sheet;
      if (id) { this.sheet = id; this.path = null; this.draw(); this.scroller.scrollTop = 0; }
    });
    this.svg.addEventListener('click', (e) => { const p = e.target.dataset?.pick; if (p) onPick(p); });
    this.svg.addEventListener('pointerdown', (e) => this.#grab(e));
    this.svg.addEventListener('dblclick', (e) => { if (e.target.closest('.sig')) this.#moveTo(null); });
    this.svg.addEventListener('keydown', (e) => this.#nudge(e));
    const [out, fit, more] = ['out', 'fit', 'in'].map((v) => $(`[data-view=${v}]`, root));
    this.place = [0.5, 0];
    this.scroller.addEventListener('scroll', () => { if (this.#size() === this.size) this.place = this.#where(); }, { passive: true });
    const watch = new ResizeObserver(() => {
      this.#settle();
      const z = this.zoom;
      if (!z) return;
      fit.textContent = `${Math.round(z * 100)}%`;
      fit.setAttribute('aria-label', `${fit.textContent}. Fit to the window`);
      out.setAttribute('aria-disabled', z <= ZOOMS[0]);
      more.setAttribute('aria-disabled', z >= ZOOMS.at(-1));
    });
    watch.observe(this.svg);
    watch.observe(this.scroller);
  }

  get zoom() { return this.svg.getBoundingClientRect().width / PAPER; }

  /** The next size up or down. The ringed box stays in view; without one, the middle of the view does. */
  zoomBy(way) {
    const now = this.zoom;
    const next = way > 0 ? ZOOMS.find((z) => z > now * 1.05) : ZOOMS.findLast((z) => z < now * 0.95);
    if (next) this.#resize(`${next * PAPER}px`);
  }
  /** The whole width of the page in view. */
  fit() { this.#resize('100%'); }
  /** Back to the size the page opens at. */
  reset() {
    this.svg.style.width = '';
    this.svg.classList.remove('zoomed');
    this.#settle();
  }

  /** What is at the middle of the view sideways, and at its top edge, as shares of the page. */
  #where() {
    const page = this.svg.getBoundingClientRect();
    const view = this.scroller.getBoundingClientRect();
    return [(view.left + this.scroller.clientWidth / 2 - page.left) / page.width, (view.top - page.top) / page.height];
  }
  #size() { return [this.svg.getBoundingClientRect().width, this.scroller.clientWidth].map(Math.round).join(); }
  /** When the page or the view changes size, by full screen for one, the same line stays at the top. */
  #settle() {
    const size = this.#size();
    if (size === this.size) return;
    this.size = size;
    const { width, height } = this.svg.getBoundingClientRect();
    if (!width) return;
    const [x, y] = this.#where();
    this.scroller.scrollLeft += (this.place[0] - x) * width;
    this.scroller.scrollTop += (this.place[1] - y) * height;
  }
  #resize(width) {
    const { svg, scroller } = this;
    const view = scroller.getBoundingClientRect();
    const [x, y] = [view.left + scroller.clientWidth / 2, view.top + scroller.clientHeight / 2];
    const a = svg.getBoundingClientRect();
    const ring = $('.edge', svg)?.getBoundingClientRect();
    const seen = ring && ring.bottom > view.top && ring.top < view.bottom && ring.right > view.left && ring.left < view.right;
    svg.style.width = width;
    svg.classList.toggle('zoomed', !!width);
    const b = svg.getBoundingClientRect();
    scroller.scrollLeft += b.left + ((x - a.left) / a.width) * b.width - x;
    scroller.scrollTop += b.top + ((y - a.top) / a.height) * b.height - y;
    if (seen) this.#reveal(this.locate(this.path).box, 'auto');
    this.size = this.#size();
    this.place = this.#where();
  }
  /** Scrolls a box into the middle of the view, or to its start when it is wider than the view. */
  #reveal([x, y, w], behavior) {
    const { svg, scroller } = this;
    const scale = svg.getBoundingClientRect().width / 612;
    const wide = w * scale > scroller.clientWidth - 40;
    scroller.scrollTo({ top: y * scale - scroller.clientHeight * 0.35, left: wide ? x * scale - 6 : (x + w / 2) * scale - scroller.clientWidth / 2, behavior });
  }

  #signature(moved = this.data.sign.moved) {
    return signatureBox(this.geometry.sheets, this.sheet, this.signRatio || 3, moved);
  }

  /** Reports the signature's new distance from its usual spot on this page; null puts it back. */
  #moveTo(box) {
    const id = this.sheet;
    const [x, y] = this.#signature({});
    const by = box && [box[0] - x, box[1] - y].map((n) => Math.round(n * 10) / 10);
    this.onMove(id, by && by.some(Boolean) ? by : null);
  }

  #grab(e) {
    const el = e.target.closest?.('.sig');
    if (!el || e.button) return;
    e.preventDefault();
    const id = this.sheet;
    const scale = 612 / this.svg.getBoundingClientRect().width;
    const start = this.#signature();
    const usual = this.#signature({});
    let box = start;
    let far = false;
    el.setPointerCapture(e.pointerId);
    const move = (m) => {
      const [dx, dy] = [(m.clientX - e.clientX) * scale, (m.clientY - e.clientY) * scale];
      far ||= Math.hypot(dx, dy) > 3 * scale;
      if (!far) return;
      el.classList.add('held');
      box = this.#signature({ [id]: [start[0] + dx - usual[0], start[1] + dy - usual[1]] });
      el.setAttribute('transform', `translate(${box[0]} ${box[1]})`);
    };
    const end = (u) => {
      for (const [type, fn] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) el.removeEventListener(type, fn);
      el.classList.remove('held');
      if (far && u.type === 'pointerup') this.#moveTo(box);
      else if (far) this.draw();
      else el.focus();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  #nudge(e) {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!by || !e.target.closest('.sig')) return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 2;
    const [x, y] = this.#signature();
    const [ux, uy] = this.#signature({});
    this.#moveTo(this.#signature({ [this.sheet]: [x - ux + by[0] * step, y - uy + by[1] * step] }));
    $('.sig', this.svg)?.focus();
  }

  update({ plan, placed, data }) {
    Object.assign(this, { plan, placed, data });
    if (!plan.sheets.includes(this.sheet)) this.sheet = 'C1';
    this.draw();
  }

  /** Where a form entry is printed, even while it is still blank. */
  locate(path) {
    const same = this.data.personal.permSame ? path.replace('personal.perm.', 'personal.res.') : path;
    const fixed = FIELDS[same] || DETAILS[path];
    if (fixed) return { sheet: fixed[0], box: this.geometry.sheets[fixed[0]].cells[fixed[1]] };
    if (path === 'personal.country') return { sheet: 'C1', box: this.geometry.sheets.C1.cells[COUNTRY.cell] };
    if (path === 'sign.signature') return { sheet: 'C4', box: this.geometry.sheets.C4.sign };
    if (path === 'sign.photo') return { sheet: 'C4', box: photoBox(this.geometry.sheets.C4.photo) };
    for (const [sheet, cells] of Object.entries(CHECKS)) {
      const hits = Object.entries(cells).filter(([, [p]]) => p === path);
      if (!hits.length) continue;
      const on = hits.find(([, [, v]]) => v === this.at(path)) || hits[0];
      const [x, y, w, h] = this.geometry.sheets[sheet].checks[on[0]];
      return { sheet, box: [x - 4, y - 4, w + 8, h + 8] };
    }
    const item = path === 'sign.date' ? this.placed.find((i) => i.path === path && i.sheet === 'C4') : this.placed.find((i) => i.path === path);
    return item && { sheet: item.sheet, box: this.geometry.sheets[item.sheet].cells[item.cell] };
  }
  at(path) { return path.split('.').reduce((o, k) => o?.[k], this.data); }

  focus(path) {
    this.path = path;
    const spot = path && this.locate(path);
    if (spot) this.sheet = spot.sheet;
    this.draw();
    if (!spot) return;
    this.#reveal(spot.box, matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
  }

  show(sheet) { this.sheet = sheet; this.path = null; this.draw(); this.scroller.scrollTop = 0; }

  draw() {
    const id = this.sheet;
    const geo = this.geometry.sheets[id];
    const want = this.plan.sheets.join();
    if (this.tabs.dataset.sheets !== want) {
      this.tabs.dataset.sheets = want;
      this.tabs.replaceChildren(...this.plan.sheets.map((s) => Object.assign(document.createElement('button'), { type: 'button', textContent: TAB[s] })));
      [...this.tabs.children].forEach((b, i) => { b.dataset.sheet = this.plan.sheets[i]; });
    }
    for (const b of this.tabs.children) b.setAttribute('aria-pressed', b.dataset.sheet === id);

    const rect = ([x, y, w, h], attrs) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${attrs}/>`;
    // The page itself is a drawing made from the blank PDF, so it is as sharp as the PDF at any zoom.
    // It is replaced only when another page is shown, not with every letter typed.
    if (this.drawn !== id) {
      this.drawn = id;
      const page = document.createElementNS(this.svg.namespaceURI, 'image');
      for (const [k, v] of Object.entries({ href: `assets/page-${id}.svg`, width: 612, height: 936 })) page.setAttribute(k, v);
      this.svg.firstChild.replaceWith(page);
    }
    const parts = [];
    const spot = this.path && this.locate(this.path);
    if (spot?.sheet === id) {
      const grow = (n) => { const [x, y, w, h] = spot.box; return [x - n, y - n, w + n * 2, h + n * 2]; };
      const [x, y, w, h] = grow(14);
      // A clear pane laid over the box: nothing inside it is tinted, and its shade falls outside.
      parts.push(`<filter id="halo" filterUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}"><feGaussianBlur stdDeviation="3.6"/><feComposite in2="SourceAlpha" operator="out"/></filter>`,
        rect(grow(2.2), 'class="halo" rx="3.4" filter="url(#halo)"'), rect(grow(1.1), 'class="rim" rx="2.4"'), rect(grow(2.2), 'class="edge" rx="3.4"'));
    }
    for (const i of this.placed) {
      if (i.sheet !== id) continue;
      for (const r of i.runs) parts.push(`<text transform="translate(${r.x.toFixed(2)} ${r.y.toFixed(2)}) scale(${r.k} 1)" font-size="${r.size.toFixed(2)}">${esc(r.text)}</text>`);
    }
    for (const cell of this.plan.checks[id] || []) parts.push(`<polyline class="tick" points="${tickPath(geo.checks[cell]).map((p) => p.join()).join(' ')}"/>`);
    const { signature, photo } = this.data.sign;
    if (signature) {
      const [x, y, w, h] = geo.sign;
      parts.push(rect([x + 1, y + 1, w - 2, h - 2], 'fill="#fff"'));
      if (id === 'C4') {
        const b = this.#signature();
        parts.push(`<image href="${signature}" x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}"/>`);
      }
    }
    if (photo && geo.photo) {
      const [x, y, w, h] = photoBox(geo.photo);
      parts.push(rect([x - 1, y - 1, w + 2, h + 1], 'fill="#fff"'), `<image href="${photo}" x="${x}" y="${y}" width="${w}" height="${h}"/>`);
    }

    // Click anywhere an entry goes to edit it.
    const picks = new Map();
    for (const [p, [s, c]] of [...Object.entries(FIELDS), ...Object.entries(DETAILS)]) if (s === id) picks.set(p, geo.cells[c]);
    for (const i of this.placed) if (i.sheet === id && i.path) picks.set(i.path, geo.cells[i.cell]);
    for (const [c, [p]] of Object.entries(CHECKS[id] || {})) { const [x, y, w, h] = geo.checks[c]; picks.set(`${p}#${c}`, [x - 3, y - 3, w + 34, h + 6]); }
    if (geo.photo) picks.set('sign.photo', photoBox(geo.photo));
    picks.set('sign.signature', geo.sign);
    for (const [p, box] of picks) parts.push(rect(box, `class="pick" data-pick="${esc(p.split('#')[0])}"`));
    if (signature && id !== 'C4') { // on top, so it can be picked up
      const [x, y, w, h] = this.#signature();
      parts.push(`<g class="sig" tabindex="0" role="img" aria-label="Your signature. Drag it or use the arrow keys to move it on this page." transform="translate(${x} ${y})">`
        + `<title>Drag to move. Double-click to put it back.</title>${rect([-2, -2, w + 4, h + 4], '')}<image href="${signature}" width="${w}" height="${h}"/></g>`);
    }

    this.svg.setAttribute('aria-label', `${TAB[id]} of the form as it will print (${SHEETS.find((s) => s.id === id).name.trim()})`);
    this.layer.innerHTML = parts.join('');
  }
}
