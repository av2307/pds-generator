// Where every PDS entry lives in the official workbook (CS Form No. 212, Revised 2026).
// Cells are the top-left cell of a merged range. Everything else in the app
// (Excel writer, PDF writer, preview, importer) is driven by this one map.

// `area` is what Excel prints. Its last row (except on C4) is blank room for a signature to run into.
export const SHEETS = [
  { id: 'C1', name: 'C1', part: 'sheet1', area: 'A1:N63' },
  { id: 'C2', name: 'C2', part: 'sheet2', area: 'A2:M48' },
  { id: 'C3', name: 'C3', part: 'sheet3', area: 'A1:K49' },
  { id: 'C4', name: 'C4', part: 'sheet4', area: 'A1:N71' },
  { id: 'C5', name: 'C5_L&D cont.', part: 'sheet5', area: 'A2:K52' },
  { id: 'C6', name: 'C6_Work Exp cont.', part: 'sheet6', area: 'A2:M42' },
  { id: 'C7', name: 'C7_Family Background cont. ', part: 'sheet7', area: 'A2:L26' },
  { id: 'C8', name: 'C8_Educ. Background cont.', part: 'sheet8', area: 'A2:N45' },
  { id: 'C9', name: 'C9_Elig cont.', part: 'sheet9', area: 'A2:K31' },
  { id: 'C10', name: 'C10_Vol. Work cont.', part: 'sheet10', area: 'A1:K37' },
  { id: 'C11', name: 'C11_Other Info cont.', part: 'sheet11', area: 'A1:K37' },
];

// The row each sheet's outer border ends on.
export const LAST_RULED_ROW = { C1: 61, C2: 46, C3: 48, C4: 70, C5: 50, C6: 40, C7: 24, C8: 43, C9: 29, C10: 35, C11: 35 };

// Text styles. `sz` is the size in Excel points; long entries shrink from here.
const N = 'Arial Narrow';
export const STYLES = {
  name: { font: N, sz: 10, b: 1, h: 'left', v: 'center', wrap: 0, indent: 1 },
  nameWrap: { font: N, sz: 10, b: 1, h: 'left', v: 'center', wrap: 1, indent: 1 },
  ext: { font: N, sz: 8, b: 1, h: 'center', v: 'center', wrap: 1 },
  mid: { font: N, sz: 10, b: 1, h: 'center', v: 'center', wrap: 1 },
  addr: { font: N, sz: 8, b: 1, h: 'center', v: 'center', wrap: 1 },
  email: { font: 'Arial', sz: 9, b: 1, h: 'center', v: 'center', wrap: 1 },
  small: { font: N, sz: 8, b: 1, h: 'left', v: 'center', wrap: 0 },
  row8: { font: N, sz: 8, b: 1, h: 'center', v: 'center', wrap: 1 },
  row9: { font: N, sz: 9, b: 1, h: 'center', v: 'center', wrap: 1 },
  row10: { font: N, sz: 10, b: 1, h: 'center', v: 'center', wrap: 1 },
  detail: { font: N, sz: 9, b: 1, h: 'left', v: 'bottom', wrap: 1 },
  detailRight: { font: N, sz: 8, b: 1, h: 'right', v: 'bottom', wrap: 1 },
  date: { font: N, sz: 10, b: 1, h: 'center', v: 'center', wrap: 0 },
  eSign: { font: 'Arial', sz: 8, b: 1, h: 'center', v: 'center', wrap: 1 },
};

// Single entries: data path -> [sheet, cell, style]
export const FIELDS = {
  'personal.surname': ['C1', 'D10', 'name'],
  'personal.firstName': ['C1', 'D11', 'name'],
  'personal.nameExt': ['C1', 'N11', 'ext'],
  'personal.middleName': ['C1', 'D12', 'name'],
  'personal.birthDate': ['C1', 'D13', 'mid'],
  'personal.birthPlace': ['C1', 'D15', 'mid'],
  'personal.civilOther': ['C1', 'E20', 'small', { optional: true }],
  'personal.height': ['C1', 'D22', 'mid'],
  'personal.weight': ['C1', 'D24', 'mid'],
  'personal.blood': ['C1', 'D25', 'mid'],
  'personal.umid': ['C1', 'D27', 'mid'],
  'personal.pagibig': ['C1', 'D29', 'mid'],
  'personal.philhealth': ['C1', 'D31', 'mid'],
  'personal.philsys': ['C1', 'D32', 'mid'],
  'personal.tin': ['C1', 'D33', 'mid'],
  'personal.agencyNo': ['C1', 'D34', 'mid'],

  'personal.res.house': ['C1', 'I17', 'addr'],
  'personal.res.street': ['C1', 'L17', 'addr'],
  'personal.res.subd': ['C1', 'I19', 'addr'],
  'personal.res.brgy': ['C1', 'L19', 'addr'],
  'personal.res.city': ['C1', 'I22', 'addr'],
  'personal.res.prov': ['C1', 'L22', 'addr'],
  'personal.res.zip': ['C1', 'I24', 'addr'],
  'personal.perm.house': ['C1', 'I25', 'addr'],
  'personal.perm.street': ['C1', 'L25', 'addr'],
  'personal.perm.subd': ['C1', 'I27', 'addr'],
  'personal.perm.brgy': ['C1', 'L27', 'addr'],
  'personal.perm.city': ['C1', 'I29', 'addr'],
  'personal.perm.prov': ['C1', 'L29', 'addr'],
  'personal.perm.zip': ['C1', 'I31', 'addr'],
  'personal.tel': ['C1', 'I32', 'addr'],
  'personal.mobile': ['C1', 'I33', 'addr'],
  'personal.email': ['C1', 'I34', 'email', { keepCase: true }],

  'family.spouse.surname': ['C1', 'D36', 'nameWrap'],
  'family.spouse.firstName': ['C1', 'D37', 'nameWrap'],
  'family.spouse.nameExt': ['C1', 'H37', 'ext'],
  'family.spouse.middleName': ['C1', 'D38', 'nameWrap'],
  'family.spouse.occupation': ['C1', 'D39', 'nameWrap'],
  'family.spouse.employer': ['C1', 'D40', 'nameWrap'],
  'family.spouse.address': ['C1', 'D41', 'nameWrap'],
  'family.spouse.tel': ['C1', 'D42', 'nameWrap'],
  'family.father.surname': ['C1', 'D44', 'nameWrap'],
  'family.father.firstName': ['C1', 'D45', 'nameWrap'],
  'family.father.nameExt': ['C1', 'H45', 'ext'],
  'family.father.middleName': ['C1', 'D46', 'nameWrap'],
  'family.mother.surname': ['C1', 'D48', 'name'],
  'family.mother.firstName': ['C1', 'D49', 'name'],
  'family.mother.middleName': ['C1', 'D50', 'name'],

  'references.0.name': ['C4', 'A52', 'row10'],
  'references.0.address': ['C4', 'G52', 'row9'],
  'references.0.contact': ['C4', 'H52', 'row9', { keepCase: true }],
  'references.1.name': ['C4', 'A53', 'row10'],
  'references.1.address': ['C4', 'G53', 'row9'],
  'references.1.contact': ['C4', 'H53', 'row9', { keepCase: true }],
  'references.2.name': ['C4', 'A54', 'row10'],
  'references.2.address': ['C4', 'G54', 'row9'],
  'references.2.contact': ['C4', 'H54', 'row9', { keepCase: true }],

  'govId.type': ['C4', 'D61', 'row8'],
  'govId.number': ['C4', 'D62', 'row8'],
  'govId.issued': ['C4', 'D64', 'row8'],
};

// Tables that spill from the main sheet onto a continuation sheet.
// Columns: key -> [main column, continuation column, value type]
export const TABLES = {
  'family.children': {
    main: { sheet: 'C1', from: 37, to: 49, style: 'row9' },
    cont: { sheet: 'C7', from: 4, to: 23, style: 'row9' },
    cols: { name: ['I', 'I'], birthDate: ['M', 'L', 'date'] },
  },
  'family.moreSpouses': {
    main: null,
    cont: { sheet: 'C7', from: 4, to: 23, style: 'row8' },
    cols: {
      surname: [null, 'A'], middleName: [null, 'B'], firstName: [null, 'C'], nameExt: [null, 'D'],
      occupation: [null, 'E'], employer: [null, 'F'], address: [null, 'G'], tel: [null, 'H'],
    },
  },
  eligibility: {
    main: { sheet: 'C2', from: 5, to: 11, style: 'row8' },
    cont: { sheet: 'C9', from: 5, to: 28, style: 'row9' },
    cols: {
      title: ['A', 'A'], rating: ['F', 'F', 'rating'], date: ['G', 'G', 'date'],
      place: ['I', 'I'], licenseNo: ['L', 'J'], validity: ['M', 'K', 'date'],
    },
  },
  work: {
    main: { sheet: 'C2', from: 18, to: 44, style: 'row8' },
    cont: { sheet: 'C6', from: 7, to: 39, style: 'row8' },
    cols: {
      from: ['A', 'A', 'date'], to: ['C', 'C', 'date'], position: ['D', 'D'], agency: ['G', 'G'],
      salary: ['J', 'J', 'money'], grade: ['K', 'K'], status: ['L', 'L'], gov: ['M', 'M'],
    },
  },
  training: {
    main: { sheet: 'C3', from: 5, to: 21, style: 'row9' },
    cont: { sheet: 'C5', from: 6, to: 49, style: 'row9' },
    cols: {
      title: ['A', 'A'], from: ['E', 'E', 'date'], to: ['F', 'F', 'date'],
      hours: ['G', 'G', 'hours'], type: ['H', 'H'], sponsor: ['I', 'I'],
    },
  },
  voluntary: {
    main: { sheet: 'C3', from: 27, to: 35, style: 'row9' },
    cont: { sheet: 'C10', from: 6, to: 34, style: 'row9' },
    cols: {
      organization: ['A', 'A'], from: ['E', 'E', 'date'], to: ['F', 'F', 'date'],
      hours: ['G', 'G', 'hours'], position: ['H', 'H'],
    },
  },
  skills: {
    main: { sheet: 'C3', from: 39, to: 45, style: 'row10' },
    cont: { sheet: 'C11', from: 4, to: 34, style: 'row10' },
    cols: { text: ['A', 'A'] },
  },
  recognitions: {
    main: { sheet: 'C3', from: 39, to: 45, style: 'row10' },
    cont: { sheet: 'C11', from: 4, to: 34, style: 'row10' },
    cols: { text: ['C', 'C'] },
  },
  memberships: {
    main: { sheet: 'C3', from: 39, to: 45, style: 'row10' },
    cont: { sheet: 'C11', from: 4, to: 34, style: 'row10' },
    cols: { text: ['I', 'I'] },
  },
};

// Education has one fixed row per level on C1; any further entry goes to C8.
export const EDU_LEVELS = [
  { id: 'elementary', label: 'Elementary', row: 55 },
  { id: 'secondary', label: 'Secondary', row: 56 },
  { id: 'vocational', label: 'Vocational / Trade Course', row: 57 },
  { id: 'college', label: 'College', row: 58 },
  { id: 'graduate', label: 'Graduate Studies', row: 59 },
];
export const EDUCATION = {
  main: { sheet: 'C1', style: 'row8' },
  cont: { sheet: 'C8', from: 6, to: 42, style: 'row8' },
  levelCol: 'A',
  cols: {
    school: ['D', 'D'], course: ['G', 'G'], from: ['J', 'J'], to: ['K', 'K'],
    units: ['L', 'L'], year: ['M', 'M'], honors: ['N', 'N'],
  },
};

// Tick boxes: linked cell -> what turns it on.
export const CHECKS = {
  C1: {
    J13: ['personal.citizenship', 'filipino'],
    K13: ['personal.citizenship', 'dual'],
    L14: ['personal.dualBy', 'birth'],
    M14: ['personal.dualBy', 'naturalization'],
    D16: ['personal.sex', 'male'],
    E16: ['personal.sex', 'female'],
    D17: ['personal.civil', 'single'],
    E17: ['personal.civil', 'married'],
    D18: ['personal.civil', 'widowed'],
    E19: ['personal.civil', 'separated'],
    D20: ['personal.civil', 'other'],
  },
  C4: {
    H3: ['questions.q34a.answer', 'yes'], J3: ['questions.q34a.answer', 'no'],
    H8: ['questions.q34b.answer', 'yes'], J8: ['questions.q34b.answer', 'no'],
    H13: ['questions.q35a.answer', 'yes'], J13: ['questions.q35a.answer', 'no'],
    H18: ['questions.q35b.answer', 'yes'], J18: ['questions.q35b.answer', 'no'],
    H23: ['questions.q36.answer', 'yes'], J23: ['questions.q36.answer', 'no'],
    H27: ['questions.q37.answer', 'yes'], J27: ['questions.q37.answer', 'no'],
    H31: ['questions.q38a.answer', 'yes'], J31: ['questions.q38a.answer', 'no'],
    H34: ['questions.q38b.answer', 'yes'], J34: ['questions.q38b.answer', 'no'],
    H37: ['questions.q39.answer', 'yes'], J37: ['questions.q39.answer', 'no'],
    H43: ['questions.q40a.answer', 'yes'], J43: ['questions.q40a.answer', 'no'],
    H45: ['questions.q40b.answer', 'yes'], J45: ['questions.q40b.answer', 'no'],
    H47: ['questions.q40c.answer', 'yes'], J47: ['questions.q40c.answer', 'no'],
  },
};

// Details lines beside questions 34-40; filled only when the answer is Yes.
export const DETAILS = {
  'questions.q34a.details': ['C4', 'I6'],
  'questions.q34b.details': ['C4', 'I11'],
  'questions.q35a.details': ['C4', 'I15'],
  'questions.q35b.details': ['C4', 'L19'],
  'questions.q35b.dateFiled': ['C4', 'L20'],
  'questions.q35b.status': ['C4', 'L21'],
  'questions.q36.details': ['C4', 'I25'],
  // This line shares its height with the label above it, so the text goes to the right.
  'questions.q37.details': ['C4', 'I29', 'detailRight'],
  'questions.q38a.details': ['C4', 'L32'],
  'questions.q38b.details': ['C4', 'L35'],
  'questions.q39.details': ['C4', 'I39'],
  'questions.q40a.details': ['C4', 'M44'],
  'questions.q40b.details': ['C4', 'M46'],
  'questions.q40c.details': ['C4', 'M48'],
};

// Country drop-down on C1: a form control whose list is Q11:Q217.
export const COUNTRY = { sheet: 'C1', cell: 'J16', firstRow: 11, blankIndex: 4 };

// Signature and date boxes at the foot of every sheet: [signature range, date cell]
export const SIGN = {
  C1: ['D61:I61', 'L61'],
  C2: ['D46:H46', 'J46'],
  C3: ['C47:F47', 'I47'],
  C4: ['G60:J62', 'G64'],
  C5: ['C50:E50', 'H50'],
  C6: ['D40:F40', 'I40'],
  C7: ['C24:F24', 'I24'],
  C8: ['D43:I43', 'L43'],
  C9: ['D29:F29', 'I29'],
  C10: ['C35:F35', 'I35'],
  C11: ['C35:E35', 'H35'],
};
export const SIGN_HINT = '(e-signature/digital certificate)';

export const cellRef = (col, row) => `${col}${row}`;

/** Every cell the app writes to, with its style. Used to blank and style the template. */
export function allDataCells() {
  const out = new Map();
  const add = (sheet, cell, style, type) => out.set(`${sheet}!${cell}`, { sheet, cell, style, type });
  for (const [sheet, cell, style] of Object.values(FIELDS)) add(sheet, cell, style);
  for (const t of Object.values(TABLES)) {
    for (const [i, side] of [t.main, t.cont].entries()) {
      if (!side) continue;
      for (const col of Object.values(t.cols)) {
        if (!col[i]) continue;
        for (let r = side.from; r <= side.to; r++) add(side.sheet, cellRef(col[i], r), side.style, col[2]);
      }
    }
  }
  for (const c of Object.values(EDUCATION.cols)) {
    for (const l of EDU_LEVELS) add('C1', cellRef(c[0], l.row), EDUCATION.main.style);
    for (let r = EDUCATION.cont.from; r <= EDUCATION.cont.to; r++) add('C8', cellRef(c[1], r), EDUCATION.cont.style);
  }
  for (let r = EDUCATION.cont.from; r <= EDUCATION.cont.to; r++) add('C8', cellRef(EDUCATION.levelCol, r), EDUCATION.cont.style);
  for (const [sheet, cell, style = 'detail'] of Object.values(DETAILS)) add(sheet, cell, style);
  for (const [sheet, [, dateCell]] of Object.entries(SIGN)) add(sheet, dateCell, 'date');
  return [...out.values()];
}
