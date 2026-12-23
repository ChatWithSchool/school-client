import { http, HttpResponse } from 'msw';
import { authz, err } from './http';
import { permissionsFor } from './permissions';
import { CLASSES, STAFF, shared } from './shared';

const average = (values: number[]) =>
  values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;

/** Percent of records that are not an absence (late counts as present). */
const attendancePercent = (records: { status: string }[]) =>
  records.length
    ? Math.round((records.filter((r) => r.status !== 'absent').length / records.length) * 100)
    : null;

/** S08: GET /classes/{id}/overview */
export const classOverviewHandlers = [
  http.get('*/api/classes/:id/overview', ({ params, request }) => {
    const a = authz(request, 'S08', 'read');
    if (a.res) return a.res;
    const found = CLASSES.find((c) => c.id === params.id);
    if (!found) return err(404, 'NOT_FOUND', 'הכיתה לא נמצאה');
    // a homeroom teacher sees only her own class
    const level = permissionsFor(a.user.roles).S08;
    if (level === 'scoped' && found.homeroomTeacherId !== a.user.email)
      return err(403, 'FORBIDDEN', 'אין הרשאה לכיתה זו');

    const teacher = STAFF.find((s) => s.id === found.homeroomTeacherId);
    const students = shared.students.filter((s) => s.classId === found.id && s.status === 'active');
    const ids = new Set(students.map((s) => s.id));
    const attendance = shared.attendance.filter((r) => ids.has(r.studentId));
    const grades = shared.grades.filter((g) => ids.has(g.studentId) && g.score !== null);
    const alerted = new Set(
      shared.attendanceAlerts
        .filter((x) => x.status === 'open' && ids.has(x.studentId))
        .map((x) => x.studentId),
    );

    return HttpResponse.json({
      classId: found.id,
      name: found.name,
      grade: found.grade,
      homeroomTeacherId: found.homeroomTeacherId,
      homeroomTeacherName: teacher ? `${teacher.firstName} ${teacher.lastName}` : undefined,
      studentCount: students.length,
      attendanceMonthPercent: attendancePercent(attendance),
      gradeAverage: average(grades.map((g) => g.score as number)),
      studentsWithAlert: alerted.size,
      students: students.map((s) => ({
        studentId: s.id,
        firstName: s.firstName,
        lastName: s.lastName,
        attendancePercent: attendancePercent(attendance.filter((r) => r.studentId === s.id)),
        average: average(grades.filter((g) => g.studentId === s.id).map((g) => g.score as number)),
        tags: s.tags,
      })),
    });
  }),
];
