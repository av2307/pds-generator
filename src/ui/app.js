import geometry from '../assets/geometry.json';
import widths from '../assets/widths.json';
import countries from '../assets/countries.json';
import { emptyData, emptyRow, get, set, hasContent, normalize, parseDate, typeDate, tidyDate, tidyAmount, toIso, fromIso, dateInWords } from '../core/data.js';
import { compose, REQUIRED } from '../core/compose.js';
import { createLayout } from '../core/layout.js';
import { review, SECTIONS, sectionOf } from '../core/review.js';
import { EDU_LEVELS } from '../core/map.js';
import { h, $ } from './dom.js';
import { Preview } from './preview.js';
import { fitLenses } from './lens.js';
import { PERSONAL, FAMILY, EDU_FIELDS, EDU_HINT, LISTS, SIMPLE_LISTS, QUESTIONS, REFERENCES, GOV_ID } from './fields.js';

const STORE = 'pds-generator.v1';
const layout = createLayout(geometry, widths);
class NotLoaded extends Error {}
const engine = () => import('./engine.js').catch((e) => {
  console.error(e);
  throw new NotLoaded('Part of the app did not load. Reload this page and try again; your entries are saved.');
});
let warmed = false; // fetched at the first change, so creating files works even if the connection drops later

let data = load();
let section = 'personal';
let issues = [];
let files = null; // the last created files, until something changes
let creating = false;
const openEntries = new WeakSet(); // list rows currently expanded

const form = $('#form');
const preview = new Preview({
  root: $('#sheet'), geometry, onPick: goTo,
  onMove: (sheet, by) => {
    if (by) data.sign.moved[sheet] = by; else delete data.sign.moved[sheet];
    changed();
  },
});

/* ---------- state ---------- */

function load() {
  try { return normalize(JSON.parse(localStorage.getItem(STORE))); } catch { return emptyData(); }
}

let saveTimer;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(data));
      $('#saved').textContent = 'Saved in this browser';
    } catch {
      $('#saved').textContent = 'This browser cannot keep your entries. Use Save a copy before you close this page.';
    }
  }, 300);
}

function refresh() {
  const plan = compose(data);
  const placed = layout.place(plan.items);
  issues = review(data, plan, placed);
  preview.update({ plan, placed, data });
  drawNav();
  return { plan, placed };
}

function changed() {
  if (!warmed) { warmed = true; engine().catch(() => { warmed = false; }); }
  files = null;
  save();
  refresh();
  if (section === 'finish') drawFinish();
}

function replaceData(next) {
  data = next;
  measureSignature();
  changed();
  render();
}

/* ---------- building blocks ---------- */

const listId = (() => { let n = 0; return () => `dl${++n}`; })();

/** An empty box says what will happen to it: it is required, or the form will print N/A. */
const emptyText = (path) => (REQUIRED[path] || /^questions\./.test(path) ? 'Required' : data.options.fillNA ? 'N/A' : '');

function control(fd, path) {
  const value = get(data, path);
  const common = { id: path, 'data-path': path, autocomplete: fd.autocomplete || 'off', 'data-render': fd.render ? '' : undefined };
  if (fd.type === 'select') {
    return h('select', common, fd.options.map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
  }
  const input = h('input', {
    ...common, type: ['tel', 'email'].includes(fd.type) ? fd.type : 'text', value, inputMode: fd.type === 'date' ? 'numeric' : fd.inputMode,
    placeholder: fd.placeholder ?? emptyText(path), maxLength: fd.maxLength ?? 300, class: fd.keepCase ? 'as-is' : undefined,
    'data-kind': fd.type === 'date' ? 'date' : fd.amount, 'aria-describedby': `${path}!`,
  });
  if (fd.type === 'date') return dateControl(input, fd);
  if (!fd.list) return input;
  const id = listId();
  input.setAttribute('list', id);
  return [input, h('datalist', { id }, fd.list.map((v) => h('option', { value: v })))];
}

/** A typed date with a calendar beside it. The browser's own calendar is used, so it suits phones too. */
function dateControl(input, fd) {
  const picker = h('input', {
    type: 'date', class: 'picker', tabIndex: -1, 'aria-hidden': 'true', min: '1900-01-01', max: fd.past ? new Date().toISOString().slice(0, 10) : '2100-12-31',
    onchange: (e) => {
      e.stopPropagation();
      if (!e.target.value) return;
      input.value = fromIso(e.target.value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      checkDate(input);
      input.focus({ preventScroll: true });
    },
  });
  const openCalendar = () => {
    picker.value = toIso(input.value);
    try { picker.showPicker(); } catch { picker.focus(); picker.click(); }
  };
  input.addEventListener('keydown', (e) => { if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); openCalendar(); } });
  return h('div', { class: 'date' }, input, picker,
    h('button', { type: 'button', class: 'calendar', title: 'Choose from a calendar', 'aria-label': `Choose from a calendar: ${fd.label || 'date'}`, onclick: openCalendar }));
}

const itemNo = (no) => no && h('span', { class: 'no' }, String(no));

/** One line of a form group: what it is on the left, the entry on the right, as on the paper form. */
function row(fd, base = '') {
  const path = base + fd.path;
  if (fd.type === 'switch') return toggle(path, fd.label);
  if (fd.type === 'choice') return choice({ ...fd, path });
  const current = path.endsWith('.to') && get(data, `${path.slice(0, -3)}.present`);
  return h('div', { class: `row${fd.wide ? ' wide' : ''}` },
    h('label', { htmlFor: path }, itemNo(fd.no), fd.label),
    h('div', { class: 'field' }, current ? h('p', { class: 'fixed' }, 'To date') : control(fd, path),
      h('p', { class: 'fault', id: `${path}!`, role: 'status' })));
}
const rows = (fields, base) => h('div', { class: 'rows' }, fields.map((fd) => row(fd, base)));

function choice({ path, label, no, options, question }) {
  const value = get(data, path);
  return h('div', { class: `row${question ? ' ask' : ''}`, role: 'radiogroup', 'aria-labelledby': `${path}?` },
    h('div', { class: 'label', id: `${path}?` }, itemNo(no), label),
    h('div', { class: 'field' }, h('div', { class: 'segments' }, options.map(([v, t]) => h('label', {},
      h('input', { type: 'radio', name: path, value: v, id: `${path}=${v}`, 'data-path': path, 'data-render': '', checked: v === value }), h('span', {}, t))))));
}
const toggle = (path, label, sentence) => h('label', { class: `row switch${sentence ? ' sentence' : ''}` }, h('span', { class: 'label' }, label),
  h('input', { type: 'checkbox', role: 'switch', id: path, 'data-path': path, 'data-render': '', checked: get(data, path) }));

const note = (...text) => h('p', { class: 'note' }, ...text);
const group = (title, ...body) => h('section', { class: 'group' }, title && h('h3', {}, title), ...body);
const button = (label, onclick, cls) => h('button', { type: 'button', class: cls, onclick }, label);
const addButton = (label, onclick) => button(label, onclick, 'add');

/* ---------- repeating entries ---------- */

function entry({ peers, item, i, path, fields, title, meta, one, min = 0, onRemove }) {
  const at = peers.indexOf(item);
  const move = (by) => {
    const all = get(data, path);
    const j = all.indexOf(peers[at + by]);
    [all[i], all[j]] = [all[j], all[i]];
    changed(); render();
  };
  const el = h('details', { class: 'entry', open: openEntries.has(item) },
    h('summary', {}, h('span', { class: 'entry-title' }), h('span', { class: 'entry-meta' })),
    fields.map((fd) => row(fd, `${path}.${i}.`)),
    h('div', { class: 'entry-tools' },
      at > 0 && button('Move up', () => move(-1), 'plain'),
      at < peers.length - 1 && button('Move down', () => move(1), 'plain'),
      peers.length > min && button('Remove', onRemove, 'plain danger')));
  const name = () => {
    $('.entry-title', el).textContent = title(item) || `New ${one}`;
    $('.entry-meta', el).textContent = meta?.(item) || '';
  };
  name();
  el.addEventListener('toggle', () => (el.open ? openEntries.add(item) : openEntries.delete(item)));
  el.addEventListener('entry-changed', name);
  return el;
}

function removeRow(path, i, what) {
  const all = get(data, path);
  const [item] = all.splice(i, 1);
  changed(); render();
  if (hasContent(item)) toast(`Removed ${what}`, 'Undo', () => { all.splice(i, 0, item); changed(); render(); });
}

function addRow(path, item, at = get(data, path).length, key) {
  get(data, path).splice(at, 0, item);
  openEntries.add(item);
  changed(); render();
  focusField(`${path}.${at}.${key}`);
}

function list(path) {
  const spec = LISTS[path];
  const all = get(data, path);
  const newest = (r) => (r.present ? Infinity : parseDate(r.to)?.getTime() ?? parseDate(r.from)?.getTime() ?? -Infinity);
  return [
    h('div', { class: 'rows' },
      all.length ? all.map((item, i) => entry({ ...spec, peers: all, item, i, path, onRemove: () => removeRow(path, i, spec.title(item) || `the ${spec.one}`) }))
        : spec.empty && h('p', { class: 'empty' }, spec.empty),
      addButton(spec.add, () => addRow(path, emptyRow[path](), undefined, spec.fields[0].path))),
    spec.sort && all.length > 1 && h('div', { class: 'under' }, button('Sort newest first', () => {
      const by = (r) => [newest(r), parseDate(r.from)?.getTime() ?? -Infinity];
      const order = (a, b) => (a === b ? 0 : b - a);
      all.sort((a, b) => { const [x, y] = [by(a), by(b)]; return order(x[0], y[0]) || order(x[1], y[1]); });
      changed(); render();
    }, 'plain')),
  ];
}

function simpleList(path) {
  const spec = SIMPLE_LISTS[path];
  const add = () => addRow(path, { text: '' }, undefined, 'text');
  return group([itemNo(spec.no), spec.title], h('div', { class: 'rows' },
    get(data, path).map((item, i) => h('div', { class: 'row line' },
      h('input', {
        id: `${path}.${i}.text`, 'data-path': `${path}.${i}.text`, value: item.text, maxLength: 200, 'aria-label': `${spec.title}, line ${i + 1}`, autocomplete: 'off',
        onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } },
      }),
      h('button', { type: 'button', class: 'plain danger', 'aria-label': `Remove line ${i + 1}`, onclick: () => removeRow(path, i, item.text || 'the line') }, 'Remove'))),
    addButton(spec.add, add)));
}

/* ---------- sections ---------- */

const YES_NO = [['yes', 'Yes'], ['no', 'No']];

const views = {
  personal() {
    const p = data.personal;
    const blank = !SECTIONS.some((s) => started(s.id));
    return [
      blank && group('Start here',
        note('Fill in the boxes and the printed form fills in as you type. When you finish, create the Excel and PDF files together. Both are 8.5\u00a0×\u00a013\u00a0inches.'),
        h('div', { class: 'under' }, button('Import my 2026 PDS (Excel)', () => $('#file').click()))),
      group(null, rows(PERSONAL.name)),
      group(null, h('div', { class: 'rows' },
        PERSONAL.birth.map((x) => row(x)),
        choice({ path: 'personal.sex', label: 'Sex at birth', no: 5, options: [['male', 'Male'], ['female', 'Female']] }),
        row({ path: 'personal.civil', label: 'Civil status', no: 6, type: 'select', render: true, options: [['', 'Choose'], ['single', 'Single'], ['married', 'Married'], ['widowed', 'Widowed'], ['separated', 'Separated'], ['other', 'Other']] }),
        p.civil === 'other' && row({ path: 'personal.civilOther', label: 'Please specify', placeholder: 'Required' }),
        PERSONAL.body.map((x) => row(x)))),
      group('ID numbers', rows(PERSONAL.ids)),
      group('Citizenship', h('div', { class: 'rows' },
        choice({ path: 'personal.citizenship', label: 'Citizenship', no: 16, options: [['filipino', 'Filipino'], ['dual', 'Dual']] }),
        p.citizenship === 'dual' && [
          choice({ path: 'personal.dualBy', label: 'Dual citizenship by', options: [['birth', 'Birth'], ['naturalization', 'Naturalization']] }),
          row({ path: 'personal.country', label: 'Country', type: 'select', options: [['', 'Choose a country'], ...[...new Set(countries.slice(1).filter(Boolean))].map((c) => [c, c])] })])),
      group([itemNo(17), 'Residential address'], rows(PERSONAL.res)),
      group([itemNo(18), 'Permanent address'], h('div', { class: 'rows' },
        toggle('personal.permSame', 'Same as my residential address', true), !p.permSame && PERSONAL.perm.map((x) => row(x)))),
      group('Contact details', rows(PERSONAL.contact)),
    ];
  },
  family: () => [
    group([itemNo(22), 'Spouse'], data.personal.civil === 'single' && note('You chose Single, so leave these blank and the form will show N/A.'), rows(FAMILY.spouse)),
    (data.family.moreSpouses.length > 0 || data.personal.civil === 'married') && group(null, list('family.moreSpouses')),
    group([itemNo(23), 'Children'], note('List all of them, with first name and surname.'), list('family.children')),
    group([itemNo(24), 'Father'], rows(FAMILY.father)),
    group([itemNo(25), 'Mother'], note('Use her name before marriage.'), rows(FAMILY.mother)),
  ],
  education: () => [
    note('Write school and course names in full. Leave a level blank if it does not apply and the form will show N/A.'),
    ...EDU_LEVELS.map((level) => {
      const peers = data.education.filter((r) => r.level === level.id);
      const last = data.education.indexOf(peers.at(-1));
      const spec = { path: 'education', fields: EDU_FIELDS, one: 'school', min: 1, title: (r) => r.course || r.school, meta: (r) => [r.school, r.from && `${r.from} to ${r.to}`].filter(Boolean).join(', ') };
      return group(level.label, EDU_HINT[level.id] && note(EDU_HINT[level.id]), h('div', { class: 'rows' },
        peers.length === 1 ? EDU_FIELDS.map((fd) => row(fd, `education.${last}.`)) : peers.map((item) => {
          const i = data.education.indexOf(item);
          return entry({ ...spec, peers, item, i, onRemove: () => removeRow('education', i, item.course || item.school || 'the school') });
        }),
        peers.some(hasContent) && addButton('Add another school', () => addRow('education', emptyRow.education(level.id), last + 1, 'school'))));
    }),
  ],
  eligibility: () => [group(null, list('eligibility'))],
  work: () => [group(null, note('Start with your most recent job. Include private employment. The first 27 go on page 2; the rest continue on sheet C6.'), list('work'))],
  training: () => [group(null, note('Start with the most recent. The first 17 go on page 3; the rest continue on sheet C5.'), list('training'))],
  voluntary: () => [group(null, note('Civic, non-government, people and voluntary organizations.'), list('voluntary'))],
  other: () => Object.keys(SIMPLE_LISTS).map(simpleList),
  questions: () => QUESTIONS.map((q) => group(null, h('div', { class: 'rows' },
    q.intro && h('p', { class: 'row text' }, itemNo(q.no), q.intro),
    q.parts.map(([key, label, detail], i) => {
      const base = `questions.${key}`;
      return [
        choice({ path: `${base}.answer`, label, no: !q.intro && i === 0 && q.no, options: YES_NO, question: true }),
        data.questions[key].answer === 'yes' && [
          row({ path: `${base}.details`, label: detail || 'Details', wide: !detail }),
          key === 'q35b' && [row({ path: `${base}.dateFiled`, label: 'Date filed', past: true, type: 'date', placeholder: 'dd/mm/yyyy' }), row({ path: `${base}.status`, label: 'Status of case' })]],
      ];
    })))),
  references: () => [
    group([itemNo(41), 'References'], note('Three people not related to you by consanguinity or affinity.'), REFERENCES.map((fields) => rows(fields))),
    group('Government-issued ID', note('The ID you will show when you sign, such as a passport, driver’s license or PRC ID.'), rows(GOV_ID)),
  ],
  finish: () => [
    group('Photo and signature', note('Both are optional. Skip them if you will paste a photo and sign by hand.'), h('div', { class: 'rows' },
      upload('sign.photo', 'Photo', 'Taken within the last 6 months. Prints at 3.5\u00a0×\u00a04.5\u00a0cm.'),
      upload('sign.signature', 'E-signature', data.sign.signature ? 'On every page. Drag it on the form to move it; page 4 stays in its box.' : 'A clear photo or scan on white paper.'),
      h('div', { class: 'row' }, h('label', { htmlFor: 'sign.date' }, 'Date accomplished'),
        h('div', { class: 'field' }, h('div', { class: 'with-button' }, control({ type: 'date', label: 'Date accomplished', placeholder: 'Blank, to write by hand' }, 'sign.date'),
          button('Today', () => { const t = new Date(); data.sign.date = [t.getDate(), t.getMonth() + 1].map((n) => String(n).padStart(2, '0')).concat(t.getFullYear()).join('/'); changed(); render(); })),
        h('p', { class: 'fault', id: 'sign.date!', role: 'status' }))))),
    group('How it prints', h('div', { class: 'rows' },
      toggle('options.caps', 'Capital letters, except e‑mail addresses', true),
      toggle('options.fillNA', 'N/A in boxes that do not apply, as the CSC guide asks', true))),
    h('div', { id: 'finish' }),
  ],
};

function upload(path, label, hint) {
  const value = get(data, path);
  return h('div', { class: 'row upload' },
    h('div', { class: 'label' }, label, note(hint)),
    h('div', { class: 'field' },
      value && h('img', { src: value, alt: `Your ${label.toLowerCase()}` }),
      h('div', { class: 'under' },
        h('label', { class: 'button' }, value ? 'Replace' : 'Choose a file',
          h('input', { type: 'file', accept: 'image/*', class: 'sr', id: path, 'data-upload': path })),
        value && button('Remove', () => { set(data, path, null); if (path === 'sign.signature') data.sign.moved = {}; changed(); render(); }, 'plain danger'))));
}

const fileRow = (label, blob, name) => h('div', { class: 'row file' },
  h('div', { class: 'label' }, label, h('p', { class: 'note' }, `${name}, ${Math.round(blob.size / 1024)}\u00a0KB`)),
  h('button', { type: 'button', class: 'solid', 'aria-label': `Download ${label}`, onclick: () => download(blob, name) }, 'Download'));

function drawFinish() {
  const box = $('#finish');
  if (!box) return;
  const pending = (kind, title) => {
    const items = issues.filter((x) => x.kind === kind);
    return items.length > 0 && group(`${title} (${items.length})`, h('div', { class: 'rows' },
      items.map((x) => h('button', { type: 'button', class: 'go', onclick: () => goTo(x.path) }, x.message))));
  };
  box.replaceChildren(...[
    files ? group('Your files are ready', h('div', { class: 'rows', role: 'status' },
      fileRow('Excel workbook', files.xlsx, `${files.name}.xlsx`), fileRow('PDF', files.pdf, `${files.name}.pdf`)),
    note('Both are 8.5\u00a0×\u00a013\u00a0inches. Print on Folio or 8.5\u00a0×\u00a013 paper at 100% scale. If your printer has no such size in Excel, print from the PDF.'),
    note('To make changes later, here or on another computer, import the Excel file. Your photo and signature come back too.'))
      : group('Create the files', note(issues.length ? 'You can create them now and finish the rest later.' : 'Every required box is filled in.'),
        h('div', { class: 'under' }, h('button', { type: 'button', class: 'solid big', disabled: creating, onclick: create }, creating ? 'Creating files…' : 'Create Excel and PDF'))),
    pending('check', 'Check these'), pending('missing', 'Still blank'),
  ].filter(Boolean));
}

/* ---------- drawing ---------- */

const REQUIRED_AT_START = (() => { const d = emptyData(); return review(d, compose(d), []).filter((x) => x.kind === 'missing').length; })();

const started = (id) => {
  const blank = emptyData();
  const mine = (o) => JSON.stringify(Object.keys(o).filter((k) => sectionOf(k) === id && k !== 'version').map((k) => o[k]));
  return mine(data) !== mine(blank);
};

function drawNav() {
  const nav = $('#sections');
  nav.replaceChildren(...SECTIONS.map((s) => {
    const left = issues.filter((x) => x.section === s.id).length;
    return h('li', {}, h('button', { type: 'button', 'aria-current': s.id === section ? 'step' : undefined, onclick: () => open(s.id) },
      h('span', {}, s.title),
      left > 0 && h('span', { class: 'count', title: `${left} to fill in or check` }, String(left), h('span', { class: 'sr' }, ' to fill in or check'))));
  }));
  const missing = issues.filter((x) => x.kind === 'missing').length;
  const total = Math.max(REQUIRED_AT_START, missing);
  $('#progress').value = Math.round(((total - missing) / total) * 100);
  $('#progress-text').textContent = missing ? `${missing} required ${missing === 1 ? 'box' : 'boxes'} left` : 'All required boxes filled';
  const pick = $('#section-pick');
  pick.replaceChildren(...SECTIONS.map((s) => {
    const left = issues.filter((x) => x.section === s.id).length;
    return h('option', { value: s.id, selected: s.id === section }, left ? `${s.title} (${left})` : s.title);
  }));
}

function render() {
  const s = SECTIONS.find((x) => x.id === section);
  const i = SECTIONS.indexOf(s);
  const at = form.scrollTop;
  $('#title').replaceChildren(h('h2', { tabIndex: -1 }, s.title), h('p', {}, s.numeral ? `Part ${s.numeral}, page ${s.sheet[1]} of the form` : `Page ${s.sheet[1]} of the form`));
  form.replaceChildren(
    ...views[section]().flat().filter(Boolean),
    h('footer', {},
      h('p', {}, 'Your entries stay in this browser and are never uploaded. On a shared computer, choose Start over when you finish.')));
  $('#pager').replaceChildren(...[
      i > 0 ? h('button', { type: 'button', 'aria-label': `Back: ${SECTIONS[i - 1].title}`, onclick: () => open(SECTIONS[i - 1].id) }, 'Back') : h('span'),
      i < SECTIONS.length - 1 && h('button', { type: 'button', class: 'solid', onclick: () => open(SECTIONS[i + 1].id) }, `Next: ${SECTIONS[i + 1].title}`),
  ].filter(Boolean));
  form.scrollTop = at;
  form.classList.toggle('caps', data.options.caps);
  for (const el of form.querySelectorAll('[data-kind="date"]')) checkDate(el);
  if (section === 'finish') drawFinish();
}

function open(id, { keepSheet } = {}) {
  section = id;
  drawNav();
  render();
  if (!keepSheet) preview.show(SECTIONS.find((s) => s.id === id).sheet);
  form.scrollTop = 0;
  window.scrollTo({ top: 0 });
  $('#title h2').focus({ preventScroll: true });
}

/** On phones and tablets the printed form takes the place of the entries, under the same top bar. */
const narrow = matchMedia('(max-width: 1180px)');
let entriesAt = 0;
function showSheet(on, { samePlace } = {}) {
  const { classList } = document.body;
  if (on === classList.contains('show-sheet')) return;
  if (on) entriesAt = window.scrollY;
  classList.toggle('show-sheet', on);
  $('[data-toggle-sheet]').textContent = on ? 'See entries' : 'See the form';
  if (!on) {
    if (samePlace) requestAnimationFrame(() => window.scrollTo(0, entriesAt));
  } else if (preview.path) preview.focus(preview.path);
  else preview.draw();
}

/** Gives the whole window to the printed form: the real full screen where the browser allows it. */
function fullSheet(on) {
  const { classList } = document.body;
  if (on === classList.contains('full-sheet')) return;
  classList.toggle('full-sheet', on);
  const b = $('[data-view=full]');
  b.title = on ? 'Exit full screen' : 'Full screen';
  b.setAttribute('aria-label', b.title);
  if (on) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  preview.reset();
}

/** One step smaller: from full screen to its usual place, then out of the way. "See the form" brings it back. */
function minimizeSheet() {
  if (document.body.classList.contains('full-sheet')) { fullSheet(false); return; }
  if (narrow.matches) showSheet(false, { samePlace: true });
  else document.body.classList.add('no-sheet');
  $('[data-toggle-sheet]').focus({ preventScroll: true });
}

/** Opens the section that holds an entry and puts the cursor in it. */
function goTo(path) {
  fullSheet(false);
  showSheet(false);
  const id = sectionOf(path);
  const parts = path.split('.');
  const n = parts.findIndex((x) => /^\d+$/.test(x));
  if (n > 0) {
    const listPath = parts.slice(0, n).join('.');
    const rows = get(data, listPath);
    if (!rows[parts[n]] && rows.length === 0 && LISTS[listPath]) rows.push(emptyRow[listPath]());
    else if (!rows[parts[n]] && rows.length === 0 && SIMPLE_LISTS[listPath]) rows.push({ text: '' });
    if (rows[parts[n]]) openEntries.add(rows[parts[n]]);
  }
  if (id !== section) open(id, { keepSheet: true }); else render();
  focusField(path);
}

function focusField(path) {
  const el = document.getElementById(path) || form.querySelector(`[data-path="${CSS.escape(path)}"]:checked`) || form.querySelector(`[data-path="${CSS.escape(path)}"]`);
  if (!el) return;
  el.focus({ preventScroll: true });
  el.closest('.row')?.scrollIntoView({ block: 'center' });
  preview.focus(path);
}

function checkDate(el) {
  const v = el.value.trim();
  const bad = v && !/^n\/?a$/i.test(v) && !parseDate(v);
  el.setAttribute('aria-invalid', bad ? 'true' : 'false');
  const note = document.getElementById(`${el.dataset.path}!`);
  if (!note) return;
  note.textContent = bad ? 'Use a real date, day first: dd/mm/yyyy' : dateInWords(v);
  note.classList.toggle('spelled', !bad);
}

let toastTimer;
function toast(message, action, onAction) {
  const box = $('#toast');
  clearTimeout(toastTimer);
  box.replaceChildren(h('span', {}, message), ...(action ? [button(action, () => { box.replaceChildren(); onAction(); })] : []));
  toastTimer = setTimeout(() => box.replaceChildren(), action ? 8000 : 5000);
}

/* ---------- files ---------- */

async function create() {
  if (creating) return;
  fullSheet(false);
  showSheet(false);
  if (section !== 'finish') open('finish');
  creating = true;
  drawFinish();
  try {
    const { plan, placed } = refresh();
    const p = data.personal;
    const who = [p.surname, p.firstName].map((x) => x.trim()).filter(Boolean).join(', ');
    const name = `PDS${who ? ` - ${who}` : ''}`.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').toLocaleUpperCase('en-PH');
    const made = await (await engine()).createFiles({ data, plan, placed, geometry, countries, title: `Personal Data Sheet${who ? ` - ${who}` : ''}` });
    files = { ...made, name };
  } catch (e) {
    console.error(e);
    toast(e instanceof NotLoaded ? e.message : `The files could not be created: ${e.message}`);
  } finally {
    creating = false;
    drawFinish();
    $('#finish')?.scrollIntoView({ block: 'nearest' });
  }
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** A file made by Save a copy: every entry, the photo and the signature, exactly as they were. */
function readCopy(text) {
  let saved;
  try { saved = JSON.parse(text); } catch { /* handled below */ }
  if (!saved?.personal) throw new Error('This is not a PDS file. Import your PDS in Excel, or a copy you saved from here.');
  return normalize(saved);
}

async function importFile(file) {
  try {
    const copy = /\.json$/i.test(file.name);
    const next = copy ? readCopy(await file.text()) : await (await engine()).readXlsx(new Uint8Array(await file.arrayBuffer()), countries, geometry);
    if (SECTIONS.some((s) => started(s.id)) && !(await confirmBox('Replace your current entries?', `Importing ${file.name} replaces everything you have typed here.`, 'Replace'))) return;
    replaceData(next);
    open('personal');
    toast(`Imported ${file.name}.${copy ? '' : ' Check that every date is day first: dd/mm/yyyy.'}`);
  } catch (e) {
    console.error(e);
    toast(e.message);
  }
}

function openAbout() {
  const box = $('#about');
  box.showModal();
  $('.about-text', box).scrollTop = 0;
}

function confirmBox(title, text, yes) {
  const box = $('#confirm');
  box.replaceChildren(h('form', { method: 'dialog' }, h('h2', {}, title), h('p', {}, text),
    h('div', { class: 'under' }, h('button', { value: 'yes', class: 'solid' }, yes), h('button', { value: 'no' }, 'Cancel'))));
  box.returnValue = 'no';
  box.showModal();
  return new Promise((done) => box.addEventListener('close', () => done(box.returnValue === 'yes'), { once: true }));
}

const loadImage = (file) => new Promise((ok, no) => {
  const img = new Image();
  img.onload = () => { URL.revokeObjectURL(img.src); ok(img); };
  img.onerror = () => { URL.revokeObjectURL(img.src); no(new Error('That file is not a picture this browser can read. Use a JPG or PNG.')); };
  img.src = URL.createObjectURL(file);
});

/** Photo: cropped to 3.5 x 4.5 cm at 300 dpi. */
async function preparePhoto(file) {
  const img = await loadImage(file);
  const [W, H] = [413, 531];
  const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const c = h('canvas', { width: W, height: H });
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, W, H);
  x.drawImage(img, (W - img.naturalWidth * s) / 2, (H - img.naturalHeight * s) / 2.6, img.naturalWidth * s, img.naturalHeight * s);
  return c.toDataURL('image/jpeg', 0.9);
}

/** Signature: paper turned transparent, trimmed to the ink. */
async function prepareSignature(file) {
  const img = await loadImage(file);
  const s = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
  const [w, hh] = [img.naturalWidth, img.naturalHeight].map((n) => Math.max(1, Math.round(n * s)));
  const c = h('canvas', { width: w, height: hh });
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, hh);
  const px = x.getImageData(0, 0, w, hh);
  const d = px.data;
  let [l, t, r, b] = [w, hh, -1, -1];
  for (let i = 0; i < d.length; i += 4) {
    const light = Math.min(d[i], d[i + 1], d[i + 2]);
    d[i + 3] = Math.round(d[i + 3] * Math.min(1, Math.max(0, (215 - light) / 60)));
    if (d[i + 3] > 60) {
      const [px_, py] = [(i / 4) % w, Math.floor(i / 4 / w)];
      l = Math.min(l, px_); r = Math.max(r, px_); t = Math.min(t, py); b = Math.max(b, py);
    }
  }
  if (r < 0) throw new Error('No ink was found in that picture. Use a dark signature on white paper.');
  x.putImageData(px, 0, 0);
  const out = h('canvas', { width: r - l + 1, height: b - t + 1 });
  out.getContext('2d').drawImage(c, -l, -t);
  return out.toDataURL('image/png');
}

function measureSignature() {
  if (!data.sign.signature) return;
  const img = new Image();
  img.onload = () => { preview.signRatio = img.naturalWidth / img.naturalHeight; preview.draw(); };
  img.src = data.sign.signature;
}

/* ---------- events ---------- */

form.addEventListener('input', (e) => {
  const el = e.target;
  const path = el.dataset.path;
  if (!path || el.type === 'checkbox' || el.type === 'radio') return;
  if (el.dataset.kind === 'date' && !e.inputType?.startsWith('delete') && el.selectionStart === el.value.length) el.value = typeDate(el.value);
  set(data, path, el.value);
  el.closest('.entry')?.dispatchEvent(new Event('entry-changed'));
  if (el.dataset.kind === 'date') {
    // Confirm a complete date at once; hold any complaint until the person leaves the box.
    if (el.value.length === 10 || el.getAttribute('aria-invalid') === 'true') checkDate(el);
    else { const note = document.getElementById(`${path}!`); if (note) note.textContent = ''; }
  }
  changed();
  if (preview.path !== path) preview.focus(path);
});
form.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.dataset.upload) {
    const [file] = el.files;
    if (!file) return;
    try {
      set(data, el.dataset.upload, await (el.dataset.upload === 'sign.photo' ? preparePhoto(file) : prepareSignature(file)));
      measureSignature();
      changed(); render();
      preview.focus(el.dataset.upload);
    } catch (err) { toast(err.message); }
    return;
  }
  const path = el.dataset.path;
  if (!path) return;
  if (el.type === 'checkbox' || el.type === 'radio') {
    set(data, path, el.type === 'checkbox' ? el.checked : el.value);
    changed();
    if ('render' in el.dataset) { const { id } = el; render(); document.getElementById(id)?.focus({ preventScroll: true }); }
    preview.focus(path);
  } else if (el.tagName === 'SELECT' && 'render' in el.dataset) {
    render();
    document.getElementById(path)?.focus({ preventScroll: true });
  } else if (el.dataset.kind) {
    const isDate = el.dataset.kind === 'date';
    const tidy = isDate ? tidyDate(el.value) : tidyAmount(el.value, el.dataset.kind);
    if (tidy !== el.value) { el.value = tidy; set(data, path, tidy); el.closest('.entry')?.dispatchEvent(new Event('entry-changed')); changed(); }
    if (isDate) checkDate(el);
  }
});
form.addEventListener('focusin', (e) => { if (e.target.dataset.path) preview.focus(e.target.dataset.path); });

$('#file').addEventListener('change', (e) => { const [f] = e.target.files; e.target.value = ''; if (f) importFile(f); });
$('#import').addEventListener('click', () => $('#file').click());
$('#copy').addEventListener('click', () => {
  const who = data.personal.surname.trim().replace(/[\\/:*?"<>|]/g, '') || 'my entries';
  download(new Blob([JSON.stringify(data)], { type: 'application/json' }), `${who}.pds.json`);
  toast('Saved a copy. Use Import to continue from it.');
});
for (const el of document.querySelectorAll('[data-about]')) el.addEventListener('click', openAbout);
$('#reset').addEventListener('click', async () => {
  if (!(await confirmBox('Erase everything?', 'This removes all your entries, photo and signature from this browser. Files you already downloaded stay.', 'Erase'))) return;
  clearTimeout(saveTimer);
  localStorage.removeItem(STORE);
  data = emptyData();
  files = null;
  refresh();
  open('personal');
  $('#saved').textContent = '';
});
$('#create').addEventListener('click', create);
$('#section-pick').addEventListener('change', (e) => { showSheet(false); open(e.target.value); });
$('[data-toggle-sheet]').addEventListener('click', () => {
  if (narrow.matches) { showSheet(!document.body.classList.contains('show-sheet'), { samePlace: true }); return; }
  document.body.classList.remove('no-sheet');
  preview.focus(preview.path);
  $('[data-view=less]').focus({ preventScroll: true });
});
narrow.addEventListener('change', () => { showSheet(false); document.body.classList.remove('no-sheet'); });
$('.sheet-tools').addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.view;
  if (act === 'in') preview.zoomBy(1);
  else if (act === 'out') preview.zoomBy(-1);
  else if (act === 'fit') preview.fit();
  else if (act === 'less') minimizeSheet();
  else if (act === 'full') fullSheet(!document.body.classList.contains('full-sheet'));
});
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) fullSheet(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('dialog[open]')) fullSheet(false); });

const menu = $('#menu');
const setMenu = (on) => menu.setAttribute('aria-expanded', on);
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('click', (e) => { if (!e.target.closest('#menu')) setMenu(false); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || menu.getAttribute('aria-expanded') !== 'true') return;
  setMenu(false);
  menu.focus();
});

fitLenses([...document.querySelectorAll('.glass')]);
measureSignature();
refresh();
render();
