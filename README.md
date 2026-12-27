# PDS Generator

**Use it here: https://av2307.github.io/pds-generator/**

Fill in your Personal Data Sheet (CS Form No. 212, Revised 2026) once and get matching Excel and PDF files, both 8.5 × 13 inches.

Everything runs in the browser. Entries are saved in that browser only and are never uploaded; there is no server code.

It is for people who find the PDS hard to fill in, and for those who have no computer or no Microsoft Excel.

**Disclaimer.** The Personal Data Sheet is an official form of the Civil Service Commission (CSC) of the Philippines. This project does not own the form and claims no rights to it. It is an independent helper, not made, approved or endorsed by the CSC. Get the official form from [csc.gov.ph](https://www.csc.gov.ph). Users are responsible for checking and signing their own PDS.

## Run it on your computer

Needs [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm start
```

Then open http://localhost:5173.

`npm test` runs the tests. `npm run build` writes the finished site to `dist/`, which any static host can serve. `npm run publish-site` tests, builds and puts it online.

## What it does

- The printed form fills in beside your entries as you type. Click any box on it to edit that entry.
- Extra rows continue on sheets C5 to C11. The PDF includes only the sheets you use.
- Dates can be typed or picked from a calendar. They are always printed as dd/mm/yyyy and spelled out as you enter them.
- Every page has the same border position as page 1.
- Boxes that do not apply print N/A, as the CSC guide asks. Required boxes left blank are listed before you create the files.
- Long entries shrink to fit their box; anything still too long is pointed out.
- Import reads a filled-in 2026 PDS (`.xlsx`), with the photo and signature when the file came from this app, so the Excel file is enough to continue on another computer. It also reads files made with Save a copy (`.pds.json`), which keep every entry exactly as typed.

Excel can only print at 8.5 × 13 if the printer driver offers that size (often called Folio). The PDF is always 8.5 × 13.

## How it is put together

| Path | What it holds |
| --- | --- |
| `src/core/map.js` | Which cell each entry belongs to. Everything else follows this map |
| `src/core/` | Layout, Excel writer, PDF writer, Excel reader, checks |
| `src/ui/` | The form and the live preview |
| `src/assets/template.xlsx`, `blank.pdf` | The official form with every entry removed |
| `src/sample.js` | A made-up person for trying the app and for tests |

### When the CSC revises the form

These steps need Windows, Microsoft Excel and Python with PyMuPDF. Put the new workbook in `References/` (never committed), update `src/core/map.js`, then:

1. `node tools/make-template.mjs` makes the blank `template.xlsx`.
2. `tools/refresh-assets.ps1` exports it through Excel and records where each box is printed.
3. If the borders it lists differ between pages, run `python tools/fit-pages.py src/assets/blank.pdf`, then steps 1 and 2 again, until they match. `python tools/border-gaps.py src/assets/blank.pdf` finds breaks in a border.
4. `npm test`, then check a filled-in file in Excel. If the photo is not 3.5 × 4.5 cm there, adjust `C4_PICTURE_SCALE` in `src/core/xlsx.js`.

Fonts: Arimo and Public Sans, both under the SIL Open Font License.

Photo: [office by Alesia Kazantceva](https://unsplash.com/photos/VWcPlbHglYc), Unsplash License.
