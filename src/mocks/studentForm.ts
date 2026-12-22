import { http, HttpResponse } from 'msw';
import type { StudentInput } from '../api/studentsApi';
import { authz, err } from './http';
import { CLASSES, shared } from './shared';
import type { MockStudent } from './shared';

// GET /students/:id נמצא ב-shared/handlers.ts. כאן רק הכתיבה של S02 ו-check-duplicate,
// והם משנים את shared.students כדי שה-GET המשותף יראה את השינוי.

function nationalIdTaken(nationalId: string, excludeId?: string): boolean {
  return shared.students.some((s) => s.id !== excludeId && s.nationalId === nationalId.trim());
}

// ולידציה בצד "שרת" לפי StudentInput: שדות חובה, כיתה קיימת, הורה ראשון, כפילות ת"ז
function validateBody(body: Partial<StudentInput>, selfId?: string) {
  const details: { field: string; message: string }[] = [];
  if (!body.firstName?.trim()) details.push({ field: 'firstName', message: 'שדה חובה' });
  if (!body.lastName?.trim()) details.push({ field: 'lastName', message: 'שדה חובה' });
  if (!body.nationalId?.trim()) details.push({ field: 'nationalId', message: 'שדה חובה' });
  if (!body.birthDate) details.push({ field: 'birthDate', message: 'שדה חובה' });
  if (!body.classId) {
    details.push({ field: 'classId', message: 'שדה חובה' });
  } else if (!CLASSES.some((c) => c.id === body.classId)) {
    details.push({ field: 'classId', message: 'כיתה לא קיימת' });
  }
  const firstGuardian = Array.isArray(body.guardians) ? body.guardians[0] : undefined;
  if (!firstGuardian?.name?.trim()) {
    details.push({ field: 'guardians', message: 'חובה שם הורה' });
  }
  if (!firstGuardian?.phone?.trim()) {
    details.push({ field: 'guardians', message: 'חובה טלפון של הורה' });
  }
  if (details.length) return err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', details);

  if (nationalIdTaken(body.nationalId!, selfId)) {
    return err(409, 'DUPLICATE_NATIONAL_ID', 'תלמיד עם תעודת זהות זו כבר קיים במערכת');
  }
  return null;
}

// ממיר StudentInput לרשומת Student. השרת שומר את מה שנשלח, ולכן גם כאן ההורים
// נלקחים כמו שהם מהגוף (כולל userId), ורק status נשמר מהרשומה הקודמת.
function toMockStudent(id: string, body: StudentInput, previous?: MockStudent): MockStudent {
  return {
    id,
    firstName: body.firstName.trim(),
    lastName: body.lastName.trim(),
    classId: body.classId,
    nationalId: body.nationalId.trim(),
    birthDate: body.birthDate,
    address: body.address,
    notes: body.notes,
    status: previous?.status ?? 'active',
    tags: body.tags ?? [],
    guardians: body.guardians,
  };
}

export const studentFormHandlers = [
  // חשוב: check-duplicate חייב להיות לפני ה-GET המשותף של :id
  // לפי החוזה: רק nationalId, והתשובה DuplicateCheck
  http.get('*/api/students/check-duplicate', ({ request }) => {
    const a = authz(request, 'S02', 'write');
    if (a.res) return a.res;
    const nationalId = new URL(request.url).searchParams.get('nationalId')?.trim() ?? '';
    if (!/^\d{9}$/.test(nationalId)) {
      return err(400, 'VALIDATION_ERROR', 'תעודת זהות לא תקינה');
    }
    const existing = shared.students.find((s) => s.nationalId === nationalId);
    return HttpResponse.json({ duplicate: Boolean(existing), studentId: existing?.id ?? null });
  }),

  // לפי החוזה: 201 עם { id }
  http.post('*/api/students', async ({ request }) => {
    const a = authz(request, 'S02', 'write');
    if (a.res) return a.res;
    const body = (await request.json()) as StudentInput;
    const invalid = validateBody(body);
    if (invalid) return invalid;

    const created = toMockStudent(`stu-${Date.now()}`, body);
    shared.students.push(created);
    return HttpResponse.json({ id: created.id }, { status: 201 });
  }),

  // לפי החוזה: 204 בלי גוף
  http.put('*/api/students/:id', async ({ params, request }) => {
    const a = authz(request, 'S02', 'write');
    if (a.res) return a.res;
    const id = String(params.id ?? '');
    const index = shared.students.findIndex((s) => s.id === id);
    if (index === -1) return err(404, 'NOT_FOUND', 'התלמיד לא נמצא');

    const body = (await request.json()) as StudentInput;
    const invalid = validateBody(body, id);
    if (invalid) return invalid;

    shared.students[index] = toMockStudent(id, body, shared.students[index]);
    return new HttpResponse(null, { status: 204 });
  }),
];
