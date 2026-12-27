// Everything worth pointing out before the files are used.
import { REQUIRED } from './compose.js';
import { get, hasContent, parseDate } from './data.js';

export const SECTIONS = [
  { id: 'personal', title: 'Personal information', numeral: 'I', sheet: 'C1' },
  { id: 'family', title: 'Family background', numeral: 'II', sheet: 'C1' },
  { id: 'education', title: 'Educational background', numeral: 'III', sheet: 'C1' },
  { id: 'eligibility', title: 'Civil service eligibility', numeral: 'IV', sheet: 'C2' },
  { id: 'work', title: 'Work experience', numeral: 'V', sheet: 'C2' },
  { id: 'training', title: 'Learning and development', numeral: 'VI', sheet: 'C3' },
  { id: 'voluntary', title: 'Voluntary work', numeral: 'VII', sheet: 'C3' },
  { id: 'other', title: 'Other information', numeral: 'VIII', sheet: 'C3' },
  { id: 'questions', title: 'Questions 34 to 40', sheet: 'C4' },
  { id: 'references', title: 'References and ID', sheet: 'C4' },
  { id: 'finish', title: 'Sign and create', sheet: 'C4' },
];

export function sectionOf(path) {
  const top = path.split('.')[0];
  if (['skills', 'recognitions', 'memberships'].includes(top)) return 'other';
  if (top === 'govId') return 'references';
  if (['sign', 'options'].includes(top)) return 'finish';
  return top;
}

const DATES = {
  eligibility: { name: 'Eligibility', date: 'date of examination', validity: 'license validity' },
  work: { name: 'Work experience', from: 'start date', to: 'end date' },
  training: { name: 'Training', from: 'start date', to: 'end date' },
  voluntary: { name: 'Voluntary work', from: 'start date', to: 'end date' },
  'family.children': { name: 'Child', birthDate: 'date of birth' },
};
const LISTS = {
  'family.children': 'children', 'family.moreSpouses': 'spouses', education: 'schools', eligibility: 'eligibilities', work: 'jobs',
  training: 'trainings', voluntary: 'voluntary work entries', skills: 'skills', recognitions: 'recognitions', memberships: 'memberships',
};
const isNA = (v) => /^n\/?a$/i.test(v.trim());
const Q_LABEL = (k) => `Question ${k.slice(1, 3)}${k.slice(3) ? `-${k.slice(3)}` : ''}`;

/** @returns {{path: string, section: string, kind: 'missing'|'check', message: string}[]} */
export function review(data, plan, placed) {
  const out = [];
  const add = (path, kind, message) => out.push({ path, section: sectionOf(path), kind, message });
  const missing = (path, label) => { if (!String(get(data, path) ?? '').trim()) add(path, 'missing', label); };
  const date = (path, label) => {
    const v = get(data, path) || '';
    if (v.trim() && !isNA(v) && !parseDate(v)) add(path, 'check', `${label} should be a real date in dd/mm/yyyy`);
  };

  const p = data.personal;
  for (const [path, label] of Object.entries(REQUIRED)) {
    if (p.permSame && path.startsWith('personal.perm.')) continue;
    missing(path, label);
  }
  if (!p.citizenship) add('personal.citizenship', 'missing', 'Citizenship');
  if (p.citizenship === 'dual') { missing('personal.dualBy', 'Dual citizenship: by birth or naturalization'); missing('personal.country', 'Dual citizenship: country'); }
  if (p.civil === 'other') missing('personal.civilOther', 'Civil status: please specify');
  date('personal.birthDate', 'Date of birth');
  date('sign.date', 'Date accomplished');

  for (const [path, cols] of Object.entries(DATES)) {
    get(data, path).forEach((row, i) => {
      if (!hasContent(row)) return;
      for (const [key, label] of Object.entries(cols)) if (key !== 'name') date(`${path}.${i}.${key}`, `${cols.name} ${i + 1}: ${label}`);
      const [a, b] = [parseDate(row.from), parseDate(row.to)];
      if (a && b && !row.present && a > b) add(`${path}.${i}.to`, 'check', `${cols.name} ${i + 1} ends before it starts`);
    });
  }
  for (const [k, q] of Object.entries(data.questions)) {
    if (!q.answer) add(`questions.${k}.answer`, 'missing', Q_LABEL(k));
    else if (q.answer === 'yes' && !q.details.trim()) add(`questions.${k}.details`, 'missing', `${Q_LABEL(k)}: details for your Yes`);
  }
  for (const o of plan.overflow) add(`${o.path}.${o.room}`, 'check', `The form holds ${o.room} ${LISTS[o.path]}, and you have ${o.count}. The last ${o.count - o.room} will not be printed`);
  for (const i of placed) if (!i.ok && i.path) add(i.path, 'check', `“${i.text.length > 48 ? `${i.text.slice(0, 48)}…` : i.text}” is too long for its box; shorten it`);
  return out;
}
