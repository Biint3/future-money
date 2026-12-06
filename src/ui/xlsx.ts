// A minimal .xlsx reader: the zip container (stored or deflated entries, inflated with the
// browser's DecompressionStream), shared strings and each sheet's cell values. Formulas are read
// as their last computed value. No library, so the single-file build stays small. Pure apart from
// DecompressionStream, which browsers and Node 18+ both have.

/** One sheet: cell values by "row,col" (0-based), and its size. */
export interface Sheet { name: string; cells: Map<string, string | number>; rows: number; cols: number }

const u16 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u32 = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw');
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(ds));
  return new Uint8Array(await out.arrayBuffer());
}

/** The files in a zip archive, by name. Throws on anything that is not a zip. */
export async function unzip(buf: ArrayBuffer, want: (name: string) => boolean = () => true): Promise<Map<string, Uint8Array>> {
  const b = new Uint8Array(buf);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('not a zip file');
  const count = u16(b, eocd + 10);
  let p = u32(b, eocd + 16);
  const files = new Map<string, Uint8Array>();
  for (let k = 0; k < count; k++) {
    if (u32(b, p) !== 0x02014b50) throw new Error('broken zip directory');
    const method = u16(b, p + 10), size = u32(b, p + 20);
    const nLen = u16(b, p + 28), eLen = u16(b, p + 30), cLen = u16(b, p + 32), local = u32(b, p + 42);
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nLen));
    p += 46 + nLen + eLen + cLen;
    if (!want(name)) continue;
    if (u32(b, local) !== 0x04034b50) throw new Error('broken zip entry');
    const start = local + 30 + u16(b, local + 26) + u16(b, local + 28);
    const raw = b.subarray(start, start + size);
    if (method === 0) files.set(name, raw);
    else if (method === 8) files.set(name, await inflate(raw));
    else throw new Error(`unsupported zip compression ${method}`);
  }
  return files;
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unxml = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()]);
/** The text of every <t> inside a fragment, joined (rich text has several runs). */
const texts = (x: string) => [...x.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => unxml(m[1])).join('');
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

/** "B3" → [row 2, col 1]. */
export function cellRef(ref: string): [number, number] | null {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!m) return null;
  let c = 0;
  for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64;
  return [Number(m[2]) - 1, c - 1];
}
/** [2, 1] → "B3". */
export function refName(r: number, c: number): string {
  let s = '';
  for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return `${s}${r + 1}`;
}

function parseSheet(name: string, xml: string, shared: string[]): Sheet {
  const cells = new Map<string, string | number>();
  let rows = 0, cols = 0;
  for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const at = m[1], body = m[2] ?? '';
    const rc = cellRef(attr(at, 'r') ?? '');
    if (!rc) continue;
    const t = attr(at, 't'), v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
    let val: string | number | undefined;
    if (t === 's' && v !== undefined) val = shared[Number(v)];
    else if (t === 'inlineStr') val = texts(body);
    else if (t === 'str' && v !== undefined) val = unxml(v);
    else if (t === 'b' || t === 'e') val = undefined;
    else if (v !== undefined && Number.isFinite(Number(v))) val = Number(v);
    if (val === undefined || val === '') continue;
    cells.set(`${rc[0]},${rc[1]}`, val);
    rows = Math.max(rows, rc[0] + 1); cols = Math.max(cols, rc[1] + 1);
  }
  return { name, cells, rows, cols };
}

/** Every sheet of an .xlsx file, in workbook order. */
export async function readXlsx(buf: ArrayBuffer): Promise<Sheet[]> {
  const files = await unzip(buf, n => n.startsWith('xl/') && /\.(xml|rels)$/.test(n) && !n.includes('/media/'));
  const dec = (n: string) => { const f = files.get(n); return f ? new TextDecoder().decode(f) : null; };
  const wb = dec('xl/workbook.xml');
  if (!wb) throw new Error('not an Excel workbook');
  const shared = [...(dec('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => texts(m[1]));
  const rels = new Map<string, string>();
  for (const m of (dec('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(m[0], 'Id'), target = attr(m[0], 'Target');
    if (id && target) rels.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target}`);
  }
  const out: Sheet[] = [];
  for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
    const name = unxml(attr(m[0], 'name') ?? ''), rid = attr(m[0], 'r:id');
    const xml = rid ? dec(rels.get(rid) ?? '') : null;
    if (xml) out.push(parseSheet(name, xml, shared));
  }
  return out;
}
