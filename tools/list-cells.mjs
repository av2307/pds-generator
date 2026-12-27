// Prints, per sheet, the cells whose printed position the app needs (for make-geometry.py).
import { SHEETS, CHECKS, COUNTRY, SIGN, LAST_RULED_ROW, allDataCells } from '../src/core/map.js';

const out = {};
for (const s of SHEETS) {
  out[s.id] = {
    area: s.area, lastRuledRow: LAST_RULED_ROW[s.id], firstRuledRow: 1,
    cells: [], checks: Object.keys(CHECKS[s.id] || {}), sign: SIGN[s.id][0],
  };
}
for (const { sheet, cell } of allDataCells()) out[sheet].cells.push(cell);
out[COUNTRY.sheet].cells.push(COUNTRY.cell);
process.stdout.write(JSON.stringify(out));
