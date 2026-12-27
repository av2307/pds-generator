// What each section asks for. Numbers are the item numbers printed on the form.
// f(path, label, options)
const f = (path, label, opt = {}) => ({ path, label, ...opt });
const date = (path, label, opt) => f(path, label, { type: 'date', placeholder: 'dd/mm/yyyy', ...opt });

const address = (base) => [
  f(`${base}.house`, 'House, block or lot no.'),
  f(`${base}.street`, 'Street'),
  f(`${base}.subd`, 'Subdivision or village'),
  f(`${base}.brgy`, 'Barangay'),
  f(`${base}.city`, 'City or municipality'),
  f(`${base}.prov`, 'Province'),
  f(`${base}.zip`, 'ZIP code', { inputMode: 'numeric' }),
];

export const PERSONAL = {
  name: [
    f('personal.surname', 'Surname', { no: 1, autocomplete: 'family-name' }),
    f('personal.firstName', 'First name', { no: 2, autocomplete: 'given-name' }),
    f('personal.middleName', 'Middle name', { autocomplete: 'additional-name' }),
    f('personal.nameExt', 'Name extension (Jr., Sr.)'),
  ],
  birth: [
    date('personal.birthDate', 'Date of birth', { no: 3, past: true }),
    f('personal.birthPlace', 'Place of birth', { no: 4 }),
  ],
  body: [
    f('personal.height', 'Height (m)', { no: 7, inputMode: 'decimal' }),
    f('personal.weight', 'Weight (kg)', { no: 8, inputMode: 'decimal' }),
    f('personal.blood', 'Blood type', { no: 9, list: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] }),
  ],
  ids: [
    f('personal.umid', 'UMID ID no.', { no: 10 }),
    f('personal.pagibig', 'Pag-IBIG ID no.', { no: 11 }),
    f('personal.philhealth', 'PhilHealth no.', { no: 12 }),
    f('personal.philsys', 'PhilSys card number (PCN)', { no: 13 }),
    f('personal.tin', 'TIN', { no: 14 }),
    f('personal.agencyNo', 'Agency employee no.', { no: 15 }),
  ],
  res: address('personal.res'),
  perm: address('personal.perm'),
  contact: [
    f('personal.tel', 'Telephone no.', { no: 19, type: 'tel' }),
    f('personal.mobile', 'Mobile no.', { no: 20, type: 'tel', autocomplete: 'tel' }),
    f('personal.email', 'E-mail address', { no: 21, type: 'email', keepCase: true, autocomplete: 'email' }),
  ],
};

const spouse = (base) => [
  f(`${base}.surname`, 'Surname'),
  f(`${base}.firstName`, 'First name'),
  f(`${base}.middleName`, 'Middle name'),
  f(`${base}.nameExt`, 'Name extension (Jr., Sr.)'),
  f(`${base}.occupation`, 'Occupation'),
  f(`${base}.employer`, 'Employer or business name'),
  f(`${base}.address`, 'Business address'),
  f(`${base}.tel`, 'Telephone no.', { type: 'tel' }),
];
export const FAMILY = {
  spouse: spouse('family.spouse'),
  father: [
    f('family.father.surname', 'Surname'),
    f('family.father.firstName', 'First name'),
    f('family.father.middleName', 'Middle name'),
    f('family.father.nameExt', 'Name extension (Jr., Sr.)'),
  ],
  mother: [
    f('family.mother.surname', 'Maiden surname'),
    f('family.mother.firstName', 'First name'),
    f('family.mother.middleName', 'Middle name'),
  ],
};

export const EDU_FIELDS = [
  f('school', 'Name of school, in full', { wide: true }),
  f('course', 'Basic education, degree or course, in full', { wide: true }),
  f('from', 'From (year)', { inputMode: 'numeric', maxLength: 9 }),
  f('to', 'To (year)', { inputMode: 'numeric', maxLength: 9 }),
  f('year', 'Year graduated', { inputMode: 'numeric', maxLength: 9 }),
  f('units', 'Highest level or units, if not graduated'),
  f('honors', 'Scholarship or academic honors received', { wide: true }),
];
export const EDU_HINT = {
  elementary: 'If you graduated, write Primary Education.',
  secondary: 'Old curriculum: High School. K-12: Junior High School or Senior High School.',
};

export const LISTS = {
  'family.children': {
    no: 23, one: 'child', add: 'Add a child', empty: 'No children listed. The form will show N/A.',
    title: (r) => r.name, meta: (r) => r.birthDate,
    fields: [f('name', 'Full name'), date('birthDate', 'Date of birth', { past: true })],
  },
  'family.moreSpouses': {
    one: 'spouse', add: 'Add another spouse', empty: '',
    title: (r) => [r.firstName, r.surname].filter(Boolean).join(' '), meta: (r) => r.occupation,
    fields: spouse('').map((x) => ({ ...x, path: x.path.slice(1) })),
  },
  eligibility: {
    no: 27, one: 'eligibility', add: 'Add an eligibility', empty: 'No eligibilities listed. The form will show N/A.',
    title: (r) => r.title, meta: (r) => [r.rating, r.date].filter(Boolean).join(', '),
    fields: [
      f('title', 'Eligibility or license', { wide: true, list: ['Career Service Professional', 'Career Service Sub-Professional', 'Career Service Executive', 'RA 1080 (Board/Bar)', 'PD 907 - Honor Graduate', 'RA 7883 - Barangay Health Worker', 'Barangay Official', "Driver's License"] }),
      date('date', 'Date of exam or conferment'),
      f('place', 'Place of exam or conferment'),
      f('rating', 'Rating, if any', { inputMode: 'decimal', amount: 'rating' }),
      f('licenseNo', 'License no., if any'),
      date('validity', 'License valid until'),
    ],
  },
  work: {
    no: 28, one: 'job', add: 'Add a job', empty: 'No jobs listed. The form will show N/A.', sort: true,
    title: (r) => r.position, meta: (r) => [r.agency, r.present ? `${r.from} to date`.trim() : [r.from, r.to].filter(Boolean).join(' to ')].filter(Boolean).join(', '),
    fields: [
      f('position', 'Position title, in full', { wide: true }),
      f('agency', 'Department, agency, office or company, in full', { wide: true }),
      date('from', 'From'),
      date('to', 'To'),
      f('present', 'I still work here', { type: 'switch' }),
      f('salary', 'Monthly salary in pesos', { inputMode: 'decimal', amount: 'money' }),
      f('grade', 'Salary grade and step, as 00‑0'),
      f('status', 'Status of appointment', { list: ['Permanent', 'Temporary', 'Coterminous', 'Casual', 'Contractual', 'Contract of Service', 'Job Order', 'Probationary', 'Part-time'] }),
      f('gov', 'Government service?', { type: 'choice', options: [['Y', 'Yes'], ['N', 'No']] }),
    ],
  },
  training: {
    no: 29, one: 'training', add: 'Add a training', empty: 'No trainings listed. The form will show N/A.', sort: true,
    title: (r) => r.title, meta: (r) => [r.sponsor, r.from, r.hours && `${r.hours} hours`].filter(Boolean).join(', '),
    fields: [
      f('title', 'Title of the program, in full', { wide: true }),
      date('from', 'From'),
      date('to', 'To'),
      f('hours', 'Number of hours', { inputMode: 'decimal' }),
      f('type', 'Type of L&D', { list: ['Managerial', 'Supervisory', 'Technical', 'Foundation'] }),
      f('sponsor', 'Conducted or sponsored by, in full'),
    ],
  },
  voluntary: {
    no: 30, one: 'entry', add: 'Add voluntary work', empty: 'No voluntary work listed. The form will show N/A.', sort: true,
    title: (r) => r.organization, meta: (r) => [r.position, r.from].filter(Boolean).join(', '),
    fields: [
      f('organization', 'Name and address of the organization, in full', { wide: true }),
      date('from', 'From'),
      date('to', 'To'),
      f('hours', 'Number of hours', { inputMode: 'decimal' }),
      f('position', 'Position or nature of work', { wide: true }),
    ],
  },
};

export const SIMPLE_LISTS = {
  skills: { no: 31, title: 'Special skills and hobbies', add: 'Add a skill or hobby' },
  recognitions: { no: 32, title: 'Non-academic distinctions and recognition', add: 'Add a recognition' },
  memberships: { no: 33, title: 'Memberships in associations and organizations', add: 'Add a membership' },
};

export const QUESTIONS = [
  {
    no: 34, intro: 'Are you related by consanguinity or affinity to the appointing or recommending authority, or to the chief of bureau or office, or to the person who has immediate supervision over you in the office, bureau or department where you will be appointed,',
    parts: [
      ['q34a', 'a. within the third degree?'],
      ['q34b', 'b. within the fourth degree (for Local Government Unit career employees)?'],
    ],
  },
  {
    no: 35,
    parts: [
      ['q35a', 'a. Have you ever been found guilty of any administrative offense?'],
      ['q35b', 'b. Have you been criminally charged before any court?'],
    ],
  },
  { no: 36, parts: [['q36', 'Have you ever been convicted of any crime or violation of any law, decree, ordinance or regulation by any court or tribunal?']] },
  { no: 37, parts: [['q37', 'Have you ever been separated from the service in any of the following modes: resignation, retirement, dropped from the rolls, dismissal, termination, end of term, finished contract or phased out (abolition) in the public or private sector?']] },
  {
    no: 38,
    parts: [
      ['q38a', 'a. Have you ever been a candidate in a national or local election held within the last year (except Barangay election)?'],
      ['q38b', 'b. Have you resigned from the government service during the three (3)-month period before the last election to promote or actively campaign for a national or local candidate?'],
    ],
  },
  { no: 39, parts: [['q39', 'Have you acquired the status of an immigrant or permanent resident of another country?', 'Country']] },
  {
    no: 40, intro: "Pursuant to (a) Indigenous People's Act (RA 8371); (b) Magna Carta for Disabled Persons (RA 7277, as amended); and (c) Expanded Solo Parents Welfare Act (RA 11861):",
    parts: [
      ['q40a', 'a. Are you a member of any indigenous group?', 'Please specify'],
      ['q40b', 'b. Are you a person with disability?', 'ID no.'],
      ['q40c', 'c. Are you a solo parent?', 'ID no.'],
    ],
  },
];

export const REFERENCES = [0, 1, 2].map((i) => [
  f(`references.${i}.name`, 'First name, M.I., surname'),
  f(`references.${i}.address`, 'Office or residential address'),
  f(`references.${i}.contact`, 'Contact no. or e-mail', { keepCase: true }),
]);
export const GOV_ID = [
  f('govId.type', 'Government-issued ID', { list: ['PhilSys ID', 'ePhilID', 'Passport', "Driver's License", 'PRC ID', 'GSIS ID', 'SSS ID', 'UMID', "Voter's ID", 'Postal ID'] }),
  f('govId.number', 'ID, license or passport no.'),
  f('govId.issued', 'Date and place of issuance'),
];
