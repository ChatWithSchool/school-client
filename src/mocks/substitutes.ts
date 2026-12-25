import { http, HttpResponse } from 'msw';
import type { AvailableTeacher } from '../api/substitutesApi';
import { addSubstitution, t03Substitutions } from './data';
import { authz, err } from './http';
import { STAFF, shared } from './shared';

// T03 · the same answers as src/modules/substitutions/routes.ts in school-server.

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

const isBusy = (teacherId: string, date: string, period: number) =>
  shared.lessons.some(
    (l) => l.teacherId === teacherId && l.dayOfWeek === weekday(date) && l.period === period,
  ) ||
  t03Substitutions.some(
    (s) =>
      s.date === date &&
      s.substituteTeacherId === teacherId &&
      shared.lessons.find((l) => l.id === s.lessonId)?.period === period,
  );

export const substituteHandlers = [
  http.get('*/api/staff/available', ({ request }) => {
    const a = authz(request, 'T03', 'read');
    if (a.res) return a.res;
    const q = new URL(request.url).searchParams;
    const date = q.get('date') ?? '';
    const slot = Number(q.get('slot'));
    if (!DATE.test(date)) return err(400, 'VALIDATION_ERROR', 'יש לשלוח תאריך בפורמט YYYY-MM-DD');
    if (!Number.isInteger(slot) || slot < 1 || slot > 10)
      return err(400, 'VALIDATION_ERROR', 'יש לשלוח מספר שיעור בין 1 ל-10');
    const items: AvailableTeacher[] = STAFF.filter(
      (t) => t.status === 'active' && t.subjectId && !isBusy(t.id, date, slot),
    ).map((t) => ({
      teacherId: t.id,
      firstName: t.firstName,
      lastName: t.lastName,
      subjectIds: t.subjectId ? [t.subjectId] : [],
      lessonsThatDay: shared.lessons.filter(
        (l) => l.teacherId === t.id && l.dayOfWeek === weekday(date),
      ).length,
    }));
    return HttpResponse.json({ items });
  }),

  http.post('*/api/lessons/:id/substitute', async ({ params, request }) => {
    const a = authz(request, 'T03', 'write');
    if (a.res) return a.res;
    const body = (await request.json()) as { date?: string; substituteTeacherId?: string };
    if (!body.date || !DATE.test(body.date) || !body.substituteTeacherId)
      return err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים');
    const lesson = shared.lessons.find((l) => l.id === params.id);
    if (!lesson) return err(404, 'NOT_FOUND', 'השיעור לא נמצא');
    if (isBusy(body.substituteTeacherId, body.date, lesson.period))
      return err(409, 'CONFLICT', 'למורה שנבחר יש שיעור באותה שעה');
    if (t03Substitutions.some((s) => s.lessonId === lesson.id && s.date === body.date))
      return err(409, 'DUPLICATE', 'לשיעור כבר שובץ ממלא מקום בתאריך זה');
    const created = {
      id: `sub-${lesson.id}-${body.date}`,
      lessonId: lesson.id,
      date: body.date,
      absentTeacherId: lesson.teacherId,
      substituteTeacherId: body.substituteTeacherId,
      assignedBy: a.user.email,
    };
    addSubstitution(created);
    return HttpResponse.json(created);
  }),
];
