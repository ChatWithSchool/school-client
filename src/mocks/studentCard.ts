import { http, HttpResponse } from 'msw';
import type { StudentCardAttendance, StudentCardSummary } from '../api/studentCardApi';
import { authz, err } from './http';
import { shared } from './shared';
import { listStudentNotesFor } from './studentNotes';

// Mock handlers of the student card (S03), in the shapes of openapi.yaml.
// GET /students/{id} and GET /students/{id}/tags are in ./shared/handlers.ts (do not add them here).
// GET /students/{id}/grades (G02 in the contract) is only in ./g02Handlers.ts; the grades tab of
// S03 reads it from there. The attendance of a student belongs to N02 in the contract; until N02
// adds its own mock, the attendance tab of S03 reads it from here, with the same permission check
// as the server (N02).

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const studentOf = (id: unknown) => shared.students.find((s) => s.id === id);
const notFound = () => err(404, 'NOT_FOUND', 'התלמיד לא נמצא');
const invalidTag = (message: string) =>
  err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', [{ field: 'tag', message }]);

// Checks a tag as the server does (StudentTagInput: 1 to 30 characters after trim).
function tagError(tag: unknown): string | null {
  if (typeof tag !== 'string' || !tag.trim()) return 'חובה תגית';
  if (tag.trim().length > 30) return 'התגית ארוכה מדי (עד 30 תווים)';
  return null;
}

// Rounds to one decimal, as the server does for averages.
const round1 = (n: number) => Math.round(n * 10) / 10;

// The daily attendance records (period null) of a student, oldest first.
const dailyRecordsOf = (studentId: string) =>
  shared.attendance
    .filter((r) => r.studentId === studentId && r.period === null)
    .sort((a, b) => a.date.localeCompare(b.date));

// Percent of present and late out of all records, or null without records.
const percentOf = (records: { status: string }[]) =>
  records.length
    ? Math.round((records.filter((r) => r.status !== 'absent').length / records.length) * 100)
    : null;

// The summary numbers. The server takes the current month; the mock data has fixed dates
// (October 2026), so the mock takes the month of the student's latest record instead.
function summaryOf(studentId: string, tags: string[]): StudentCardSummary {
  const daily = dailyRecordsOf(studentId);
  const month = daily.at(-1)?.date.slice(0, 7);
  const scores = shared.grades
    .filter((g) => g.studentId === studentId && g.score !== null)
    .map((g) => g.score as number);
  return {
    studentId,
    attendanceMonthPercent: percentOf(daily.filter((r) => r.date.startsWith(month ?? '-'))),
    gradeAverage: scores.length ? round1(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    openNotes: listStudentNotesFor(studentId).length,
    tags,
  };
}

export const studentCardHandlers = [
  // GET /students/{id}/summary (S03)
  http.get('*/api/students/:id/summary', ({ params, request }) => {
    const a = authz(request, 'S03', 'read');
    if (a.res) return a.res;
    const student = studentOf(params.id);
    if (!student) return notFound();
    return HttpResponse.json(summaryOf(student.id, student.tags));
  }),

  // GET /students/{id}/attendance?from&to (N02 in the contract); without from/to, all records
  http.get('*/api/students/:id/attendance', ({ params, request }) => {
    const a = authz(request, 'N02', 'read');
    if (a.res) return a.res;
    const student = studentOf(params.id);
    if (!student) return notFound();
    const url = new URL(request.url);
    const from = url.searchParams.get('from');
    const to = url.searchParams.get('to');
    if ((from && !DATE.test(from)) || (to && !DATE.test(to)))
      return err(400, 'VALIDATION_ERROR', 'הנתונים שנשלחו אינם תקינים', [
        { field: from && !DATE.test(from) ? 'from' : 'to', message: 'תאריך בפורמט YYYY-MM-DD' },
      ]);
    const records = shared.attendance
      .filter(
        (r) => r.studentId === student.id && (!from || r.date >= from) && (!to || r.date <= to),
      )
      .sort((x, y) => y.date.localeCompare(x.date) || (x.period ?? 0) - (y.period ?? 0));
    const body: StudentCardAttendance = {
      studentId: student.id,
      from: from ?? records.at(-1)?.date ?? '',
      to: to ?? records[0]?.date ?? '',
      percent: percentOf(records),
      absences: records.filter((r) => r.status === 'absent').length,
      lates: records.filter((r) => r.status === 'late').length,
      records: records.map((r) => ({
        date: r.date,
        period: r.period,
        status: r.status,
        note: null,
      })),
    };
    return HttpResponse.json(body);
  }),

  // POST /students/{id}/tags (S03): a tag the student already has is not added again
  http.post('*/api/students/:id/tags', async ({ params, request }) => {
    const a = authz(request, 'S03', 'write');
    if (a.res) return a.res;
    const body = (await request.json().catch(() => ({}))) as { tag?: unknown };
    const problem = tagError(body.tag);
    if (problem) return invalidTag(problem);
    const student = studentOf(params.id);
    if (!student) return notFound();
    const tag = (body.tag as string).trim();
    if (!student.tags.includes(tag)) student.tags.push(tag);
    return HttpResponse.json({ items: student.tags });
  }),

  // DELETE /students/{id}/tags/{tag} (S03): removing a tag that is not there changes nothing
  http.delete('*/api/students/:id/tags/:tag', ({ params, request }) => {
    const a = authz(request, 'S03', 'write');
    if (a.res) return a.res;
    const tag = decodeURIComponent(String(params.tag)).trim();
    const problem = tagError(tag);
    if (problem) return invalidTag(problem);
    const student = studentOf(params.id);
    if (!student) return notFound();
    student.tags = student.tags.filter((t) => t !== tag);
    return HttpResponse.json({ items: student.tags });
  }),
];
