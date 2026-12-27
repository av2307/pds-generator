// The shape of one person's PDS, plus small helpers for reading and writing it.

const address = () => ({ house: '', street: '', subd: '', brgy: '', city: '', prov: '', zip: '' });
const answer = (extra = {}) => ({ answer: '', details: '', ...extra });

export const emptyRow = {
  'family.children': () => ({ name: '', birthDate: '' }),
  'family.moreSpouses': () => ({ surname: '', firstName: '', nameExt: '', middleName: '', occupation: '', employer: '', address: '', tel: '' }),
  education: (level = 'elementary') => ({ level, school: '', course: '', from: '', to: '', units: '', year: '', honors: '' }),
  eligibility: () => ({ title: '', rating: '', date: '', place: '', licenseNo: '', validity: '' }),
  work: () => ({ from: '', to: '', present: false, position: '', agency: '', salary: '', grade: '', status: '', gov: '' }),
  voluntary: () => ({ organization: '', from: '', to: '', hours: '', position: '' }),
  training: () => ({ title: '', from: '', to: '', hours: '', type: '', sponsor: '' }),
  skills: () => ({ text: '' }),
  recognitions: () => ({ text: '' }),
  memberships: () => ({ text: '' }),
};

export function emptyData() {
  return {
    version: 1,
    personal: {
      surname: '', firstName: '', nameExt: '', middleName: '', birthDate: '', birthPlace: '',
      sex: '', civil: '', civilOther: '', height: '', weight: '', blood: '',
      umid: '', pagibig: '', philhealth: '', philsys: '', tin: '', agencyNo: '',
      citizenship: 'filipino', dualBy: '', country: '',
      res: address(), permSame: false, perm: address(), tel: '', mobile: '', email: '',
    },
    family: {
      spouse: emptyRow['family.moreSpouses'](),
      moreSpouses: [],
      children: [],
      father: { surname: '', firstName: '', nameExt: '', middleName: '' },
      mother: { surname: '', firstName: '', middleName: '' },
    },
    education: ['elementary', 'secondary', 'vocational', 'college', 'graduate'].map((l) => emptyRow.education(l)),
    eligibility: [],
    work: [],
    voluntary: [],
    training: [],
    skills: [],
    recognitions: [],
    memberships: [],
    questions: {
      q34a: answer(), q34b: answer(), q35a: answer(), q35b: answer({ dateFiled: '', status: '' }),
      q36: answer(), q37: answer(), q38a: answer(), q38b: answer(), q39: answer(),
      q40a: answer(), q40b: answer(), q40c: answer(),
    },
    references: [0, 1, 2].map(() => ({ name: '', address: '', contact: '' })),
    govId: { type: '', number: '', issued: '' },
    sign: { date: '', signature: null, photo: null, moved: {} },
    options: { caps: true, fillNA: true },
  };
}

export const get = (obj, path) => path.split('.').reduce((o, k) => o?.[k], obj);
export function set(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((o, k) => o[k], obj)[last] = value;
}

/** Fits saved data of any age or origin onto today's shape, dropping anything unknown. */
export function normalize(saved) {
  const merge = (base, from) => {
    if (Array.isArray(base)) return base;
    if (base && typeof base === 'object') {
      return Object.fromEntries(Object.entries(base).map(([k, v]) => [k, merge(v, from?.[k])]));
    }
    if (from === undefined || from === null) return base;
    if (typeof base === 'boolean') return from === true;
    return typeof from === 'string' || typeof from === 'number' ? String(from) : base;
  };
  const out = merge(emptyData(), saved);
  const rows = (path, src) => (Array.isArray(src) ? src : []).filter((r) => r && typeof r === 'object').map((r) => merge(emptyRow[path](), r));
  for (const k of ['eligibility', 'work', 'voluntary', 'training', 'skills', 'recognitions', 'memberships']) out[k] = rows(k, saved?.[k]);
  for (const r of out.eligibility) r.rating = tidyAmount(r.rating, 'rating');
  for (const r of out.work) r.salary = tidyAmount(r.salary, 'money');
  out.family.children = rows('family.children', saved?.family?.children);
  out.family.moreSpouses = rows('family.moreSpouses', saved?.family?.moreSpouses);
  const levels = emptyData().education.map((r) => r.level);
  const edu = rows('education', saved?.education).filter((r) => levels.includes(r.level));
  out.education = levels.flatMap((l) => {
    const mine = edu.filter((r) => r.level === l);
    return mine.length ? mine : [emptyRow.education(l)];
  });
  out.references = [0, 1, 2].map((i) => merge({ name: '', address: '', contact: '' }, saved?.references?.[i]));
  out.sign.signature = image(saved?.sign?.signature);
  out.sign.photo = image(saved?.sign?.photo);
  out.sign.moved = Object.fromEntries(Object.entries(saved?.sign?.moved ?? {}).filter(([id, at]) => /^C([1-3]|[5-9]|1[01])$/.test(id)
    && Array.isArray(at) && at.length === 2 && at.every(Number.isFinite)));
  return out;
}
const image = (v) => (typeof v === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : null);

export const hasContent = (row) => Object.entries(row).some(([k, v]) => k !== 'level' && k !== 'gov' && (v === true || (typeof v === 'string' && v.trim())));

/** dd/mm/yyyy and a real calendar date. */
export function parseDate(s) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((s || '').trim());
  if (!m) return null;
  const [d, mo, y] = [+m[1], +m[2], +m[3]];
  const t = new Date(Date.UTC(y, mo - 1, d));
  return y >= 1900 && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? t : null;
}

export function parseNumber(s) {
  const t = String(s ?? '').replace(/^(?:₱|php|p)\s*/i, '').replace(/[,\s]/g, '').replace(/%$/, '');
  return /^\d+(\.\d*)?$/.test(t) ? +t : null;
}

/** Ratings and monthly salaries always have two decimals: in the entry box, the PDF and the Excel file alike. */
export const twoDecimals = (n) => Math.round(+(n * 100).toPrecision(15)) / 100;
const amount = {
  rating: new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }),
  money: new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
};
export function tidyAmount(s, type) {
  const n = parseNumber(s);
  return n === null ? s : amount[type].format(twoDecimals(n));
}

/** Adds the slashes while a date is being typed; leaves words such as N/A alone. */
export function typeDate(v) {
  if (/[^\d/\s.-]/.test(v)) return v;
  const pasted = tidyDate(v);
  if (parseDate(pasted)) return pasted;
  const max = [2, 2, 4];
  const parts = [''];
  for (const ch of v.replace(/[\s.-]/g, '/')) {
    const i = parts.length - 1;
    if (ch === '/') {
      if (parts[i] && i < 2) { parts[i] = parts[i].padStart(2, '0'); parts.push(''); }
    } else if (parts[i].length < max[i]) parts[i] += ch;
    else if (i < 2) parts.push(ch);
    if (parts.length < 3 && parts.at(-1).length === 2) parts.push('');
  }
  return parts.join('/');
}

const pad = (n) => String(n).padStart(2, '0');
/** dd/mm/yyyy <-> the yyyy-mm-dd a browser calendar uses. */
export const toIso = (s) => { const t = parseDate(s); return t ? t.toISOString().slice(0, 10) : ''; };
export const fromIso = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
/** "7 May 2015": spelled out, so a swapped day and month is easy to spot. */
export function dateInWords(s) {
  const t = parseDate(s);
  return t ? new Intl.DateTimeFormat('en-PH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).formatToParts(t)
    .filter((p) => p.type !== 'literal').sort((a, b) => 'dmy'.indexOf(a.type[0]) - 'dmy'.indexOf(b.type[0])).map((p) => p.value).join(' ') : '';
}
/** Tidies a finished entry: 1/7/2019, 01-07-2019 and 2019-07-01 all become 01/07/2019. */
export function tidyDate(s) {
  const v = s.trim();
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(v);
  if (iso) return `${pad(iso[3])}/${pad(iso[2])}/${iso[1]}`;
  const dmy = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})$/.exec(v);
  return dmy ? `${pad(dmy[1])}/${pad(dmy[2])}/${dmy[3]}` : v;
}
