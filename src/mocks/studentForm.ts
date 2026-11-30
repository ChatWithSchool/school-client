import { http, HttpResponse } from 'msw';
import type { StudentFormPayload } from '../api/studentsApi';
import { authz, err } from './http';
import { CLASS_ID, shared } from './shared';
import type { MockStudent } from './shared';

// GET /students/:id נמצא ב-shared/handlers.ts. כאן רק הכתיבה של S02 ו-check-duplicate,
// והם משנים את shared.students כדי שה-GET המשותף יראה את השינוי.

function nationalIdTaken(nationalId: string, excludeId?: string | null): boolean {
  return shared.students.some((s) => s.id !== excludeId && s.nationalId === nationalId.trim());
}

function parentEmailTaken(email: string, excludeId?: string | null): boolean {
  const normalized = email.trim().toLowerCase();
  return shared.students.some(
    (s) =>
      s.id !== excludeId && s.guardians.some((g) => g.email?.toLowerCase() === normalized),
  );
}

// ולידציה בצד "שרת": שדות חובה, כיתה קיימת, כפילות ת"ז
function validateBody(body: Partial<StudentFormPayload>, selfId?: string) {
  const details: { field: string; message: string }[] = [];
  if (!body.firstName?.trim()) details.push({ field: 'firstName', message: 'שדה חובה' });
  if (!body.lastName?.trim()) details.push({ field: 'lastName', message: 'שדה חובה' });
  if (!body.nationalId?.trim()) details.push({ field: 'nationalId', message: 'שדה חובה' });
  if (!body.birthDate) details.push({ field: 'birthDate', message: 'שדה חובה' });
  if (!body.className) {
    details.push({ field: 'className', message: 'שדה חובה' });
  } else if (!CLASS_ID[body.className]) {
    details.push({ field: 'className', message: 'כיתה לא קיימת' });
  }
  if (!body.phone?.trim()) details.push({ field: 'phone', message: 'שדה חובה' });
  if (details.length) return err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', details);

  if (nationalIdTaken(body.nationalId!, selfId)) {
    return err(409, 'DUPLICATE_NATIONAL_ID', 'תלמיד עם תעודת זהות זו כבר קיים במערכת');
  }
  return null;
}

// ממיר את שדות הטופס לרשומת Student של החוזה
function toMockStudent(id: string, body: StudentFormPayload, previous?: MockStudent): MockStudent {
  const [firstGuardian, ...otherGuardians] = previous?.guardians ?? [];
  return {
    id,
    firstName: body.firstName.trim(),
    lastName: body.lastName.trim(),
    classId: CLASS_ID[body.className],
    nationalId: body.nationalId.trim(),
    birthDate: body.birthDate,
    address: body.address.trim() || undefined,
    notes: body.notes.trim() || undefined,
    status: previous?.status ?? 'active',
    tags: body.tags,
    guardians: [
      {
        ...(firstGuardian ?? { name: 'הורה' }),
        phone: body.phone.trim(),
        email: body.parentEmail.trim() || undefined,
      },
      ...otherGuardians,
    ],
  };
}

export const studentFormHandlers = [
  // חשוב: check-duplicate חייב להיות לפני ה-GET המשותף של :id
  http.get('*/api/students/check-duplicate', ({ request }) => {
    const a = authz(request, 'S02', 'write');
    if (a.res) return a.res;
    const params = new URL(request.url).searchParams;
    const nationalId = params.get('nationalId');
    const parentEmail = params.get('parentEmail');
    const excludeId = params.get('excludeId');
    return HttpResponse.json({
      nationalIdExists: nationalId ? nationalIdTaken(nationalId, excludeId) : false,
      parentEmailExists: parentEmail ? parentEmailTaken(parentEmail, excludeId) : false,
    });
  }),

  http.post('*/api/students', async ({ request }) => {
    const a = authz(request, 'S02', 'write');
    if (a.res) return a.res;
    const body = (await request.json()) as StudentFormPayload;
    const invalid = validateBody(body);
    if (invalid) return invalid;

    const created = toMockStudent(`stu-${Date.now()}`, body);
    shared.students.push(created);
    return HttpResponse.json(created, { status: 201 });
  }),

  http.put('*/api/students/:id', async ({ params, request }) => {
    const a = authz(request, 'S02', 'write');
    if (a.res) return a.res;
    const id = String(params.id ?? '');
    const index = shared.students.findIndex((s) => s.id === id);
    if (index === -1) return err(404, 'NOT_FOUND', 'התלמיד לא נמצא');

    const body = (await request.json()) as StudentFormPayload;
    const invalid = validateBody(body, id);
    if (invalid) return invalid;

    const updated = toMockStudent(id, body, shared.students[index]);
    shared.students[index] = updated;
    return HttpResponse.json(updated);
  }),
];