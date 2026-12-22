/**
 * S05 · reading the students CSV. The screen uses it for the check table, and the mock server
 * (src/mocks/studentsImport.ts) for validate and commit, so both read the file the same way.
 */

/** The largest file the contract accepts (ImportFileInput.csv maxLength). */
export const MAX_CSV_LENGTH = 2_000_000;

/** The columns of the template, in order. The header row may use either the Hebrew or the English name. */
export const COLUMNS = [
  { key: 'firstName', he: 'שם פרטי' },
  { key: 'lastName', he: 'שם משפחה' },
  { key: 'nationalId', he: 'תעודת זהות' },
  { key: 'className', he: 'כיתה' },
  { key: 'birthDate', he: 'תאריך לידה' },
] as const;

export type ColumnKey = (typeof COLUMNS)[number]['key'];

/** One data row of the file. `row` is its line in the file: the header is line 1. */
export type CsvStudentRow = { row: number } & Record<ColumnKey, string>;

/** The template the user downloads: the header and one example row. */
export const TEMPLATE_CSV = `${COLUMNS.map((c) => c.he).join(',')}\nנועה,כהן,123456782,ז1,2013-04-12\n`;

/**
 * Reads a file as UTF-8 text without blocking the page. FileReader rather than file.text(), since
 * it works in every browser and in the tests (jsdom has no Blob.text()).
 */
export function readFileText(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('הקובץ לא נקרא'));
    reader.readAsText(file, 'utf-8');
  });
}

/** Splits CSV text into rows of cells. Handles quoted cells ("a, b" and "" for a quote) and CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  // a file saved from Excel may start with a byte order mark
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const HEADER_KEY: Record<string, ColumnKey> = {
  ...Object.fromEntries(
    COLUMNS.flatMap((c) => [
      [c.key.toLowerCase(), c.key],
      [c.he, c.key],
    ]),
  ),
  // common short forms
  class: 'className',
  'ת.ז.': 'nationalId',
  'ת"ז': 'nationalId',
};

/**
 * The student rows of a CSV file, or the columns missing from its header. Empty lines are skipped
 * but still counted, so `row` matches the line number the user sees in Excel.
 */
export function readStudentRows(text: string): { rows: CsvStudentRow[]; missing: string[] } {
  const [header = [], ...lines] = parseCsv(text);
  const index = new Map<ColumnKey, number>();
  header.forEach((h, i) => {
    const key = HEADER_KEY[h.trim()] ?? HEADER_KEY[h.trim().toLowerCase()];
    if (key && !index.has(key)) index.set(key, i);
  });
  // birthDate is optional, the other columns must be in the header
  const missing = COLUMNS.filter((c) => c.key !== 'birthDate' && !index.has(c.key)).map(
    (c) => c.he,
  );
  if (missing.length) return { rows: [], missing };

  const rows: CsvStudentRow[] = [];
  lines.forEach((cells, i) => {
    if (cells.every((c) => !c.trim())) return;
    const get = (k: ColumnKey) => {
      const at = index.get(k);
      return at === undefined ? '' : (cells[at] ?? '').trim();
    };
    rows.push({
      row: i + 2,
      firstName: get('firstName'),
      lastName: get('lastName'),
      nationalId: get('nationalId'),
      className: get('className'),
      birthDate: get('birthDate'),
    });
  });
  return { rows, missing: [] };
}

/** True for a 9-digit Israeli id number with a valid check digit (shorter ids are padded with zeros). */
export function isValidNationalId(id: string): boolean {
  if (!/^\d{5,9}$/.test(id)) return false;
  const digits = id.padStart(9, '0');
  const sum = [...digits].reduce((acc, d, k) => {
    const p = Number(d) * (k % 2 === 0 ? 1 : 2);
    return acc + (p > 9 ? p - 9 : p);
  }, 0);
  return sum % 10 === 0;
}

const quote = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * The error report: line, column and message only. It holds no student details beyond the line
 * number (the spec: no student data in the error report beyond the row).
 */
export function errorReportCsv(errors: { row: number; field: string; message: string }[]): string {
  const label = (field: string) => COLUMNS.find((c) => c.key === field)?.he ?? field;
  return [
    ['שורה', 'עמודה', 'שגיאה'].join(','),
    ...errors.map((e) => [e.row, label(e.field), e.message].map(quote).join(',')),
  ].join('\n');
}
