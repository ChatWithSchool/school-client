import { http, HttpResponse } from 'msw';
import { authz, err } from './http';
import { CLASSES, shared } from './shared';

// S07 write handler: POST /students/{id}/transfer (GET /students/{id} and /classes exist already).

/** The first day of the active school year (activeYearId y2026). */
const YEAR_START = '2026-09-01';

type Body = {
  toClassId?: string;
  effectiveDate?: string;
  reason?: string;
  confirmGradeChange?: boolean;
};

export const studentTransferHandlers = [
  http.post('*/api/students/:id/transfer', async ({ params, request }) => {
    const a = authz(request, 'S07', 'write');
    if (a.res) return a.res;

    const student = shared.students.find((s) => s.id === params.id);
    if (!student) return err(404, 'NOT_FOUND', 'התלמיד לא נמצא');

    const body = (await request.json()) as Body;
    const from = CLASSES.find((c) => c.id === student.classId);
    const to = CLASSES.find((c) => c.id === body.toClassId);
    const details: { field: string; message: string }[] = [];

    if (!body.toClassId) details.push({ field: 'toClassId', message: 'חובה לבחור כיתה חדשה' });
    else if (!to) return err(404, 'NOT_FOUND', 'הכיתה לא נמצאה');
    else if (to.id === student.classId)
      details.push({ field: 'toClassId', message: 'התלמיד כבר בכיתה הזו' });
    else if (from && from.grade !== to.grade && !body.confirmGradeChange)
      details.push({
        field: 'confirmGradeChange',
        message: 'העברה לכיתה בשכבה אחרת דורשת אישור מפורש',
      });

    if (!body.effectiveDate || !/^\d{4}-\d{2}-\d{2}$/.test(body.effectiveDate))
      details.push({ field: 'effectiveDate', message: 'חובה לבחור תאריך תחולה' });
    else if (body.effectiveDate < YEAR_START)
      details.push({
        field: 'effectiveDate',
        message: 'תאריך התחולה לא יכול להיות לפני תחילת השנה',
      });

    if (body.reason !== undefined && (!body.reason.trim() || body.reason.length > 500))
      details.push({ field: 'reason', message: 'הסיבה צריכה להיות באורך 1 עד 500 תווים' });

    if (details.length) return err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', details);

    // v1 mock: the student moves now; the server keeps the old class until effectiveDate
    student.classId = to!.id;
    return new HttpResponse(null, { status: 204 });
  }),
];
