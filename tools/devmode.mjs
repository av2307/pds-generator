/**
 * A printer-neutral Windows DEVMODE asking for 8.5 x 13 in (Folio), portrait.
 * Excel stores one beside each sheet's page setup; the copies in the reference
 * workbook are tied to one particular Epson printer.
 */
export function folioDevmode() {
  const b = Buffer.alloc(220);
  const DM_ORIENTATION = 1, DM_PAPERSIZE = 2, DM_PAPERLENGTH = 4, DM_PAPERWIDTH = 8;
  b.writeUInt16LE(0x0401, 64); // dmSpecVersion
  b.writeUInt16LE(0x0401, 66); // dmDriverVersion
  b.writeUInt16LE(220, 68); // dmSize
  b.writeUInt16LE(0, 70); // dmDriverExtra
  b.writeUInt32LE(DM_ORIENTATION | DM_PAPERSIZE | DM_PAPERLENGTH | DM_PAPERWIDTH, 72);
  b.writeInt16LE(1, 76); // portrait
  b.writeInt16LE(14, 78); // DMPAPER_FOLIO
  b.writeInt16LE(3302, 80); // length, tenths of a millimetre
  b.writeInt16LE(2159, 82); // width
  return b;
}
