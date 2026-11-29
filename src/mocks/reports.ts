import { http, HttpResponse } from 'msw';
import type { Page, SchoolClass, Student, Transcript } from '../api/types';
import { authz, err, userOf } from './http';
import { CLASSES, STAFF, SUBJECTS, shared } from './shared';

const DEFAULT_PAGE_SIZE = 25;

function paged<T>(items: T[], url: URL) {
  const page = Number(url.searchParams.get('page') ?? 1);
  const size = Number(url.searchParams.get('size') ?? DEFAULT_PAGE_SIZE);
  if (!Number.isInteger(page) || page < 1)
    return err(400, 'VALIDATION_ERROR', 'page must be a positive integer');
  if (!Number.isInteger(size) || size < 1)
    return err(400, 'VALIDATION_ERROR', 'size must be a positive integer');

  const response: Page<T> = {
    items: items.slice((page - 1) * size, page * size),
    total: items.length,
    page,
    size,
  };
  return HttpResponse.json(response);
}

const unauthenticated = (request: Request) =>
  userOf(request) ? null : err(401, 'UNAUTHENTICATED', 'נדרשת התחברות');

export const reportHandlers = [
  http.get('*/api/classes', ({ request }) => {
    const denied = unauthenticated(request);
    if (denied) return denied;
    const items: SchoolClass[] = CLASSES.map((cls) => ({
      id: cls.id,
      name: cls.name,
      grade: cls.grade,
      homeroomTeacherId: cls.homeroomTeacherId,
      studentCount: shared.students.filter((student) => student.classId === cls.id).length,
    }));
    return paged(items, new URL(request.url));
  }),

  http.get('*/api/students', ({ request }) => {
    const denied = unauthenticated(request);
    if (denied) return denied;
    const url = new URL(request.url);
    const classId = url.searchParams.get('class');
    const items: Student[] = shared.students
      .filter((student) => !classId || student.classId === classId)
      .map((student) => ({
        id: student.id,
        firstName: student.firstName,
        lastName: student.lastName,
        nationalId: `000000${student.id.replace(/\D/g, '')}`,
        classId: student.classId,
        tags: student.tags,
        status: 'active',
      }));
    return paged(items, url);
  }),

  http.get('*/api/reports/transcript/:studentId', ({ params, request }) => {
    const a = authz(request, 'G07', 'read');
    if (a.res) return a.res;
    const student = shared.students.find((s) => s.id === params.studentId);
    if (!student) return err(404, 'NOT_FOUND', 'התלמיד לא נמצא');
    const termId = new URL(request.url).searchParams.get('term') ?? 'term-1';
    const cls = CLASSES.find((c) => c.id === student.classId);
    const teacher = STAFF.find((t) => t.id === cls?.homeroomTeacherId);
    const assignments = shared.teachingAssignments.filter((a) => a.classId === student.classId);
    const subjectRows = assignments.map((a) => {
      const subject = SUBJECTS.find((s) => s.id === a.subjectId);
      const assessmentsForSubject = shared.assessments.filter(
        (asm) => asm.subjectId === a.subjectId && asm.classId === student.classId,
      );
      const grades = assessmentsForSubject.flatMap((asm) =>
        shared.grades.filter((g) => g.assessmentId === asm.id && g.studentId === student.id),
      );
      const entered = grades.filter((g) => g.score !== null);
      const finalScore =
        entered.length > 0
          ? Math.round(entered.reduce((s, g) => s + (g.score ?? 0), 0) / entered.length)
          : null;
      return {
        subjectId: a.subjectId,
        subjectName: subject?.name ?? a.subjectId,
        finalScore,
        missingCount: grades.length - entered.length,
      };
    });
    const transcript: Transcript = {
      id: `transcript-${student.id}-${termId}`,
      studentId: student.id,
      classId: student.classId,
      termId,
      version: 1,
      subjects: subjectRows,
      homeroomNote: null,
      generatedBy: a.user.email,
      createdAt: '2026-11-01T00:00:00.000Z',
      homeroomTeacher: teacher ? `${teacher.firstName} ${teacher.lastName}` : undefined,
    };
    return HttpResponse.json(transcript);
  }),

  http.post('*/api/reports/transcripts/bulk', async ({ request }) => {
    const a = authz(request, 'G07', 'write');
    if (a.res) return a.res;
    const body = (await request.json()) as { classId: string; term: string };
    const students = shared.students.filter((s) => s.classId === body.classId);
    if (!students.length) return err(404, 'NOT_FOUND', 'הכיתה לא נמצאה');
    return HttpResponse.json({ count: students.length, classId: body.classId, term: body.term });
  }),
];
