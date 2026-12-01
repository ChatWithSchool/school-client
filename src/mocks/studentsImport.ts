import { http, HttpResponse } from 'msw';
import type { ImportJob } from '../api/studentsImportApi';
import {
  MAX_CSV_LENGTH,
  isValidNationalId,
  readStudentRows,
  type CsvStudentRow,
} from '../screens/S05-students-import/csv';
import { authz, err } from './http';
import { CLASSES, shared } from './shared';

// S05 write handlers: POST /students/import/validate and /students/import/commit.

/** The import jobs of this session (the server keeps them in the import_jobs collection). */
const jobs = new Map<string, ImportJob>();
let nextJob = 1;
let nextStudent = 1000;

/** A 24-hex id, like a Mongo ObjectId, as StudentImportCommitRequest.jobId expects. */
const jobIdOf = (n: number) => n.toString(16).padStart(24, '0');

type Body = { fileName?: string; csv?: string; jobId?: string };

function inputErrors(body: Body) {
  const details: { field: string; message: string }[] = [];
  if (!body.fileName?.trim()) details.push({ field: 'fileName', message: 'חסר שם קובץ' });
  else if (body.fileName.length > 200)
    details.push({ field: 'fileName', message: 'שם הקובץ ארוך מדי' });
  if (!body.csv?.trim()) details.push({ field: 'csv', message: 'הקובץ ריק' });
  else if (body.csv.length > MAX_CSV_LENGTH)
    details.push({ field: 'csv', message: 'הקובץ גדול מדי (עד 2MB)' });
  return details;
}

/** Checks every row. A national id that already exists is an update, not an error. */
function check(rows: CsvStudentRow[]) {
  const errors: ImportJob['errors'] = [];
  const seen = new Set<string>();
  const valid: (CsvStudentRow & { classId: string; existingId?: string })[] = [];

  for (const r of rows) {
    const rowErrors: ImportJob['errors'] = [];
    const add = (field: string, message: string) => rowErrors.push({ row: r.row, field, message });
    if (!r.firstName) add('firstName', 'חסר שם פרטי');
    if (!r.lastName) add('lastName', 'חסר שם משפחה');
    if (!r.nationalId) add('nationalId', 'חסרה תעודת זהות');
    else if (!isValidNationalId(r.nationalId)) add('nationalId', 'תעודת זהות לא תקינה');
    else if (seen.has(r.nationalId)) add('nationalId', 'תעודת הזהות מופיעה פעמיים בקובץ');
    const cls = CLASSES.find((c) => c.name === r.className);
    if (!r.className) add('className', 'חסרה כיתה');
    else if (!cls) add('className', 'כיתה לא קיימת');
    if (r.birthDate && !/^\d{4}-\d{2}-\d{2}$/.test(r.birthDate))
      add('birthDate', 'תאריך בפורמט YYYY-MM-DD');

    if (r.nationalId) seen.add(r.nationalId);
    if (rowErrors.length) {
      errors.push(...rowErrors);
    } else {
      const existing = shared.students.find((s) => s.nationalId === r.nationalId.padStart(9, '0'));
      valid.push({ ...r, classId: cls!.id, existingId: existing?.id });
    }
  }
  return { errors, valid };
}

/** Reads and checks the file; the 400 response when the file itself cannot be used. */
function readFile(body: Body) {
  const details = inputErrors(body);
  if (details.length)
    return { res: err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', details) };
  const { rows, missing } = readStudentRows(body.csv!);
  if (missing.length)
    return {
      res: err(400, 'VALIDATION_ERROR', `חסרות עמודות בקובץ: ${missing.join(', ')}`, [
        { field: 'csv', message: `חסרות עמודות: ${missing.join(', ')}` },
      ]),
    };
  if (!rows.length)
    return {
      res: err(400, 'VALIDATION_ERROR', 'אין בקובץ שורות תלמידים', [
        { field: 'csv', message: 'אין בקובץ שורות תלמידים' },
      ]),
    };
  return { rows, ...check(rows) };
}

export const studentsImportHandlers = [
  http.post('*/api/students/import/validate', async ({ request }) => {
    const a = authz(request, 'S05', 'write');
    if (a.res) return a.res;
    const body = (await request.json()) as Body;
    const file = readFile(body);
    if (file.res) return file.res;

    const job: ImportJob = {
      id: jobIdOf(nextJob++),
      fileName: body.fileName!.trim(),
      status: 'validated',
      totalRows: file.rows.length,
      toCreate: file.valid.filter((r) => !r.existingId).length,
      toUpdate: file.valid.filter((r) => r.existingId).length,
      errors: file.errors,
      committedAt: null,
      createdAt: new Date().toISOString(),
    };
    jobs.set(job.id, job);
    return HttpResponse.json(job);
  }),

  http.post('*/api/students/import/commit', async ({ request }) => {
    const a = authz(request, 'S05', 'write');
    if (a.res) return a.res;
    const body = (await request.json()) as Body;
    if (!body.jobId || !/^[a-fA-F0-9]{24}$/.test(body.jobId))
      return err(400, 'VALIDATION_ERROR', 'מזהה ייבוא לא תקין', [
        { field: 'jobId', message: 'מזהה ייבוא לא תקין' },
      ]);
    const job = jobs.get(body.jobId);
    if (!job) return err(404, 'NOT_FOUND', 'הייבוא לא נמצא. העלו את הקובץ מחדש.');
    if (job.status !== 'validated') return err(409, 'CONFLICT', 'הייבוא הזה כבר בוצע');

    // the server checks the file again and imports only the valid rows
    const file = readFile(body);
    if (file.res) return file.res;
    let created = 0;
    let updated = 0;
    for (const r of file.valid) {
      const fields = {
        firstName: r.firstName,
        lastName: r.lastName,
        classId: r.classId,
        ...(r.birthDate ? { birthDate: r.birthDate } : {}),
      };
      const existing = r.existingId && shared.students.find((s) => s.id === r.existingId);
      if (existing) {
        Object.assign(existing, fields);
        updated++;
      } else {
        shared.students.push({
          id: `stu-${nextStudent++}`,
          nationalId: r.nationalId.padStart(9, '0'),
          status: 'active',
          tags: [],
          guardians: [],
          ...fields,
        });
        created++;
      }
    }

    Object.assign(job, {
      status: 'committed',
      totalRows: file.rows.length,
      toCreate: created,
      toUpdate: updated,
      errors: file.errors,
      committedAt: new Date().toISOString(),
    } satisfies Partial<ImportJob>);
    return HttpResponse.json(job);
  }),
];
