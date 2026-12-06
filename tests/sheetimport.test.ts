// Spreadsheet import: the .xlsx reader (zip + sheet XML) and the label → input matching.
import { describe, expect, it } from 'vitest';
import { cellRef, readXlsx, refName, type Sheet } from '../src/ui/xlsx';
import { findInputs } from '../src/ui/sheetImport';

const deflateRaw = async (b: Uint8Array) =>
  new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());

/** A zip with the given files; every other one deflated, so both methods are read. CRCs are left 0 (not checked). */
async function zip(files: Record<string, string>): Promise<ArrayBuffer> {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], dir: Uint8Array[] = [];
  let off = 0, k = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name), raw = enc.encode(text), deflate = k++ % 2 === 1;
    const data = deflate ? await deflateRaw(raw) : raw;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(8, deflate ? 8 : 0, true);
    h.setUint32(18, data.length, true); h.setUint32(22, raw.length, true); h.setUint16(26, n.length, true);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(10, deflate ? 8 : 0, true);
    c.setUint32(20, data.length, true); c.setUint32(24, raw.length, true); c.setUint16(28, n.length, true); c.setUint32(42, off, true);
    parts.push(new Uint8Array(h.buffer), n, data); dir.push(new Uint8Array(c.buffer), n);
    off += 30 + n.length + data.length;
  }
  const dirLen = dir.reduce((s, d) => s + d.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, k, true); e.setUint16(10, k, true); e.setUint32(12, dirLen, true); e.setUint32(16, off, true);
  const all = [...parts, ...dir, new Uint8Array(e.buffer)];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let p = 0;
  for (const a of all) { out.set(a, p); p += a.length; }
  return out.buffer;
}

const book = () => zip({
  'xl/workbook.xml': '<workbook><sheets><sheet name="Notes" sheetId="1" r:id="rId1"/><sheet name="Future calculation" sheetId="2" r:id="rId2"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
  'xl/sharedStrings.xml': '<sst><si><t>Salary</t></si><si><r><t>Infla</t></r><r><t>tion</t></r></si><si><t>Bank</t></si><si><t>Salary &amp; bonus</t></si></sst>',
  'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>3</v></c><c r="B1"><v>1</v></c></row></sheetData></worksheet>',
  'xl/worksheets/sheet2.xml': '<worksheet><sheetData>'
    + '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1"><v>50000</v></c></row>'
    + '<row r="2"><c r="A2" t="s"><v>1</v></c><c r="C2" s="3"><f>B9/100</f><v>0.025</v></c></row>'
    + '<row r="3"><c r="A3" t="s"><v>2</v></c><c r="B3"><v>12000</v></c><c r="C3"><v>13000</v></c></row>'
    + '<row r="4"><c r="A4" t="inlineStr"><is><t>Fund return</t></is></c><c r="B4" t="str"><v>n/a</v></c></row>'
    + '</sheetData></worksheet>',
});

describe('xlsx reader', () => {
  it('converts cell references both ways', () => {
    expect(cellRef('B3')).toEqual([2, 1]);
    expect(cellRef('AA10')).toEqual([9, 26]);
    expect(refName(9, 26)).toBe('AA10');
    expect(refName(0, 0)).toBe('A1');
  });

  it('reads sheets in order, shared and inline strings, rich text, formulas by their value', async () => {
    const s = await readXlsx(await book());
    expect(s.map(x => x.name)).toEqual(['Notes', 'Future calculation']);
    expect(s[0].cells.get('0,0')).toBe('Salary & bonus');
    const f = s[1];
    expect(f.cells.get('1,0')).toBe('Inflation');
    expect(f.cells.get('1,2')).toBe(0.025);
    expect(f.cells.get('3,0')).toBe('Fund return');
    expect(f.cells.get('3,1')).toBe('n/a');
  });

  it('refuses a file that is not a zip', async () => {
    await expect(readXlsx(new TextEncoder().encode('hello').buffer)).rejects.toThrow(/not a zip/);
  });
});

const sheet = (name: string, rows: (string | number | null)[][]): Sheet => {
  const cells = new Map<string, string | number>();
  rows.forEach((row, r) => row.forEach((v, c) => { if (v !== null) cells.set(`${r},${c}`, v); }));
  return { name, cells, rows: rows.length, cols: Math.max(...rows.map(r => r.length)) };
};

describe('matching labels to inputs', () => {
  it('reads values to the right, prefers the future sheet, and converts € to kroner', async () => {
    const found = findInputs(await readXlsx(await book()), 7.46);
    const by = Object.fromEntries(found.map(f => [f.key, f]));
    expect(by.salary.value).toBeCloseTo(50_000 * 7.46, 6); // from "Future calculation", not "Salary & bonus" in Notes
    expect(by.salary.sheet).toBe('Future calculation');
    expect(by.inflation.value).toBe(0.025);
    expect(by.inflation.ref).toBe('C2');
    expect(by.cash.value).toBeCloseTo(12_000 * 7.46, 6); // the first year of the row is today
    expect(by.eqReturn).toBeUndefined(); // its value is text
  });

  it('reads percentages written as whole numbers, monthly salaries, yearly costs, values below labels', () => {
    const s = sheet('Inputs', [
      ['Monthly salary', 4000, null, 'Salary growth %', 3],
      ['Expenses per year', 24000, null, 'Pension return', 0.05],
      ['Retirement age', 64.6, null, 'Income tax', 0.38],
      ['Pension', null, null, 'Deposit', null],
      [250000, null, null, 500, null],
    ]);
    const by = Object.fromEntries(findInputs([s], 1).map(f => [f.key, f.value]));
    expect(by.salary).toBe(48_000);
    expect(by.salaryGrowth).toBe(0.03);
    expect(by.yearly).toBe(24_000); // a yearly label goes to yearly costs, not monthly living costs
    expect(by.penReturn).toBe(0.05);
    expect(by.retireAge).toBe(65);
    expect(by.pension).toBe(250_000);
    expect(by.invest).toBe(500);
    expect(Object.keys(by)).not.toContain('incomeTax');
  });
});
