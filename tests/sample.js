// A made-up person, for trying the app and for tests. Not anyone's real record.
import { normalize } from '../src/core/data.js';

export const sample = () => normalize({
  personal: {
    surname: 'Dela Cruz', firstName: 'Juan Miguel', nameExt: 'III', middleName: 'Peñaflor', birthDate: '15/03/1992', birthPlace: 'Quezon City',
    sex: 'male', civil: 'married', height: '1.70', weight: '68', blood: 'O+',
    umid: '0000-0000000-0', pagibig: '0000-0000-0000', philhealth: '00-000000000-0', philsys: '0000-0000-0000-0000', tin: '000-000-000-00000', agencyNo: 'EMP-0001',
    citizenship: 'filipino',
    res: { house: 'Block 5 Lot 12', street: 'Sampaguita Street', subd: 'Sample Village', brgy: 'Barangay Uno', city: 'Quezon City', prov: 'Metro Manila', zip: '1100' },
    permSame: true, tel: '', mobile: '0900 000 0000', email: 'juan@example.com',
  },
  family: {
    spouse: { surname: 'Dela Cruz', firstName: 'Maria Clara', nameExt: '', middleName: 'Santos', occupation: 'Teacher', employer: 'Sample Elementary School', address: 'Quezon City', tel: '' },
    children: [{ name: 'Jose Dela Cruz', birthDate: '02/06/2018' }, { name: 'Ana Dela Cruz', birthDate: '21/11/2020' }],
    father: { surname: 'Dela Cruz', firstName: 'Juan', nameExt: 'Jr.', middleName: 'Reyes' },
    mother: { surname: 'Peñaflor', firstName: 'Rosa', middleName: 'Garcia' },
  },
  education: [
    { level: 'elementary', school: 'Sample Elementary School', course: 'Primary Education', from: '1998', to: '2004', year: '2004' },
    { level: 'secondary', school: 'Sample National High School', course: 'High School', from: '2004', to: '2008', year: '2008', honors: 'With Honors' },
    { level: 'college', school: 'Sample State University', course: 'Bachelor of Science in Statistics', from: '2008', to: '2012', year: '2012', honors: 'Cum Laude' },
    { level: 'graduate', school: 'Sample State University', course: 'Master of Public Administration', from: '2015', to: '2017', units: '24 units' },
  ],
  eligibility: [{ title: 'Career Service Professional', rating: '85.20', date: '04/08/2013', place: 'Quezon City' }],
  work: [
    { from: '01/07/2019', present: true, position: 'Statistician II', agency: 'Sample Government Office', salary: '39672', grade: '15-1', status: 'Permanent', gov: 'Y' },
    { from: '16/01/2013', to: '30/06/2019', position: 'Research Assistant', agency: 'Sample Research Foundation, Inc.', salary: '18000', status: 'Contractual', gov: 'N' },
  ],
  voluntary: [{ organization: 'Sample Community Foundation, Quezon City', from: '05/09/2021', to: '06/09/2021', hours: '16', position: 'Relief Volunteer' }],
  training: [
    { title: 'Data Analysis Using Spreadsheets', from: '10/05/2023', to: '12/05/2023', hours: '24', type: 'Technical', sponsor: 'Sample Training Institute' },
    { title: 'Public Service Values Orientation', from: '14/02/2022', to: '14/02/2022', hours: '8', type: 'Foundation', sponsor: 'Sample Government Office' },
  ],
  skills: [{ text: 'Public speaking' }, { text: 'Photography' }],
  recognitions: [{ text: 'Employee of the Year 2022' }],
  memberships: [{ text: 'Sample Statistical Association' }],
  questions: Object.fromEntries(['q34a', 'q34b', 'q35a', 'q35b', 'q36', 'q38a', 'q38b', 'q39', 'q40a', 'q40b', 'q40c'].map((k) => [k, { answer: 'no' }])
    .concat([['q37', { answer: 'yes', details: 'End of contract' }]])),
  references: [
    { name: 'Pedro A. Reyes', address: 'Quezon City', contact: '0900 000 0001' },
    { name: 'Luisa B. Garcia', address: 'Pasig City', contact: 'luisa@example.com' },
    { name: 'Ramon C. Santos', address: 'Manila', contact: '0900 000 0003' },
  ],
  govId: { type: 'PhilSys ID', number: '0000-0000-0000-0000', issued: '01/03/2022 / Quezon City' },
});
