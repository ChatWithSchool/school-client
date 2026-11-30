import { http, HttpResponse } from 'msw';
import { authz, err } from './http';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// emails that already exist in the institution (mock data)
const EXISTING = ['dor.klein@school.example'];

type Row = {
  row: number;
  name: string;
  email: string;
  status: 'new' | 'update' | 'error';
  error: string | null;
};

function check(csv: string) {
  const lines = csv
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '');
  const dataLines = lines.slice(1); // the first line is the header
  const seen = new Set<string>();
  const rows: Row[] = dataLines.map((line, i) => {
    const [name = '', email = ''] = line.split(',').map((c) => c.trim());
    const key = email.toLowerCase();
    let status: Row['status'] = 'new';
    let error: string | null = null;
    if (!name) {
      status = 'error';
      error = 'שם חסר';
    } else if (!EMAIL.test(email)) {
      status = 'error';
      error = 'אימייל לא תקין';
    } else if (seen.has(key)) {
      status = 'error';
      error = 'אימייל כפול בקובץ';
    } else if (EXISTING.includes(key)) {
      status = 'update';
      error = 'משתמש קיים יעודכן';
    }
    if (EMAIL.test(email)) seen.add(key);
    return { row: i + 1, name, email, status, error };
  });
  return {
    totalRows: rows.length,
    toCreate: rows.filter((r) => r.status === 'new').length,
    toUpdate: rows.filter((r) => r.status === 'update').length,
    rows,
  };
}

export const staffImportHandlers = [
  http.post('*/api/staff/import/validate', async ({ request }) => {
    const a = authz(request, 'I02', 'write');
    if (a.res) return a.res;
    const file = (await request.formData()).get('file');
    if (!(file instanceof File))
      return err(400, 'VALIDATION_ERROR', 'לא נשלח קובץ', [
        { field: 'file', message: 'חובה לצרף קובץ' },
      ]);
    return HttpResponse.json(check(await file.text()));
  }),

  http.post('*/api/staff/import/commit', async ({ request }) => {
    const a = authz(request, 'I02', 'write');
    if (a.res) return a.res;
    const file = (await request.formData()).get('file');
    if (!(file instanceof File))
      return err(400, 'VALIDATION_ERROR', 'לא נשלח קובץ', [
        { field: 'file', message: 'חובה לצרף קובץ' },
      ]);
    const result = check(await file.text());
    return HttpResponse.json({
      created: result.toCreate,
      updated: result.toUpdate,
      failed: result.rows.filter((r) => r.status === 'error').length,
    });
  }),
];
